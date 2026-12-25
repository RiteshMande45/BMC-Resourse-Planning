import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Alert from '@mui/material/Alert';
import AddIcon from '@mui/icons-material/Add';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { formatDate } from '../../../utils/dates';
import { applyLeave, cancelLeave } from '../../../api/services/hrService';
import { useAuth } from '../../../hooks/useAuth';
import { useNotification } from '../../../context/NotificationContext';
import { LEAVE_STATUS } from '../../../constants/statuses';

export function LeaveTab({ leaves = [], leaveSummary = {}, onRefresh }) {
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const [applyOpen, setApplyOpen] = useState(false);
  const [form, setForm] = useState({
    type: 'Casual Leave',
    fromDate: '2026-12-08',
    toDate: '2026-12-09',
    halfDay: false,
    reason: '',
  });

  const requestedDays = useMemo(() => {
    if (form.halfDay) return 0.5;
    const start = dayjs(form.fromDate);
    const end = dayjs(form.toDate);
    if (!start.isValid() || !end.isValid() || end.isBefore(start, 'day')) return 0;
    return end.diff(start, 'day') + 1;
  }, [form.fromDate, form.toDate, form.halfDay]);

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    try {
      const created = await applyLeave({
        employeeId: 'emp-4',
        employeeName: user?.name || 'Test Employee',
        ...form,
      });
      showNotification(
        created.clashTaskTitle
          ? `Leave sent to HR for approval (Clash flagged with "${created.clashTaskTitle}").`
          : 'Leave request sent to HR for approval.',
        created.clashTaskTitle ? 'warning' : 'success'
      );
      setApplyOpen(false);
      setForm({
        type: 'Casual Leave',
        fromDate: '2026-12-08',
        toDate: '2026-12-09',
        halfDay: false,
        reason: '',
      });
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleCancelLeave = async (id) => {
    try {
      await cancelLeave(id);
      showNotification('Leave request cancelled.', 'info');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const columns = [
    { field: 'type', headerName: 'Leave Type', minWidth: 135 },
    {
      field: 'period',
      headerName: 'Dates',
      minWidth: 170,
      renderCell: (row) => `${formatDate(row.fromDate)} – ${formatDate(row.toDate)}`,
    },
    {
      field: 'days',
      headerName: 'Duration',
      minWidth: 110,
      renderCell: (row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <span>{row.days} day(s)</span>
          {row.halfDay && <Chip label="Half day" size="small" variant="outlined" />}
        </Box>
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 120,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
    {
      field: 'reason',
      headerName: 'Notes / Approval Feedback',
      minWidth: 200,
      renderCell: (row) => (
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            {row.rejectionReason ? `Rejected: ${row.rejectionReason}` : row.reason || row.syncedAt}
          </Typography>
          {row.clashTaskTitle && (
            <Typography variant="caption" color="warning.main" fontWeight={600} display="block">
              Task clash: {row.clashTaskTitle}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      field: 'actions',
      headerName: 'Action',
      minWidth: 100,
      renderCell: (row) =>
        row.status === LEAVE_STATUS.APPLIED ? (
          <Button
            size="small"
            color="warning"
            variant="outlined"
            onClick={() => handleCancelLeave(row.id)}
            sx={{ fontSize: '0.72rem', py: 0.25, px: 1 }}
          >
            Cancel
          </Button>
        ) : null,
    },
  ];

  const myLeaves = (leaves || []).filter((l) => !l.employeeId || l.employeeId === 'emp-4');

  return (
    <Box>
      {/* Balance & Sync Overview */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <SectionCard sx={{ mb: 0 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              LEAVE BALANCE
            </Typography>
            <Typography variant="h3" fontWeight={700} sx={{ mt: 0.5 }}>
              {leaveSummary?.balance ?? 14} Days
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Available casual & privilege leave remaining (updated on HR approval)
            </Typography>
          </SectionCard>
        </Grid>

        <Grid item xs={12} sm={6}>
          <SectionCard sx={{ mb: 0 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              HR PORTAL STATUS
            </Typography>
            <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 0.5 }}>
              Synced {leaveSummary?.lastSynced || 'Today at 08:30 AM'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Submitted requests go directly to HR &amp; sync to Weekly Timesheet once approved
            </Typography>
          </SectionCard>
        </Grid>
      </Grid>

      {/* Leave History Table */}
      <SectionCard
        title="My Leave History"
        subtitle="Apply for leave and track HR approval status. Approved leave dates automatically mark 0h in Weekly Timesheet."
        noPadding
        sx={{ mb: 3 }}
        actions={
          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<AddIcon fontSize="small" />}
            onClick={() => setApplyOpen(true)}
          >
            Apply Leave
          </Button>
        }
      >
        <DataTable columns={columns} rows={myLeaves} />
      </SectionCard>

      {/* Apply Leave Dialog */}
      <Dialog open={applyOpen} onClose={() => setApplyOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSubmitLeave}>
          <DialogTitle sx={{ fontWeight: 700 }}>Apply for Leave</DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 2, mt: 0.5, borderRadius: 2 }}>
              Remaining Balance: <strong>{leaveSummary?.balance ?? 14} days</strong> · Requests are sent directly to <strong>HR</strong> for approval (and automatically checked against your project task deadlines).
            </Alert>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Leave Type"
                  fullWidth
                  required
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <MenuItem value="Casual Leave">Casual Leave</MenuItem>
                  <MenuItem value="Privilege Leave">Privilege Leave</MenuItem>
                  <MenuItem value="Sick Leave">Sick Leave</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6} sx={{ display: 'flex', alignItems: 'center' }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.halfDay}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          halfDay: e.target.checked,
                          toDate: e.target.checked ? form.fromDate : form.toDate,
                        })
                      }
                    />
                  }
                  label="Half-day leave (0.5 day)"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="From Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={form.fromDate}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      fromDate: e.target.value,
                      toDate: form.halfDay ? e.target.value : form.toDate,
                    })
                  }
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="To Date"
                  type="date"
                  fullWidth
                  required
                  disabled={form.halfDay}
                  InputLabelProps={{ shrink: true }}
                  value={form.toDate}
                  onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" fontWeight={600} color="primary">
                  Requested Duration: {requestedDays} day(s)
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Reason / Handover Note"
                  multiline
                  rows={2}
                  fullWidth
                  required
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Mention reason and who covers urgent deliverables if applicable..."
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setApplyOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary" disabled={requestedDays <= 0}>
              Send for Approval
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}

export default LeaveTab;

