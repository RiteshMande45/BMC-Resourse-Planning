import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import {
  YEARLY_PLAN_STATUS,
  getYearlyPlans,
  ownerReviewYearlyPlan,
} from '../../../utils/yearlyPlanStore';
import { useAuth } from '../../../hooks/useAuth';
import { useNotification } from '../../../context/NotificationContext';

const PLAN_STATUS_META = {
  [YEARLY_PLAN_STATUS.PUSHED_TO_OWNER]: { label: 'Manager Verified · Pending Owner', color: 'warning' },
  [YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL]: { label: 'Yearly Goal Plan Approved', color: 'success' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_OWNER]: { label: 'Returned to Manager', color: 'error' },
  [YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER]: { label: 'With Manager', color: 'info' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_MANAGER]: { label: 'Returned by Manager', color: 'default' },
  [YEARLY_PLAN_STATUS.DRAFT]: { label: 'Draft', color: 'default' },
};

export function AuditLogTab({ loading = false, onAuditUpdated }) {
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const [plans, setPlans] = useState(() => getYearlyPlans());
  const [inspectPlan, setInspectPlan] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [ownerNote, setOwnerNote] = useState('');

  const ownerQueuePlans = useMemo(
    () =>
      (plans || []).filter((p) =>
        [
          YEARLY_PLAN_STATUS.PUSHED_TO_OWNER,
          YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL,
          YEARLY_PLAN_STATUS.RETURNED_BY_OWNER,
        ].includes(p.status)
      ),
    [plans]
  );

  const handleOpenInspect = (plan) => {
    setInspectPlan(plan);
    setOwnerNote(plan.ownerNote || '');
  };

  const handleOwnerDecision = (readyForAppraisal) => {
    if (!inspectPlan) return;
    try {
      ownerReviewYearlyPlan(inspectPlan.id, {
        readyForAppraisal,
        ownerNote,
        ownerName: user?.name || 'Owner',
      });
      setPlans(getYearlyPlans());
      setInspectPlan(null);
      onAuditUpdated && onAuditUpdated();
      showNotification(
        readyForAppraisal
          ? `${inspectPlan.employeeName}'s Yearly Goal Plan approved.`
          : `Returned ${inspectPlan.employeeName}'s Yearly Goal Plan to Manager.`,
        readyForAppraisal ? 'success' : 'info'
      );
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const appraisalColumns = [
    {
      field: 'employeeName',
      headerName: 'Employee',
      minWidth: 160,
      renderCell: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {row.employeeName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.designation} · {row.year}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'projectCount',
      headerName: 'Project Count',
      minWidth: 180,
      renderCell: (row) => (
        <Box>
          <Chip
            size="small"
            label={`${row.projectCount} Project${row.projectCount === 1 ? '' : 's'}`}
            color="primary"
            variant="outlined"
            sx={{ fontWeight: 700, mb: 0.4 }}
          />
          <Typography variant="caption" color="text.secondary" display="block">
            {(row.projectNames || []).join(', ') || 'No active project'}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'goalsSummary',
      headerName: 'Plan & Delivery Check',
      minWidth: 180,
      renderCell: (row) => {
        const goalsDone = (row.goals || []).filter((g) => g.completed || g.progressPct >= 100).length;
        return (
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {goalsDone}/{(row.goals || []).length} Goals · {row.tasksCompleted}/{row.totalTasks} Tasks
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Rating: {row.managerRating || '—'}/5 · Utilisation: {row.utilisationPct || 0}%
            </Typography>
          </Box>
        );
      },
    },
    {
      field: 'status',
      headerName: 'Goal Plan Status',
      minWidth: 190,
      renderCell: (row) => {
        const meta = PLAN_STATUS_META[row.status] || { label: row.status, color: 'default' };
        return <Chip size="small" label={meta.label} color={meta.color} />;
      },
    },
    {
      field: 'actions',
      headerName: 'Action',
      minWidth: 150,
      renderCell: (row) => (
        <Button
          size="small"
          variant={row.status === YEARLY_PLAN_STATUS.PUSHED_TO_OWNER ? 'contained' : 'outlined'}
          color="primary"
          onClick={() => handleOpenInspect(row)}
          sx={{ fontWeight: 600 }}
        >
          {row.status === YEARLY_PLAN_STATUS.PUSHED_TO_OWNER ? 'Review & Approve' : 'Inspect Goal Plan'}
        </Button>
      ),
    },
  ];

  return (
    <Box>
      <SectionCard
        title="Yearly Goal Plans"
        subtitle="Manager-verified employee yearly goal plans & project counts reviewed for final Owner sign-off"
        noPadding
        actions={
          <Chip
            icon={<VerifiedUserOutlinedIcon fontSize="small" />}
            label={`${ownerQueuePlans.filter((p) => p.status === YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL).length} Approved`}
            color="success"
            variant="outlined"
            size="small"
          />
        }
      >
        <DataTable
          columns={appraisalColumns}
          rows={ownerQueuePlans}
          loading={loading}
          emptyText="No yearly goal plans queued for review yet."
        />
      </SectionCard>

      {/* Inspect Yearly Goal Plan & Approve Dialog */}
      <Dialog open={Boolean(inspectPlan)} onClose={() => setInspectPlan(null)} maxWidth="md" fullWidth>
        {inspectPlan && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Yearly Goal Plan Review — {inspectPlan.employeeName} ({inspectPlan.year})
            </DialogTitle>
            <DialogContent>
              <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
                <strong>Verified Delivery Summary:</strong> {inspectPlan.projectCount} Project(s) (
                {(inspectPlan.projectNames || []).join(', ')}) · {inspectPlan.tasksCompleted}/
                {inspectPlan.totalTasks} Tasks Completed · {inspectPlan.utilisationPct}% Utilisation · Manager Rating:{' '}
                <strong>{inspectPlan.managerRating}/5</strong>
              </Alert>

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                Employee Self-Assessment
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {inspectPlan.selfSummary || 'No summary provided.'}
              </Typography>

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                Yearly Plan Goals ({(inspectPlan.goals || []).length})
              </Typography>
              <Box sx={{ mb: 2 }}>
                {(inspectPlan.goals || []).map((g) => (
                  <Box
                    key={g.id}
                    sx={{
                      p: 1.25,
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1.5,
                      mb: 1,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" fontWeight={600}>
                        {g.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {g.category} · Target {g.targetDate}
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      label={`${g.progressPct}%`}
                      color={g.completed || g.progressPct >= 100 ? 'success' : 'warning'}
                    />
                  </Box>
                ))}
              </Box>

              <Divider sx={{ my: 2 }} />

              {inspectPlan.supportingDoc && (
                <Box
                  sx={{
                    p: 1.25,
                    mb: 2,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      SUPPORTING DOCUMENT
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {inspectPlan.supportingDoc.name}
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                    onClick={() => setPreviewDoc(inspectPlan.supportingDoc)}
                  >
                    View Document
                  </Button>
                </Box>
              )}

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                Manager Verification ({inspectPlan.managerName})
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {inspectPlan.managerNote || 'Verified by Manager.'}
              </Typography>

              <TextField
                label="Owner Yearly Goal Plan Note"
                multiline
                rows={2}
                fullWidth
                value={ownerNote}
                onChange={(e) => setOwnerNote(e.target.value)}
                placeholder="Confirm yearly goal plan approval or note items for Manager re-verification..."
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => setInspectPlan(null)}>Close</Button>
              <Button
                variant="outlined"
                color="warning"
                onClick={() => handleOwnerDecision(false)}
              >
                Return to Manager
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={<CheckCircleOutlineIcon />}
                onClick={() => handleOwnerDecision(true)}
              >
                Approve Yearly Goal Plan
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </Box>
  );
}

export default AuditLogTab;

