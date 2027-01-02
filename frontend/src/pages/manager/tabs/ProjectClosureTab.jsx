import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import InputAdornment from '@mui/material/InputAdornment';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import SearchIcon from '@mui/icons-material/Search';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { ProgressCell } from '../../../components/common/ProgressCell';
import { useNotification } from '../../../context/NotificationContext';
import { projectWorkPercent } from '../../../utils/calculations';
import { updateAllocation } from '../../../api/services/allocationService';
import { closeProject } from '../../../api/services/projectService';
import { formatDate } from '../../../utils/dates';
import { THEME_COLORS } from '../../../theme/theme';

export function ProjectClosureTab({
  projects = [],
  tasks = [],
  allocations = [],
  onRefresh,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { showNotification } = useNotification();

  const [selectedProjectId, setSelectedProjectId] = useState(
    projects[0]?.id || 'proj-1'
  );
  // Default sub-tab: Release Schedule (index 2, matching Image 2)
  const [subTab, setSubTab] = useState(2);
  const [searchTerm, setSearchTerm] = useState('');
  const [releaseFilter, setReleaseFilter] = useState('all');

  // Action dialogs
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [closureSubmitting, setClosureSubmitting] = useState(false);
  const [closureChecklist, setClosureChecklist] = useState([
    { key: 'deliverables', label: 'Verify all sprint deliverables & client handover notes', checked: true },
    { key: 'timesheets', label: 'Confirm remaining timesheets approved before resource offboarding', checked: true },
    { key: 'placement', label: 'Confirm next project placement for releasing resources (Bench prevention)', checked: false },
    { key: 'sales_signoff', label: 'Notify Sales for contract renewal or final client sign-off', checked: false },
  ]);
  const [extendAlloc, setExtendAlloc] = useState(null);
  const [extendDate, setExtendDate] = useState('');
  const [handoverAlloc, setHandoverAlloc] = useState(null);

  const currentProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || {};

  const projectTasks = tasks.filter(
    (t) => (t.projectId || t.project_id) === currentProject.id
  );
  const workCompletedPct = projectWorkPercent(projectTasks);

  const doneTasks = projectTasks.filter((t) => t.status === 'done' || t.status === 'completed');
  const totalEstimatedHrs = projectTasks.reduce(
    (sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0),
    0
  );
  const doneEstimatedHrs = doneTasks.reduce(
    (sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0),
    0
  );

  const projectAllocations = allocations.filter(
    (a) => (a.projectId || a.project_id) === currentProject.id
  );

  const today = dayjs().startOf('day');
  const dueDate = currentProject.dueDate || currentProject.endDate;
  const daysRemaining = dueDate ? dayjs(dueDate).startOf('day').diff(today, 'day') : null;

  // Categorize release status per resource
  const classifyReleaseStatus = (alloc) => {
    if (alloc.status === 'RELEASED') return 'released';
    const to = alloc.toDate || alloc.to_date;
    if (!to) return 'active';
    const diff = dayjs(to).startOf('day').diff(today, 'day');
    if (diff < 0) return 'released';
    if (diff <= 14) return 'releasing_soon';
    return 'active';
  };

  const alreadyReleased = projectAllocations.filter(
    (a) => classifyReleaseStatus(a) === 'released'
  );
  const releasingSoon = projectAllocations.filter(
    (a) => classifyReleaseStatus(a) === 'releasing_soon'
  );

  const filteredAllocations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return projectAllocations.filter((a) => {
      const name = (a.employeeName || a.employee_name || a.name || '').toLowerCase();
      const role = (a.role || '').toLowerCase();
      const matchesQuery = !q || name.includes(q) || role.includes(q);
      const st = classifyReleaseStatus(a);
      const matchesStatus = releaseFilter === 'all' || st === releaseFilter;
      return matchesQuery && matchesStatus;
    });
  }, [projectAllocations, searchTerm, releaseFilter]);

  const handleConfirmExtend = async (e) => {
    e.preventDefault();
    if (!extendAlloc) return;
    try {
      await updateAllocation(extendAlloc.id, { toDate: extendDate, to_date: extendDate });
      showNotification(`Extended release date for ${extendAlloc.employeeName} to ${formatDate(extendDate)}.`, 'success');
      setExtendAlloc(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to extend allocation', 'error');
    }
  };

  const handleToggleChecklistItem = (key) => {
    setClosureChecklist((prev) =>
      prev.map((item) => (item.key === key ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleInitiateClosure = async () => {
    if (!currentProject?.id || closureSubmitting) return;
    setClosureSubmitting(true);
    try {
      await closeProject(currentProject.id, {
        checklist: closureChecklist,
        releaseAllocations: true,
      });
      showNotification(
        `Closure checklist confirmed for ${currentProject.name}. Project marked completed and active resources released.`,
        'success'
      );
      setChecklistOpen(false);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to close project', 'error');
    } finally {
      setClosureSubmitting(false);
    }
  };

  const releaseColumns = [
    {
      field: 'name',
      headerName: 'Resource Name',
      minWidth: 175,
      renderCell: (row) => {
        const name = row.employeeName || row.employee_name || row.name || 'Team Member';
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Avatar
              sx={{
                width: 30,
                height: 30,
                bgcolor: THEME_COLORS.primary,
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              {name.charAt(0).toUpperCase()}
            </Avatar>
            <Typography variant="body2" fontWeight={600}>
              {name}
            </Typography>
          </Box>
        );
      },
    },
    {
      field: 'role',
      headerName: 'Role',
      minWidth: 130,
      renderCell: (row) => row.role || 'Contributor',
    },
    {
      field: 'percent',
      headerName: 'Allocation %',
      minWidth: 115,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.percent}%
        </Typography>
      ),
    },
    {
      field: 'fromDate',
      headerName: 'Start Date',
      minWidth: 115,
      renderCell: (row) => formatDate(row.fromDate || row.from_date),
    },
    {
      field: 'toDate',
      headerName: 'End Date',
      minWidth: 115,
      renderCell: (row) => formatDate(row.toDate || row.to_date),
    },
    {
      field: 'releaseStatus',
      headerName: 'Release Status',
      minWidth: 140,
      renderCell: (row) => {
        const st = classifyReleaseStatus(row);
        if (st === 'releasing_soon') {
          const c = isDark ? THEME_COLORS.chipsDark.warning : THEME_COLORS.chips.warning;
          return (
            <Chip
              label="Releasing Soon"
              size="small"
              sx={{ bgcolor: c.bg, color: c.text, fontWeight: 600 }}
            />
          );
        }
        if (st === 'released') {
          const c = isDark ? THEME_COLORS.chipsDark.neutral : THEME_COLORS.chips.neutral;
          return (
            <Chip
              label="Released"
              size="small"
              sx={{ bgcolor: c.bg, color: c.text, fontWeight: 600 }}
            />
          );
        }
        return (
          <Chip
            label="Active"
            size="small"
            sx={{
              bgcolor: isDark ? 'rgba(29, 78, 216, 0.3)' : '#DBEAFE',
              color: isDark ? '#93C5FD' : '#1D4ED8',
              fontWeight: 600,
            }}
          />
        );
      },
    },
    {
      field: 'actions',
      headerName: 'Actions',
      minWidth: 140,
      align: 'right',
      renderCell: (row) => {
        const st = classifyReleaseStatus(row);
        if (st === 'releasing_soon') {
          return (
            <Button
              size="small"
              variant="text"
              color="primary"
              onClick={() => setHandoverAlloc(row)}
              sx={{ fontWeight: 600, fontSize: '0.8rem' }}
            >
              Review Release
            </Button>
          );
        }
        if (st === 'released') {
          return (
            <Button
              size="small"
              variant="text"
              color="primary"
              onClick={() => setHandoverAlloc(row)}
              sx={{ fontWeight: 600, fontSize: '0.8rem' }}
            >
              View Handover
            </Button>
          );
        }
        return (
          <Button
            size="small"
            variant="text"
            color="primary"
            onClick={() => {
              setExtendAlloc(row);
              setExtendDate(row.toDate || row.to_date || '');
            }}
            sx={{ fontWeight: 600, fontSize: '0.8rem' }}
          >
            Extend / Modify
          </Button>
        );
      },
    },
  ];

  const taskColumns = [
    { field: 'title', headerName: 'Task Title', minWidth: 200 },
    { field: 'assigneeName', headerName: 'Assignee', minWidth: 140 },
    { field: 'estimateHrs', headerName: 'Est (Hrs)', minWidth: 90, align: 'center' },
    {
      field: 'dueDate',
      headerName: 'Due Date',
      minWidth: 120,
      renderCell: (row) => formatDate(row.dueDate),
    },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 110,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
  ];

  return (
    <Box>
      {/* Sub-Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}>
        <Tabs
          value={subTab}
          onChange={(_e, val) => setSubTab(val)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 40,
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, minHeight: 40 },
          }}
        >
          <Tab label="Overview" />
          <Tab label="Tasks" />
          <Tab label="Release Schedule" />
          <Tab label="Artifacts" />
          <Tab label="Sign-off" />
        </Tabs>
      </Box>

      {/* Sub-Tab 0: Overview */}
      {subTab === 0 && (
        <SectionCard
          title={`${currentProject.name} — Work Completion & Closure Summary`}
          subtitle="Work Completed % = (Estimated Hours of Done Tasks ÷ Total Estimated Project Hours) × 100"
        >
          <Box sx={{ mb: 2 }}>
            <ProgressCell percent={workCompletedPct} />
          </Box>
          <Typography variant="body2" color="text.secondary">
            Client: <strong>{currentProject.client || 'N/A'}</strong> · Target End Date:{' '}
            <strong>{formatDate(dueDate)}</strong> · Done Est. Hours:{' '}
            <strong>{doneEstimatedHrs}h / {totalEstimatedHrs}h</strong>
          </Typography>
        </SectionCard>
      )}

      {/* Sub-Tab 1: Tasks */}
      {subTab === 1 && (
        <SectionCard title={`Project Tasks (${projectTasks.length})`} noPadding>
          <DataTable columns={taskColumns} rows={projectTasks} emptyText="No tasks logged on this project." />
        </SectionCard>
      )}

      {/* Sub-Tab 2: Release Schedule (Matches Image 2) */}
      {subTab === 2 && (
        <Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
            <TextField
              size="small"
              placeholder="Search team members..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              sx={{ flex: 1, minWidth: 240 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              select
              size="small"
              value={releaseFilter}
              onChange={(e) => setReleaseFilter(e.target.value)}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="all">Release Status: All</MenuItem>
              <MenuItem value="releasing_soon">Releasing Soon</MenuItem>
              <MenuItem value="released">Released</MenuItem>
              <MenuItem value="active">Active</MenuItem>
            </TextField>
          </Box>

          <SectionCard title="Project Resource Release Schedule" noPadding>
            <DataTable
              rows={filteredAllocations}
              columns={releaseColumns}
              getRowId={(r) => r.id}
              emptyText="No resource allocations match your filter."
            />
          </SectionCard>
        </Box>
      )}

      {/* Sub-Tab 3: Artifacts */}
      {subTab === 3 && (
        <SectionCard title="Project Closure Artifacts & Deliverables">
          {currentProject.documents?.length > 0 ? (
            currentProject.documents.map((d) => (
              <Box
                key={d.id}
                sx={{
                  p: 1.5,
                  mb: 1,
                  borderRadius: 1.5,
                  border: `1px solid ${theme.palette.divider}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <Typography variant="body2" fontWeight={600}>{d.name}</Typography>
                <Chip label={d.type} size="small" />
              </Box>
            ))
          ) : (
            <Typography variant="body2" color="text.secondary">
              No artifacts attached yet for {currentProject.name}.
            </Typography>
          )}
        </SectionCard>
      )}

      {/* Sub-Tab 4: Sign-off */}
      {subTab === 4 && (
        <SectionCard title="Closure Sign-off Readiness">
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Current completion is <strong>{workCompletedPct}%</strong> with{' '}
            <strong>{releasingSoon.length}</strong> resource(s) pending release.
          </Typography>
          <Button variant="contained" color="primary" onClick={() => setChecklistOpen(true)}>
            Open Closure Sign-off Checklist
          </Button>
        </SectionCard>
      )}

      {/* Review Checklist Dialog */}
      <Dialog open={checklistOpen} onClose={() => setChecklistOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Closure Checklist — {currentProject.name}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {closureChecklist.map((item) => (
              <FormControlLabel
                key={item.key}
                control={
                  <Checkbox
                    checked={item.checked}
                    onChange={() => handleToggleChecklistItem(item.key)}
                  />
                }
                label={item.label}
              />
            ))}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setChecklistOpen(false)} disabled={closureSubmitting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleInitiateClosure}
            disabled={closureSubmitting}
          >
            {closureSubmitting ? 'Closing...' : 'Confirm Closure & Notify Team'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Extend / Modify Release Date Dialog */}
      <Dialog open={Boolean(extendAlloc)} onClose={() => setExtendAlloc(null)} maxWidth="xs" fullWidth>
        <form onSubmit={handleConfirmExtend}>
          <DialogTitle sx={{ fontWeight: 700 }}>Extend / Modify Release Date</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2, mt: 0.5 }}>
              Update allocation end date for <strong>{extendAlloc?.employeeName}</strong> on{' '}
              <strong>{currentProject.name}</strong>.
            </Typography>
            <TextField
              label="New Release Date"
              type="date"
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={extendDate}
              onChange={(e) => setExtendDate(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setExtendAlloc(null)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Save Release Date
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Review Release / View Handover Dialog */}
      <Dialog open={Boolean(handoverAlloc)} onClose={() => setHandoverAlloc(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Resource Handover — {handoverAlloc?.employeeName}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }}>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              Role: <strong>{handoverAlloc?.role || 'Contributor'}</strong>
            </Typography>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              Allocation: <strong>{handoverAlloc?.percent}%</strong>
            </Typography>
            <Typography variant="body2">
              Period: <strong>{formatDate(handoverAlloc?.fromDate)} – {formatDate(handoverAlloc?.toDate)}</strong>
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={() => {
              const alloc = handoverAlloc;
              setHandoverAlloc(null);
              setExtendAlloc(alloc);
              setExtendDate(alloc.toDate || '');
            }}
          >
            Extend Date
          </Button>
          <Button variant="contained" color="primary" onClick={() => setHandoverAlloc(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ProjectClosureTab;
