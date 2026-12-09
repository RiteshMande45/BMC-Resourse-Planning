import React, { useState, useEffect, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Checkbox from '@mui/material/Checkbox';
import LinearProgress from '@mui/material/LinearProgress';
import IconButton from '@mui/material/IconButton';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { SectionCard } from '../../../components/common/SectionCard';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { useAuth } from '../../../hooks/useAuth';
import { useNotification } from '../../../context/NotificationContext';
import {
  YEARLY_PLAN_STATUS,
  computeEmployeeDeliveryMetrics,
  getYearlyPlanForEmployee,
  saveEmployeeYearlyPlan,
} from '../../../utils/yearlyPlanStore';

const STATUS_BADGE = {
  [YEARLY_PLAN_STATUS.DRAFT]: { label: 'Draft', color: 'default' },
  [YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER]: { label: 'Sent to Manager for Review', color: 'info' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_MANAGER]: { label: 'Returned by Manager', color: 'warning' },
  [YEARLY_PLAN_STATUS.PUSHED_TO_OWNER]: { label: 'Manager Approved · With Owner', color: 'primary' },
  [YEARLY_PLAN_STATUS.RETURNED_BY_OWNER]: { label: 'Returned by Owner', color: 'error' },
  [YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL]: { label: 'Yearly Goal Plan Approved', color: 'success' },
};

const EMPTY_LIST = [];

export function YearlyPlanTab({ allocations = EMPTY_LIST, tasks = EMPTY_LIST }) {
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const employeeId = 'emp-4';

  const deliveryMetrics = useMemo(
    () => computeEmployeeDeliveryMetrics(employeeId, allocations, tasks),
    [employeeId, allocations, tasks]
  );

  const [plan, setPlan] = useState(() => {
    const existing = getYearlyPlanForEmployee(employeeId);
    if (existing) return existing;
    return {
      employeeId,
      employeeName: user?.name || 'Test Employee',
      designation: 'Developer',
      year: '2026-2027',
      selfSummary: '',
      goals: [
        {
          id: `g-${Date.now()}`,
          title: 'Complete core project deliverables on schedule',
          category: 'Project Delivery',
          targetDate: '2026-12-31',
          progressPct: 100,
          completed: true,
        },
      ],
      status: YEARLY_PLAN_STATUS.DRAFT,
    };
  });

  const [previewDoc, setPreviewDoc] = useState(null);
  const [newGoal, setNewGoal] = useState({
    title: '',
    category: 'Project Delivery',
    targetDate: '2027-01-31',
    progressPct: 100,
  });

  const handleUploadSupportingDoc = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPlan((prev) => ({
      ...prev,
      supportingDoc: {
        name: file.name,
        url,
        mimeType: file.type,
        size: file.size,
        type: 'Appraisal Proof',
      },
    }));
    showNotification(`Attached ${file.name} to Yearly Plan.`, 'success');
    e.target.value = '';
  };

  // Sync live delivery metrics whenever computed values actually change
  const metricProjectsCount = deliveryMetrics.projectCount;
  const metricTasksDone = deliveryMetrics.tasksCompleted;
  const metricTasksTotal = deliveryMetrics.totalTasks;
  const metricProjectNamesKey = (deliveryMetrics.projectNames || []).join('|');

  useEffect(() => {
    setPlan((prev) => {
      const nextCount = metricProjectsCount || prev.projectCount || 2;
      const nextNames = metricProjectNamesKey
        ? metricProjectNamesKey.split('|')
        : prev.projectNames || ['BMC Control-M', 'ElliotAI'];
      const nextDone = metricTasksDone || prev.tasksCompleted || 0;
      const nextTotal = metricTasksTotal || prev.totalTasks || 0;

      if (
        prev.projectCount === nextCount &&
        prev.tasksCompleted === nextDone &&
        prev.totalTasks === nextTotal &&
        (prev.projectNames || []).join('|') === nextNames.join('|')
      ) {
        return prev;
      }

      return {
        ...prev,
        projectCount: nextCount,
        projectNames: nextNames,
        tasksCompleted: nextDone,
        totalTasks: nextTotal,
      };
    });
  }, [metricProjectsCount, metricTasksDone, metricTasksTotal, metricProjectNamesKey]);

  const isLocked = [
    YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER,
    YEARLY_PLAN_STATUS.PUSHED_TO_OWNER,
    YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL,
  ].includes(plan.status);

  const goalsCompletedCount = (plan.goals || []).filter(
    (g) => g.completed || Number(g.progressPct || 0) >= 100
  ).length;
  const planCompletionPct =
    (plan.goals || []).length > 0
      ? Math.round(
          (plan.goals || []).reduce((sum, g) => sum + Number(g.progressPct || 0), 0) /
            plan.goals.length
        )
      : 0;

  const handleAddGoal = () => {
    if (!newGoal.title.trim()) {
      showNotification('Enter a goal title before adding.', 'warning');
      return;
    }
    const pct = Math.max(0, Math.min(100, Number(newGoal.progressPct || 0)));
    setPlan((prev) => ({
      ...prev,
      goals: [
        ...(prev.goals || []),
        {
          id: `g-${Date.now()}`,
          title: newGoal.title.trim(),
          category: newGoal.category,
          targetDate: newGoal.targetDate,
          progressPct: pct,
          completed: pct >= 100,
        },
      ],
    }));
    setNewGoal({ title: '', category: 'Project Delivery', targetDate: '2027-01-31', progressPct: 100 });
  };

  const handleToggleGoal = (goalId) => {
    if (isLocked) return;
    setPlan((prev) => ({
      ...prev,
      goals: (prev.goals || []).map((g) => {
        if (g.id !== goalId) return g;
        const nextDone = !g.completed;
        return {
          ...g,
          completed: nextDone,
          progressPct: nextDone ? 100 : Math.min(80, Number(g.progressPct || 50)),
        };
      }),
    }));
  };

  const handleDeleteGoal = (goalId) => {
    if (isLocked) return;
    setPlan((prev) => ({
      ...prev,
      goals: (prev.goals || []).filter((g) => g.id !== goalId),
    }));
  };

  const handleSave = (submitToManager) => {
    if (submitToManager && (!plan.goals || plan.goals.length === 0)) {
      showNotification('Add at least one yearly goal before sending to Manager.', 'error');
      return;
    }
    if (submitToManager && !plan.selfSummary?.trim()) {
      showNotification('Please add your Self-Assessment summary before sending to Manager.', 'error');
      return;
    }

    const nextStatus = submitToManager
      ? YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER
      : YEARLY_PLAN_STATUS.DRAFT;

    const saved = saveEmployeeYearlyPlan(
      {
        ...plan,
        employeeId,
        employeeName: user?.name || plan.employeeName || 'Test Employee',
        status: nextStatus,
      },
      user?.name || plan.employeeName
    );
    setPlan(saved);
    showNotification(
      submitToManager
        ? 'Yearly Plan & project metrics sent to Manager for review.'
        : 'Yearly Plan saved as draft.',
      'success'
    );
  };

  const badgeMeta = STATUS_BADGE[plan.status] || { label: plan.status, color: 'default' };

  return (
    <Box>
      {plan.status === YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL && (
        <Alert
          icon={<VerifiedOutlinedIcon />}
          severity="success"
          sx={{ mb: 2.5, borderRadius: 2 }}
        >
          <strong>Yearly Goal Plan Approved!</strong> Owner reviewed your Yearly Goal Plan ({plan.projectCount} verified project(s))
          {plan.ownerNote ? `: "${plan.ownerNote}"` : '.'}
        </Alert>
      )}

      {(plan.status === YEARLY_PLAN_STATUS.RETURNED_BY_MANAGER ||
        plan.status === YEARLY_PLAN_STATUS.RETURNED_BY_OWNER) && (
        <Alert severity="warning" sx={{ mb: 2.5, borderRadius: 2 }}>
          <strong>Revision Requested:</strong>{' '}
          {plan.status === YEARLY_PLAN_STATUS.RETURNED_BY_OWNER
            ? plan.ownerNote
            : plan.managerNote || 'Please update your goals and re-submit.'}
        </Alert>
      )}

      {/* Auto-Linked Delivery Snapshot */}
      <SectionCard
        title={`Yearly Goal Plan (${plan.year || '2026-2027'})`}
        subtitle="Create and track your yearly goal plan, attach verified project count, and submit to your Manager for review"
        actions={<Chip label={badgeMeta.label} color={badgeMeta.color} sx={{ fontWeight: 600 }} />}
        sx={{ mb: 3 }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
            gap: 2,
            mb: 3,
            p: 2,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              PROJECTS WORKED
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {plan.projectCount || 0} Projects
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {(plan.projectNames || []).join(', ') || '—'}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              TASKS COMPLETED
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {plan.tasksCompleted || 0} / {plan.totalTasks || 0}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Synced from My Tasks
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              GOALS PROGRESS
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {goalsCompletedCount} / {(plan.goals || []).length} ({planCompletionPct}%)
            </Typography>
            <LinearProgress
              variant="determinate"
              value={planCompletionPct}
              color={planCompletionPct >= 80 ? 'success' : 'primary'}
              sx={{ height: 6, borderRadius: 3, mt: 0.75 }}
            />
          </Box>
        </Box>

        {/* Goals List */}
        <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
          Yearly Objectives &amp; Milestones
        </Typography>
        <Box sx={{ mb: 2.5 }}>
          {(plan.goals || []).map((goal) => (
            <Box
              key={goal.id}
              sx={{
                p: 1.5,
                mb: 1,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Checkbox
                  checked={Boolean(goal.completed)}
                  disabled={isLocked}
                  onChange={() => handleToggleGoal(goal.id)}
                />
                <Box>
                  <Typography variant="body2" fontWeight={600}>
                    {goal.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {goal.category} · Target {goal.targetDate}
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip
                  size="small"
                  label={`${goal.progressPct}%`}
                  color={goal.completed ? 'success' : 'warning'}
                />
                {!isLocked && (
                  <IconButton size="small" color="error" onClick={() => handleDeleteGoal(goal.id)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
            </Box>
          ))}
        </Box>

        {/* Add Goal Row */}
        {!isLocked && (
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1.5,
              mb: 3,
              p: 1.75,
              borderRadius: 2,
              border: '1px dashed',
              borderColor: 'divider',
            }}
          >
            <TextField
              size="small"
              label="Add Yearly Goal"
              value={newGoal.title}
              onChange={(e) => setNewGoal({ ...newGoal, title: e.target.value })}
              sx={{ flex: 2, minWidth: 220 }}
            />
            <TextField
              select
              size="small"
              label="Category"
              value={newGoal.category}
              onChange={(e) => setNewGoal({ ...newGoal, category: e.target.value })}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="Project Delivery">Project Delivery</MenuItem>
              <MenuItem value="Technical Growth">Technical Growth</MenuItem>
              <MenuItem value="Quality">Quality</MenuItem>
              <MenuItem value="Upskilling">Upskilling</MenuItem>
            </TextField>
            <TextField
              size="small"
              type="date"
              label="Target Date"
              InputLabelProps={{ shrink: true }}
              value={newGoal.targetDate}
              onChange={(e) => setNewGoal({ ...newGoal, targetDate: e.target.value })}
              sx={{ width: 150 }}
            />
            <Button variant="outlined" startIcon={<AddIcon />} onClick={handleAddGoal}>
              Add Goal
            </Button>
          </Box>
        )}

        {/* Self-Assessment */}
        <TextField
          label="Self-Assessment & Key Delivery Summary"
          multiline
          rows={3}
          fullWidth
          disabled={isLocked}
          value={plan.selfSummary || ''}
          onChange={(e) => setPlan({ ...plan, selfSummary: e.target.value })}
          placeholder="Summarize key achievements, certifications, and delivery highlights across your projects..."
          sx={{ mb: 2 }}
        />

        {/* Supporting Appraisal / Proof Document */}
        <Box
          sx={{
            p: 1.75,
            mb: 2.5,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="subtitle2" fontWeight={700}>
              Supporting Goal Proof Document
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {plan.supportingDoc?.name
                ? `Attached: ${plan.supportingDoc.name} — visible to Manager & Owner`
                : 'Attach an optional PDF, report, or proof-of-work document for Manager & Owner review'}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {plan.supportingDoc && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                onClick={() => setPreviewDoc(plan.supportingDoc)}
              >
                View Document
              </Button>
            )}
            {!isLocked && (
              <Button
                size="small"
                variant="outlined"
                component="label"
                startIcon={<UploadFileOutlinedIcon fontSize="small" />}
              >
                {plan.supportingDoc ? 'Replace File' : 'Attach Document'}
                <input
                  type="file"
                  hidden
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                  onChange={handleUploadSupportingDoc}
                />
              </Button>
            )}
          </Box>
        </Box>

        {!isLocked && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
            <Button
              variant="outlined"
              startIcon={<SaveOutlinedIcon />}
              onClick={() => handleSave(false)}
            >
              Save Draft
            </Button>
            <Button
              variant="contained"
              color="primary"
              startIcon={<SendOutlinedIcon />}
              onClick={() => handleSave(true)}
            >
              Send Yearly Goal Plan to Manager
            </Button>
          </Box>
        )}
      </SectionCard>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </Box>
  );
}

export default YearlyPlanTab;
