import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { useAuth } from '../../../hooks/useAuth';
import { useNotification } from '../../../context/NotificationContext';
import {
  YEARLY_PLAN_STATUS,
  getYearlyPlans,
  managerReviewYearlyPlan,
} from '../../../utils/yearlyPlanStore';

const PLAN_STATUS_META = {
  [YEARLY_PLAN_STATUS.DRAFT]: { label: 'Draft (Employee)', color: 'default' },
  [YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER]: { label: 'Needs Manager Review', color: 'warning' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_MANAGER]: { label: 'Returned to Employee', color: 'error' },
  [YEARLY_PLAN_STATUS.PUSHED_TO_OWNER]: { label: 'Pushed to Owner', color: 'info' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_OWNER]: { label: 'Returned by Owner', color: 'error' },
  [YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL]: { label: 'Yearly Goal Plan Approved', color: 'success' },
};

export function TeamAppraisalsTab() {
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const [plans, setPlans] = useState(() => getYearlyPlans());
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [checklist, setChecklist] = useState({
    goalsVerified: false,
    projectDeliveryVerified: false,
    timesheetComplianceVerified: false,
  });
  const [rating, setRating] = useState(4);
  const [managerNote, setManagerNote] = useState('');

  const handleOpenReview = (plan) => {
    setSelectedPlan(plan);
    setChecklist({
      goalsVerified: Boolean(plan.managerChecklist?.goalsVerified),
      projectDeliveryVerified: Boolean(plan.managerChecklist?.projectDeliveryVerified),
      timesheetComplianceVerified: Boolean(plan.managerChecklist?.timesheetComplianceVerified),
    });
    setRating(plan.managerRating || 4);
    setManagerNote(plan.managerNote || '');
  };

  const handleDecision = (approveAndPush) => {
    if (!selectedPlan) return;
    try {
      managerReviewYearlyPlan(selectedPlan.id, {
        approveAndPush,
        managerChecklist: checklist,
        managerRating: rating,
        managerNote,
        managerName: user?.name || 'Durgadas Barhate',
      });
      setPlans(getYearlyPlans());
      setSelectedPlan(null);
      showNotification(
        approveAndPush
          ? `${selectedPlan.employeeName}'s Yearly Plan & Project Count pushed to Owner Audit Log.`
          : `Returned ${selectedPlan.employeeName}'s Yearly Plan for revision.`,
        approveAndPush ? 'success' : 'info'
      );
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const columns = [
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
      headerName: 'Projects Worked',
      minWidth: 180,
      renderCell: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={700}>
            {row.projectCount} Project(s)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {(row.projectNames || []).join(', ') || '—'}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'goals',
      headerName: 'Yearly Goals & Tasks',
      minWidth: 170,
      renderCell: (row) => {
        const doneGoals = (row.goals || []).filter((g) => g.completed || g.progressPct >= 100).length;
        return (
          <Typography variant="body2">
            {doneGoals}/{(row.goals || []).length} Goals · {row.tasksCompleted}/{row.totalTasks} Tasks
          </Typography>
        );
      },
    },
    {
      field: 'status',
      headerName: 'Review Stage',
      minWidth: 175,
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
          variant={
            row.status === YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER ||
            row.status === YEARLY_PLAN_STATUS.RETURNED_BY_OWNER
              ? 'contained'
              : 'outlined'
          }
          color="primary"
          onClick={() => handleOpenReview(row)}
          sx={{ fontWeight: 600 }}
        >
          {row.status === YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER ||
          row.status === YEARLY_PLAN_STATUS.RETURNED_BY_OWNER
            ? 'Verify & Push'
            : 'View Plan'}
        </Button>
      ),
    },
  ];

  return (
    <Box>
      <SectionCard
        title="Team Yearly Goal Plans & Verification"
        subtitle="Verify each team member's yearly goal plan, project count, and goal completion before pushing to Owner"
        noPadding
      >
        <DataTable columns={columns} rows={plans} emptyText="No yearly plans submitted yet." />
      </SectionCard>

      <Dialog open={Boolean(selectedPlan)} onClose={() => setSelectedPlan(null)} maxWidth="md" fullWidth>
        {selectedPlan && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Verify Yearly Plan — {selectedPlan.employeeName} ({selectedPlan.year})
            </DialogTitle>
            <DialogContent>
              {selectedPlan.status === YEARLY_PLAN_STATUS.RETURNED_BY_OWNER && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
                  <strong>Returned by Owner:</strong> {selectedPlan.ownerNote}
                </Alert>
              )}

              <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
                <strong>System Check:</strong> {selectedPlan.projectCount} Project(s) (
                {(selectedPlan.projectNames || []).join(', ')}) · {selectedPlan.tasksCompleted}/
                {selectedPlan.totalTasks} Tasks Completed · {selectedPlan.utilisationPct || 0}% Utilisation
              </Alert>

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                Employee Self-Assessment
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {selectedPlan.selfSummary || 'No summary added yet.'}
              </Typography>

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                Submitted Goals ({(selectedPlan.goals || []).length})
              </Typography>
              <Box sx={{ mb: 2 }}>
                {(selectedPlan.goals || []).map((g) => (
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

              {selectedPlan.supportingDoc && (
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
                      {selectedPlan.supportingDoc.name}
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                    onClick={() => setPreviewDoc(selectedPlan.supportingDoc)}
                  >
                    View Document
                  </Button>
                </Box>
              )}

              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                Manager Pre-Owner Verification Checklist
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', mb: 2 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={checklist.goalsVerified}
                      onChange={(e) => setChecklist({ ...checklist, goalsVerified: e.target.checked })}
                    />
                  }
                  label="All yearly objectives & deliverables reviewed and verified"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={checklist.projectDeliveryVerified}
                      onChange={(e) =>
                        setChecklist({ ...checklist, projectDeliveryVerified: e.target.checked })
                      }
                    />
                  }
                  label={`Verified project count (${selectedPlan.projectCount} projects) & delivery impact`}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={checklist.timesheetComplianceVerified}
                      onChange={(e) =>
                        setChecklist({ ...checklist, timesheetComplianceVerified: e.target.checked })
                      }
                    />
                  }
                  label="Timesheet submission & capacity compliance verified"
                />
              </Box>

              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                  select
                  label="Manager Rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  sx={{ minWidth: 160 }}
                >
                  <MenuItem value={5}>5 — Exceeds Expectations</MenuItem>
                  <MenuItem value={4}>4 — Strong Performer</MenuItem>
                  <MenuItem value={3}>3 — Meets Expectations</MenuItem>
                  <MenuItem value={2}>2 — Needs Improvement</MenuItem>
                </TextField>
                <TextField
                  label="Manager Review Note (Required if sending back)"
                  fullWidth
                  value={managerNote}
                  onChange={(e) => setManagerNote(e.target.value)}
                  placeholder="Summary for Owner review or revision note for Employee..."
                  sx={{ flex: 1, minWidth: 260 }}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => setSelectedPlan(null)}>Close</Button>
              <Button variant="outlined" color="warning" onClick={() => handleDecision(false)}>
                Send Back to Employee
              </Button>
              <Button variant="contained" color="primary" onClick={() => handleDecision(true)}>
                Push Yearly Goal Plan to Owner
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

export default TeamAppraisalsTab;
