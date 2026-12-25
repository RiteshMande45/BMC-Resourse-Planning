import React, { useState, useMemo, useEffect } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import InputAdornment from '@mui/material/InputAdornment';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import Divider from '@mui/material/Divider';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { formatDate } from '../../../utils/dates';
import { formatCurrency } from '../../../utils/formatters';
import { postponeDueDate, recordSignOff } from '../../../api/services/salesService';
import { useNotification } from '../../../context/NotificationContext';

export function ProjectsTab({ projects = [], globalSearchQuery = '', onRefresh }) {
  const theme = useTheme();
  const { showNotification } = useNotification();
  const [selectedProj, setSelectedProj] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [postponeDialogOpen, setPostponeDialogOpen] = useState(false);
  const [postponeForm, setPostponeForm] = useState({ newDueDate: '', reason: '' });
  const [searchQuery, setSearchQuery] = useState(globalSearchQuery || '');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    setSearchQuery(globalSearchQuery || '');
  }, [globalSearchQuery]);

  const todayStart = dayjs().startOf('day');

  const isEndingSoon = (proj) => {
    const due = proj?.dueDate || proj?.endDate;
    if (!due) return false;
    const daysLeft = dayjs(due).startOf('day').diff(todayStart, 'day');
    return daysLeft >= 0 && daysLeft <= 30;
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (projects || []).filter((p) => {
      const matchesSearch =
        !q ||
        p.name?.toLowerCase().includes(q) ||
        p.client?.toLowerCase().includes(q) ||
        p.managerName?.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' || (p.status || '').toLowerCase() === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [projects, searchQuery, statusFilter]);

  const handleExportCsv = () => {
    const headers = ['Project', 'Client', 'Assigned Manager', 'Status', 'Start Date', 'End Date', 'Contract Value'];
    const csvRows = [
      headers.join(','),
      ...filteredProjects.map((p) =>
        [
          `"${(p.name || '').replace(/"/g, '""')}"`,
          `"${(p.client || '').replace(/"/g, '""')}"`,
          `"${(p.managerName || 'Unassigned').replace(/"/g, '""')}"`,
          `"${p.status || ''}"`,
          `"${formatDate(p.startDate)}"`,
          `"${formatDate(p.dueDate)}"`,
          `"${formatCurrency(p.budget || p.contractValue)}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sales-projects-${dayjs().format('YYYY-MM-DD')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification('Projects exported to CSV', 'success');
  };

  const handleOpenPostpone = (proj) => {
    setSelectedProj(proj);
    setPostponeForm({ newDueDate: proj.dueDate || '', reason: '' });
    setPostponeDialogOpen(true);
  };

  const handleConfirmPostpone = async (e) => {
    e.preventDefault();
    try {
      await postponeDueDate(selectedProj.id, postponeForm);
      showNotification(`Due date updated for ${selectedProj.name}`, 'warning');
      setPostponeDialogOpen(false);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleRecordSignOff = async (proj) => {
    try {
      await recordSignOff(proj.id, { clientSignOff: true });
      showNotification(`Customer review & sign-off recorded for ${proj.name}`, 'success');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const columns = [
    {
      field: 'name',
      headerName: 'Project',
      minWidth: 165,
      renderCell: (row) => {
        const endingSoon = isEndingSoon(row);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Typography variant="body2" fontWeight={600} color="primary">
              {row.name}
            </Typography>
            {endingSoon && (
              <Tooltip title="Ending within 30 days — follow up with client">
                <WarningAmberRoundedIcon sx={{ fontSize: 17, color: '#D97706' }} />
              </Tooltip>
            )}
          </Box>
        );
      },
    },
    { field: 'client', headerName: 'Client', minWidth: 130 },
    { field: 'managerName', headerName: 'Assigned Manager', minWidth: 145 },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 105,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
    {
      field: 'startDate',
      headerName: 'Start Date',
      minWidth: 115,
      renderCell: (row) => formatDate(row.startDate),
    },
    {
      field: 'dueDate',
      headerName: 'End Date',
      minWidth: 115,
      renderCell: (row) => formatDate(row.dueDate),
    },
    {
      field: 'budget',
      headerName: 'Contract Value',
      minWidth: 125,
      renderCell: (row) => formatCurrency(row.budget || row.contractValue),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      minWidth: 195,
      renderCell: (row) => {
        const urgent = isEndingSoon(row);
        return (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              size="small"
              variant={urgent ? 'contained' : 'outlined'}
              color="primary"
              onClick={(e) => {
                e.stopPropagation();
                handleRecordSignOff(row);
              }}
              sx={{ fontSize: '0.75rem', py: 0.45, px: 1.5 }}
            >
              Sign-off
            </Button>
            <Button
              size="small"
              variant="outlined"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenPostpone(row);
              }}
              sx={{
                fontSize: '0.75rem',
                py: 0.45,
                px: 1.5,
                color: theme.palette.text.primary,
                borderColor: theme.palette.divider,
                '&:hover': {
                  borderColor: 'warning.main',
                  backgroundColor: 'rgba(245, 158, 11, 0.08)',
                },
              }}
            >
              Postpone
            </Button>
          </Box>
        );
      },
    },
  ];

  return (
    <Box>
      <SectionCard
        title="Projects & Due Date Management"
        noPadding
        actions={
          <Button
            size="small"
            variant="outlined"
            startIcon={<FileDownloadOutlinedIcon fontSize="small" />}
            onClick={handleExportCsv}
            sx={{
              color: theme.palette.text.primary,
              borderColor: theme.palette.divider,
              fontSize: '0.8125rem',
              px: 1.75,
              py: 0.6,
              '&:hover': {
                borderColor: 'primary.main',
              },
            }}
          >
            Export CSV
          </Button>
        }
      >
        {/* Filter Bar matching target layout */}
        <Box
          sx={{
            px: 3,
            py: 1.75,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            alignItems: 'center',
            borderBottom: `1px solid ${theme.palette.divider}`,
          }}
        >
          <TextField
            size="small"
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 260 } }}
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 165 }}
          >
            <MenuItem value="all">All Statuses</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="new">New</MenuItem>
            <MenuItem value="planning">Planning</MenuItem>
            <MenuItem value="planned">Planned</MenuItem>
            <MenuItem value="on_hold">On Hold</MenuItem>
            <MenuItem value="completed">Completed</MenuItem>
          </TextField>
        </Box>

        <DataTable
          columns={columns}
          rows={filteredProjects}
          emptyText="No projects match your current filter"
          onRowClick={(row) => setSelectedProj(row)}
        />
      </SectionCard>

      {/* Postpone Due Date Dialog (DD-3: requires new date + reason) */}
      <Dialog open={postponeDialogOpen} onClose={() => setPostponeDialogOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleConfirmPostpone}>
          <DialogTitle sx={{ fontWeight: 600 }}>Postpone Project Due Date</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Postponing the delivery milestone for <strong>{selectedProj?.name}</strong> requires an explanatory reason for audit.
            </Typography>

            <TextField
              label="New Due Date"
              type="date"
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={postponeForm.newDueDate}
              onChange={(e) => setPostponeForm({ ...postponeForm, newDueDate: e.target.value })}
              sx={{ mb: 2, mt: 1 }}
            />

            <TextField
              label="Justification Reason (Mandatory)"
              multiline
              rows={3}
              required
              fullWidth
              value={postponeForm.reason}
              onChange={(e) => setPostponeForm({ ...postponeForm, reason: e.target.value })}
              placeholder="e.g. Scope extension agreed with customer in Q3 review..."
              helperText={`${postponeForm.reason.trim().length}/5 characters minimum`}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setPostponeDialogOpen(false)}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              color="warning"
              disabled={postponeForm.reason.trim().length < 5}
            >
              Confirm Postponement
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Project Detail Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(selectedProj && !postponeDialogOpen)}
        onClose={() => setSelectedProj(null)}
        PaperProps={{ sx: { width: { xs: '100%', sm: 460 }, p: 3 } }}
      >
        {selectedProj && (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" fontWeight={700}>
                {selectedProj.name}
              </Typography>
              <IconButton onClick={() => setSelectedProj(null)}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
              <StatusChip status={selectedProj.status} />
            </Box>

            <Divider sx={{ mb: 2.5 }} />

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 3 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">CLIENT</Typography>
                <Typography variant="body2" fontWeight={600}>{selectedProj.client}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">MANAGER</Typography>
                <Typography variant="body2" fontWeight={600}>{selectedProj.managerName}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">START DATE</Typography>
                <Typography variant="body2">{formatDate(selectedProj.startDate)}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">DUE DATE</Typography>
                <Typography variant="body2" fontWeight={600}>{formatDate(selectedProj.dueDate)}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">CONTRACT BUDGET</Typography>
                <Typography variant="body2" fontWeight={700} color="primary">
                  {formatCurrency(selectedProj.budget || selectedProj.contractValue)}
                </Typography>
              </Box>
            </Box>

            <Box sx={{ mb: 3 }}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                DOCUMENTS ATTACHED
              </Typography>
              {selectedProj.documents?.length > 0 ? (
                selectedProj.documents.map((d) => (
                  <Box
                    key={d.id}
                    sx={{
                      p: 1.25,
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1.5,
                      mb: 1,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {d.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {d.type}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                      onClick={() => setPreviewDoc(d)}
                      sx={{ fontSize: '0.75rem', py: 0.35, px: 1.25, flexShrink: 0 }}
                    >
                      View
                    </Button>
                  </Box>
                ))
              ) : (
                <Typography variant="caption" color="text.secondary">No documents uploaded.</Typography>
              )}
            </Box>
          </Box>
        )}
      </Drawer>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </Box>
  );
}

export default ProjectsTab;

