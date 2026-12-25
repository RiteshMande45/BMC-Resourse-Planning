import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { DataTable } from './DataTable';
import { StatusChip } from './StatusChip';
import { formatDate } from '../../utils/dates';
import {
  availableHoursWeek,
  workloadPercent,
  actualUtilisationPercent,
  taskCompletionPercent,
  totalAllocationPercent,
  freeCapacityPercent,
  isOverallocated,
} from '../../utils/calculations';
import { updateAllocation } from '../../api/services/allocationService';
import { useNotification } from '../../context/NotificationContext';
import { THEME_COLORS } from '../../theme/theme';

export function ResourceDetailModal({
  open = false,
  onClose,
  resource = null,
  tasks = [],
  timesheets = [],
  leaves = [],
  allocations = [],
  onAllocationUpdated,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { showNotification } = useNotification();
  // Default to Tasks tab (index 0) matching Image 1 slide-over drawer
  const [tabIndex, setTabIndex] = useState(0);

  // Extend Release Date dialog state
  const [extendOpen, setExtendOpen] = useState(false);
  const [selectedAlloc, setSelectedAlloc] = useState(null);
  const [newReleaseDate, setNewReleaseDate] = useState('');
  const [extendError, setExtendError] = useState('');

  if (!resource) return null;

  const resId = resource.id || resource.employeeId || resource.employee_id;
  const resourceTasks = tasks.filter(
    (t) =>
      (t.assigneeId || t.assignee_id || t.assigned_to) === resId ||
      (resource.name && t.assigneeName === resource.name)
  );
  const resourceAllocations = allocations.filter(
    (a) =>
      ((a.employeeId || a.employee_id) === resId ||
        (resource.name && a.employeeName === resource.name)) &&
      a.status !== 'RELEASED'
  );
  const resourceLeaves = leaves.filter(
    (l) =>
      (l.employeeId || l.employee_id) === resId ||
      (resource.name && l.employeeName === resource.name)
  );
  const resourceTimesheets = timesheets.filter(
    (ts) => (ts.employeeId || ts.employee_id) === resId
  );

  // Calculations for the 4 metric pills
  const approvedLeaveHrs = Number(resource.approvedLeaveHours || 0);
  const availHrs = availableHoursWeek(resource.weeklyHours || 40, approvedLeaveHrs);

  const approvedTimesheetHrs = resourceTimesheets
    .filter((ts) => String(ts.status || '').toLowerCase() === 'approved')
    .reduce((sum, ts) => sum + Number(ts.totalHours || ts.total_hours || ts.hours || 0), 0);

  const totalAllocPct = totalAllocationPercent(resourceAllocations);
  const freeCapPct = freeCapacityPercent(totalAllocPct);

  const workPct =
    resourceTasks.length > 0
      ? workloadPercent(resourceTasks, availHrs)
      : totalAllocPct;
  const utilPct =
    approvedTimesheetHrs > 0
      ? actualUtilisationPercent(approvedTimesheetHrs, availHrs)
      : totalAllocPct;
  const completionPct =
    resourceTasks.length > 0 ? taskCompletionPercent(resourceTasks) : 0;

  const maxLoadPct = Math.max(totalAllocPct, workPct, utilPct);
  const overloaded = isOverallocated(totalAllocPct, utilPct) || workPct > 100;

  const handleOpenExtend = (alloc) => {
    setSelectedAlloc(alloc);
    setNewReleaseDate(alloc.toDate || alloc.to_date || dayjs().add(30, 'day').format('YYYY-MM-DD'));
    setExtendError('');
    setExtendOpen(true);
  };

  const handleSaveExtend = async (e) => {
    e.preventDefault();
    if (!selectedAlloc) return;
    const fromDate = selectedAlloc.fromDate || selectedAlloc.from_date;
    if (fromDate && newReleaseDate < fromDate) {
      setExtendError(`Release date cannot be earlier than assignment start date (${fromDate})`);
      return;
    }
    try {
      await updateAllocation(selectedAlloc.id, {
        toDate: newReleaseDate,
        to_date: newReleaseDate,
      });
      showNotification(`Release date extended to ${formatDate(newReleaseDate)}`, 'success');
      setExtendOpen(false);
      onAllocationUpdated && onAllocationUpdated();
    } catch (err) {
      setExtendError(err.message || 'Failed to extend release date');
    }
  };

  const allocColumns = [
    {
      field: 'project',
      headerName: 'Project',
      minWidth: 140,
      renderCell: (row) => row.projectName || row.project_name || row.projectId || 'Assigned Project',
    },
    {
      field: 'percent',
      headerName: 'Alloc %',
      minWidth: 80,
      renderCell: (row) => `${row.percent}%`,
    },
    {
      field: 'toDate',
      headerName: 'Release Date',
      minWidth: 115,
      renderCell: (row) => formatDate(row.toDate || row.to_date),
    },
    {
      field: 'action',
      headerName: 'Action',
      minWidth: 120,
      align: 'right',
      renderCell: (row) => (
        <Button
          size="small"
          variant="outlined"
          onClick={() => handleOpenExtend(row)}
          sx={{ py: 0.25, px: 1, fontSize: '0.75rem' }}
        >
          Extend Release
        </Button>
      ),
    },
  ];

  const pillSx = {
    p: 1.25,
    borderRadius: 2,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC',
  };

  return (
    <>
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 540 },
            p: 0,
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        {/* Top Drawer Header matching Image 1 */}
        <Box
          sx={{
            px: 3,
            pt: 2.5,
            pb: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', minWidth: 0 }}>
            <Typography variant="h6" fontWeight={700} sx={{ fontSize: '1.125rem' }}>
              {resource.name} — {resource.designation || 'Developer'}
            </Typography>
            {overloaded && (
              <Chip
                label={`${maxLoadPct}% Overloaded`}
                size="small"
                sx={{
                  bgcolor: '#FEE2E2',
                  color: '#DC2626',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                }}
              />
            )}
          </Box>
          <IconButton
            onClick={onClose}
            size="small"
            aria-label="close resource drawer"
            sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.5 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* 5 Tabs: Tasks | Timesheet | Leave | Availability | Skills (Matches Image 1) */}
        <Box sx={{ px: 3, borderBottom: 1, borderColor: 'divider' }}>
          <Tabs
            value={tabIndex}
            onChange={(_e, val) => setTabIndex(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 40,
              '& .MuiTab-root': {
                minHeight: 40,
                py: 0.75,
                px: 1.5,
                fontSize: '0.84rem',
                fontWeight: 600,
                textTransform: 'none',
              },
            }}
          >
            <Tab label="Tasks" />
            <Tab label="Timesheet" />
            <Tab label="Leave" />
            <Tab label="Availability" />
            <Tab label="Skills" />
          </Tabs>
        </Box>

        {/* Drawer Body */}
        <Box sx={{ p: 3, flex: 1, overflowY: 'auto' }}>
          {/* Tab 0: Tasks + 4 Metric Pills + Project Allocation Bars (Matches Image 1) */}
          {tabIndex === 0 && (
            <Box>
              {/* 2x2 Metric Pills */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 1.5,
                  mb: 3,
                }}
              >
                <Box sx={pillSx}>
                  <Typography variant="body2" color="text.secondary">
                    Available:{' '}
                    <Box component="span" fontWeight={700} color="text.primary">
                      {availHrs} hrs/wk
                    </Box>
                  </Typography>
                </Box>
                <Box sx={pillSx}>
                  <Typography variant="body2" color="text.secondary">
                    Actual Utilisation:{' '}
                    <Box
                      component="span"
                      fontWeight={700}
                      color={utilPct > 100 ? 'error.main' : 'text.primary'}
                    >
                      {utilPct}%
                    </Box>
                  </Typography>
                </Box>
                <Box sx={pillSx}>
                  <Typography variant="body2" color="text.secondary">
                    Workload:{' '}
                    <Box
                      component="span"
                      fontWeight={700}
                      color={workPct > 100 ? THEME_COLORS.primary : 'text.primary'}
                    >
                      {workPct}%
                    </Box>
                  </Typography>
                </Box>
                <Box sx={pillSx}>
                  <Typography variant="body2" color="text.secondary">
                    Task Completion:{' '}
                    <Box component="span" fontWeight={700} color="text.primary">
                      {completionPct}%
                    </Box>
                  </Typography>
                </Box>
              </Box>

              {/* Project Allocation Horizontal Bars */}
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.25 }}>
                Project Allocation
              </Typography>
              {resourceAllocations.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  No active project allocations. Resource is available ({freeCapPct}% free).
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, mb: 3 }}>
                  {resourceAllocations.map((alloc, idx) => {
                    const pct = Math.min(100, Number(alloc.percent || 0));
                    const barColor =
                      idx % 2 === 0
                        ? THEME_COLORS.primary
                        : totalAllocPct > 100
                        ? '#EA580C'
                        : '#FB923C';
                    return (
                      <Box
                        key={alloc.id || idx}
                        sx={{
                          position: 'relative',
                          height: 30,
                          borderRadius: 1.5,
                          overflow: 'hidden',
                          border: `1px solid ${barColor}`,
                          backgroundColor: isDark ? 'rgba(251,102,0,0.08)' : '#FFF7ED',
                        }}
                      >
                        <Box
                          sx={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            bottom: 0,
                            width: `${pct}%`,
                            backgroundColor: barColor,
                          }}
                        />
                        <Box
                          sx={{
                            position: 'relative',
                            zIndex: 1,
                            height: '100%',
                            px: 1.5,
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          <Typography
                            variant="caption"
                            fontWeight={600}
                            sx={{ color: pct >= 25 ? '#FFFFFF' : 'text.primary' }}
                          >
                            {alloc.projectName || alloc.project_name || 'Project'} ({alloc.percent}%)
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              )}

              {/* Assigned Tasks List */}
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.25 }}>
                Assigned Tasks ({resourceTasks.length})
              </Typography>
              {resourceTasks.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  No tasks currently assigned to {resource.name}.
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  {resourceTasks.map((t, idx) => (
                    <Box
                      key={t.id || idx}
                      sx={{
                        py: 1.25,
                        borderBottom: idx < resourceTasks.length - 1 ? `1px solid ${theme.palette.divider}` : 'none',
                        display: 'grid',
                        gridTemplateColumns: '1.1fr 1.4fr 0.6fr 1fr auto',
                        alignItems: 'center',
                        gap: 1,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {t.projectName || 'Project'}
                      </Typography>
                      <Typography variant="body2" fontWeight={500} noWrap title={t.title}>
                        {t.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {t.estimateHrs || t.estimate_hrs || 0} hrs
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(t.dueDate || t.due_date)}
                      </Typography>
                      <StatusChip status={t.status} />
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}

          {/* Tab 1: Timesheet */}
          {tabIndex === 1 && (
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                Timesheet Summary
              </Typography>
              <Box sx={{ ...pillSx, mb: 2 }}>
                <Typography variant="body2">
                  Approved Hours Logged: <strong>{approvedTimesheetHrs} hrs</strong> • Actual Utilisation:{' '}
                  <strong>{utilPct}%</strong>
                </Typography>
              </Box>
              {resourceTimesheets.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                  No timesheet entries recorded yet for {resource.name}.
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {resourceTimesheets.map((ts, idx) => (
                    <Box
                      key={ts.id || idx}
                      sx={{
                        p: 1.5,
                        border: `1px solid ${theme.palette.divider}`,
                        borderRadius: 1.5,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Week of {formatDate(ts.weekStart || ts.week_start || ts.date)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {ts.totalHours || ts.total_hours || ts.hours || 0} hrs logged
                        </Typography>
                      </Box>
                      <StatusChip status={ts.status} />
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}

          {/* Tab 2: Leave */}
          {tabIndex === 2 && (
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                Leave History & Upcoming Time Off
              </Typography>
              {resourceLeaves.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                  No upcoming or past leave records found.
                </Typography>
              ) : (
                <Box>
                  {resourceLeaves.map((l, idx) => (
                    <Box
                      key={idx}
                      sx={{
                        p: 1.5,
                        mb: 1,
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 1.5,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {l.leaveType || l.type || 'Annual Leave'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatDate(l.fromDate || l.from_date)} — {formatDate(l.toDate || l.to_date)}
                        </Typography>
                      </Box>
                      <StatusChip status={l.status || 'approved'} />
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}

          {/* Tab 3: Availability (with Extend Release Date!) */}
          {tabIndex === 3 && (
            <Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  Project Allocations ({resourceAllocations.length})
                </Typography>
                <StatusChip
                  label={`${freeCapPct}% Free Capacity`}
                  tone={freeCapPct >= 40 ? 'success' : freeCapPct > 0 ? 'warning' : 'danger'}
                />
              </Box>
              {resourceAllocations.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                  No active project allocations recorded. Resource is on bench.
                </Typography>
              ) : (
                <DataTable
                  rows={resourceAllocations}
                  columns={allocColumns}
                  getRowId={(a) => a.id}
                />
              )}
            </Box>
          )}

          {/* Tab 4: Skills */}
          {tabIndex === 4 && (
            <Box>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5 }}>
                TECHNICAL SKILLS & COMPETENCY
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
                {resource.skills && resource.skills.length > 0 ? (
                  resource.skills.map((s, idx) => (
                    <Chip
                      key={idx}
                      label={`${s.name || s} (Level ${s.level || 1} • ${s.years || 1}y exp)`}
                      color="primary"
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                  ))
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No skills recorded in profile.
                  </Typography>
                )}
              </Box>

              <Divider sx={{ my: 2 }} />

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <Typography variant="caption" color="text.secondary">
                    EMPLOYMENT TYPE
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {resource.type || 'Full-time Employee'}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="caption" color="text.secondary">
                    FREE CAPACITY
                  </Typography>
                  <Typography variant="body2" fontWeight={600} color="success.main">
                    {freeCapPct}% Free
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="caption" color="text.secondary">
                    STANDARD WEEKLY HOURS
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {resource.weeklyHours || 40} Hours
                  </Typography>
                </Grid>
              </Grid>
            </Box>
          )}
        </Box>
      </Drawer>

      {/* Extend Release Date Dialog */}
      <Dialog open={extendOpen} onClose={() => setExtendOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveExtend}>
          <DialogTitle sx={{ fontWeight: 600 }}>Extend Resource Release Date</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2, mt: 1 }}>
              Extend assignment for <strong>{resource?.name}</strong> on{' '}
              <strong>{selectedAlloc?.projectName || selectedAlloc?.projectId || 'Project'}</strong>.
            </Typography>

            {extendError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {extendError}
              </Alert>
            )}

            <TextField
              label="New Tentative Release Date"
              type="date"
              fullWidth
              required
              InputLabelProps={{ shrink: true }}
              value={newReleaseDate}
              onChange={(e) => setNewReleaseDate(e.target.value)}
              helperText="Extends resource end date on this project with manager approval"
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setExtendOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Confirm Extension
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}

export default ResourceDetailModal;
