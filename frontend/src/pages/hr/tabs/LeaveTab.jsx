import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { NoteDialog } from '../../../components/common/NoteDialog';
import { formatDate } from '../../../utils/dates';
import { approveLeave, rejectLeave } from '../../../api/services/hrService';
import { useNotification } from '../../../context/NotificationContext';
import { LEAVE_STATUS } from '../../../constants/statuses';

export function LeaveTab({ leaves = [], leaveSummary = {}, onRefresh }) {
  const { showNotification } = useNotification();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);

  // Find clashes where employee has a leave overlapping a deliverable
  const clashes = leaves.filter((l) => l.clashTaskTitle);

  const handleApprove = async (leave) => {
    try {
      await approveLeave(leave.id);
      showNotification(
        `HR approved ${leave.employeeName}'s ${leave.type} and forwarded to Owner for final approval.`,
        'success'
      );
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleOpenReject = (leave) => {
    setSelectedLeave(leave);
    setRejectOpen(true);
  };

  const handleConfirmReject = async (reason) => {
    if (!selectedLeave) return;
    try {
      await rejectLeave(selectedLeave.id, reason);
      showNotification(`Rejected ${selectedLeave.employeeName}'s leave request.`, 'warning');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const columns = [
    {
      field: 'employeeName',
      headerName: 'Employee',
      minWidth: 140,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.employeeName}
        </Typography>
      ),
    },
    { field: 'type', headerName: 'Leave Type', minWidth: 130 },
    {
      field: 'period',
      headerName: 'Leave Window',
      minWidth: 170,
      renderCell: (row) => `${formatDate(row.fromDate)} – ${formatDate(row.toDate)}`,
    },
    { field: 'days', headerName: 'Days', minWidth: 70, align: 'center' },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 120,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
    {
      field: 'clash',
      headerName: 'Schedule Clash / Reason',
      minWidth: 230,
      renderCell: (row) => (
        <Box>
          {row.clashTaskTitle ? (
            <Typography variant="caption" color="error.main" fontWeight={600} display="block">
              Clashes with: "{row.clashTaskTitle}" (Due {formatDate(row.clashTaskDue)})
            </Typography>
          ) : (
            <Typography variant="caption" color="text.secondary" display="block">
              No task clash
            </Typography>
          )}
          {row.reason && (
            <Typography variant="caption" color="text.secondary" display="block">
              {row.reason}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      field: 'actions',
      headerName: 'Approval Actions',
      minWidth: 175,
      renderCell: (row) =>
        row.status === LEAVE_STATUS.APPLIED ? (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              size="small"
              variant="contained"
              color="primary"
              onClick={() => handleApprove(row)}
              sx={{ fontSize: '0.75rem', py: 0.4, px: 1.25 }}
            >
              Approve
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="error"
              onClick={() => handleOpenReject(row)}
              sx={{ fontSize: '0.75rem', py: 0.4, px: 1.25 }}
            >
              Reject
            </Button>
          </Box>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {row.status === LEAVE_STATUS.PENDING_OWNER
              ? 'Sent to Owner'
              : row.rejectionReason
              ? `Rejected: ${row.rejectionReason}`
              : 'Processed'}
          </Typography>
        ),
    },
  ];

  return (
    <Box>
      {clashes.length > 0 && (
        <Alert severity="warning" sx={{ mb: 3, borderRadius: 2 }}>
          <strong>Critical Schedule Conflict:</strong> {clashes.length} leave window overlaps with committed project task due dates. Please coordinate with the assigned Project Manager before approving.
        </Alert>
      )}

      <SectionCard
        title="Leave Management & Delivery Clashes"
        subtitle={`Review pending employee leave requests & live HR portal sync · Last synced: ${leaveSummary.lastSynced || 'Today 08:30 AM'}`}
        noPadding
      >
        <DataTable columns={columns} rows={leaves} />
      </SectionCard>

      <NoteDialog
        open={rejectOpen}
        title="Reject Leave Request"
        prompt={`Specify reason for rejecting ${selectedLeave?.employeeName}'s ${selectedLeave?.type}:`}
        placeholder="e.g. Critical release milestone due during requested window..."
        minLength={5}
        confirmLabel="Reject Leave"
        confirmColor="error"
        onClose={() => setRejectOpen(false)}
        onSubmit={handleConfirmReject}
      />
    </Box>
  );
}

export default LeaveTab;

