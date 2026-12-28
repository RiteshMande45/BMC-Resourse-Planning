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
import Alert from '@mui/material/Alert';
import Grid from '@mui/material/Grid';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { ProgressCell } from '../../../components/common/ProgressCell';
import { THEME_COLORS } from '../../../theme/theme';
import { checkAllocation } from '../../../utils/allocationRules';
import { calculatePeriodAllocation, countWorkingDays, projectWorkPercent } from '../../../utils/calculations';
import { createAllocation } from '../../../api/services/allocationService';
import { createTask, updateTask, deleteTask } from '../../../api/services/taskService';
import { updateProject } from '../../../api/services/projectService';
import { useNotification } from '../../../context/NotificationContext';
import { useTaskStatuses } from '../../../context/TaskStatusContext';
import { formatDate } from '../../../utils/dates';

export function PlanProjectTab({
  project,
  matches = [],
  tasks = [],
  allocations = [],
  leaves = [],
  section = 'all',
  onRefresh,
  onResourceClick,
}) {
  const { showNotification } = useNotification();
  const { statuses: taskStatuses } = useTaskStatuses();

  // Active allocated team members for this project
  const allocatedMembers = (allocations || []).filter(
    (a) => (a.projectId || a.project_id) === project?.id
  );

  const projectTasks = (tasks || []).filter(
    (t) => !project?.id || (t.projectId || t.project_id) === project.id
  );
  // Active tasks only — completed ('done' / 'completed') tasks are removed from the active list
  const activeProjectTasks = projectTasks.filter((t) => {
    const st = String(t.status || '').toLowerCase();
    return st !== 'done' && st !== 'completed';
  });
  const doneEstHrs = projectTasks
    .filter((t) => t.status === 'done' || t.status === 'completed')
    .reduce((sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0), 0);
  const totalEstHrs = projectTasks.reduce(
    (sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0),
    0
  );
  const computedWorkPct = projectWorkPercent(projectTasks);

  // Allocate dialog state
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [allocForm, setAllocForm] = useState({
    role: 'Developer',
    percent: 50,
    fromDate: '2026-04-01',
    toDate: '2026-10-31',
  });
  const [allocError, setAllocError] = useState(null);

  // Add Task dialog state
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    assigneeId: '',
    estimateHrs: 8,
    startDate: '2026-11-10',
    dueDate: '2026-11-20',
    status: 'todo',
  });

  // Edit Task dialog state (per manager demo request)
  const [editTaskOpen, setEditTaskOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [editTaskForm, setEditTaskForm] = useState({
    title: '',
    assigneeId: '',
    estimateHrs: 8,
    startDate: '',
    dueDate: '',
    status: 'todo',
  });

  // Edit Project Delivery / End Date state (per manager demo request)
  const [editDateOpen, setEditDateOpen] = useState(false);
  const [projectEndDate, setProjectEndDate] = useState(project?.dueDate || project?.endDate || '2027-03-31');
  const [dateError, setDateError] = useState('');

  // Delete Task confirmation state (two options: Cancel / Delete Task)
  const [taskToDelete, setTaskToDelete] = useState(null);

  // Local toggle state tracking published/unpublished status per task
  const [publishMap, setPublishMap] = useState({});

  const isTaskPublished = (task) => {
    if (Object.prototype.hasOwnProperty.call(publishMap, task.id)) {
      return publishMap[task.id];
    }
    return task.isPublished !== undefined ? Boolean(task.isPublished) : true;
  };

  const handleTogglePublishTask = async (task) => {
    const nextPublished = !isTaskPublished(task);
    setPublishMap((prev) => ({ ...prev, [task.id]: nextPublished }));
    try {
      await updateTask(task.id, { isPublished: nextPublished });
      showNotification(
        nextPublished
          ? `Task "${task.title}" published to team`
          : `Task "${task.title}" set to unpublished (draft)`,
        nextPublished ? 'success' : 'info'
      );
      onRefresh && onRefresh();
    } catch {
      // Keep local toggle state in mock/offline environments cleanly
      showNotification(
        nextPublished
          ? `Task "${task.title}" published`
          : `Task "${task.title}" unpublished`,
        'info'
      );
    }
  };

  const handleOpenAllocate = (person) => {
    setSelectedPerson(person);
    setAllocForm({
      role: person.designation || 'Developer',
      percent: person.freeOnStart > 0 ? Math.min(50, person.freeOnStart) : 50,
      fromDate: project?.startDate || '2026-04-01',
      toDate: project?.dueDate || '2027-03-31',
    });
    setAllocError(null);
    setAllocateOpen(true);
  };

  // Live weekly period capacity check following Document 2 (existing tasks/allocations + new project - leave)
  const periodCapacityPreview = React.useMemo(() => {
    if (!selectedPerson || !allocForm.fromDate || !allocForm.toDate) return null;
    const empId = selectedPerson.id;
    const weekStart = allocForm.fromDate;
    const startObj = new Date(`${weekStart}T00:00:00Z`);
    const weekEndCandidate = new Date(startObj);
    weekEndCandidate.setUTCDate(weekEndCandidate.getUTCDate() + 6);
    const weekEndCandidateIso = weekEndCandidate.toISOString().slice(0, 10);
    const periodEnd = allocForm.toDate < weekEndCandidateIso ? allocForm.toDate : weekEndCandidateIso;

    const activePersonAllocs = (allocations || []).filter(
      (a) => (a.employeeId || a.employee_id) === empId && a.status !== 'RELEASED'
    );
    const activePersonTasks = (tasks || []).filter(
      (t) =>
        (t.assigneeId || t.assignee_id) === empId &&
        String(t.status || '').toLowerCase() !== 'done' &&
        String(t.status || '').toLowerCase() !== 'completed'
    );

    const taskProjectIds = new Set(activePersonTasks.map((t) => t.projectId || t.project_id).filter(Boolean));
    const fallbackAllocTasks = activePersonAllocs
      .filter((a) => !taskProjectIds.has(a.projectId || a.project_id))
      .map((a) => {
        const aFrom = a.fromDate || a.from_date;
        const aTo = a.toDate || a.to_date;
        const d = countWorkingDays(aFrom, aTo);
        return {
          id: `alloc-task-${a.id}`,
          projectName: a.projectName || a.project_name || 'Existing Project',
          startDate: aFrom,
          endDate: aTo,
          estimatedHours: d * 8 * (Number(a.percent || 0) / 100),
        };
      });

    const newDays = countWorkingDays(allocForm.fromDate, allocForm.toDate);
    const proposedTask = {
      id: 'proposed-new-alloc',
      projectName: project?.name || 'New Project',
      startDate: allocForm.fromDate,
      endDate: allocForm.toDate,
      estimatedHours: newDays * 8 * (Number(allocForm.percent || 0) / 100),
    };

    const empLeaves = (leaves || []).filter(
      (lv) =>
        (lv.employeeId || lv.employee_id) === empId &&
        (lv.status === 'approved' || lv.status === 'applied')
    );
    let leaveHours = 0;
    for (const lv of empLeaves) {
      const lFrom = lv.fromDate || lv.from_date;
      const lTo = lv.toDate || lv.to_date;
      if (!lFrom || !lTo) continue;
      const s = lFrom > weekStart ? lFrom : weekStart;
      const e = lTo < periodEnd ? lTo : periodEnd;
      const lvDays = countWorkingDays(s, e);
      if (lvDays > 0) leaveHours += lvDays * (lv.halfDay ? 4 : 8);
    }

    return calculatePeriodAllocation({
      tasks: [...activePersonTasks, ...fallbackAllocTasks, proposedTask],
      periodStart: weekStart,
      periodEnd,
      leaveHours,
    });
  }, [selectedPerson, allocForm.fromDate, allocForm.toDate, allocForm.percent, allocations, tasks, leaves, project?.name]);

  const handleConfirmAllocate = async () => {
    if (!selectedPerson) return;

    if (selectedPerson.decision === 'not_eligible' || selectedPerson.finalDecision === 'not_eligible') {
      setAllocError(`Cannot allocate ${selectedPerson.name}: Primary skill match (${selectedPerson.primaryMatch ?? 0}%) is below the 80% minimum.`);
      return;
    }

    // Check capacity: weekly hours-in-period rule (Document 2) + overlapping allocation % guard
    const personExisting = allocations.filter(
      (a) => (a.employeeId || a.employee_id) === selectedPerson.id && a.status !== 'RELEASED'
    );
    const proposed = {
      employeeId: selectedPerson.id,
      employeeName: selectedPerson.name,
      projectId: project?.id || 'proj-1',
      projectName: project?.name || 'BMC Control-M',
      role: allocForm.role,
      percent: Number(allocForm.percent),
      fromDate: allocForm.fromDate,
      toDate: allocForm.toDate,
    };

    if (periodCapacityPreview && periodCapacityPreview.totalPercent > 100) {
      setAllocError(
        `Weekly allocation reaches ${periodCapacityPreview.totalPercent}% (${periodCapacityPreview.totalHours}h / ${periodCapacityPreview.capacityHours}h available), exceeding the 100% weekly limit.`
      );
      return;
    }

    const ruleCheck = checkAllocation(personExisting, proposed);
    if (!ruleCheck.valid) {
      setAllocError(ruleCheck.message);
      return;
    }

    try {
      await createAllocation(proposed);
      showNotification(`Successfully allocated ${selectedPerson.name} (${allocForm.percent}%)`, 'success');
      setAllocateOpen(false);
      onRefresh && onRefresh();
    } catch (err) {
      setAllocError(err.message || 'Cannot complete allocation.');
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!taskForm.assigneeId) {
      showNotification('Assignee is mandatory. Every task must be linked to an allocated resource.', 'error');
      return;
    }
    if (!taskForm.estimateHrs || Number(taskForm.estimateHrs) <= 0) {
      showNotification('Estimated hours are mandatory and must be greater than zero.', 'error');
      return;
    }
    try {
      const assignee = allocatedMembers.find(
        (m) => (m.employeeId || m.employee_id || m.id) === taskForm.assigneeId
      );
      await createTask({
        ...taskForm,
        assignee_id: taskForm.assigneeId,
        assigneeName: assignee ? (assignee.employeeName || assignee.employee_name || assignee.name) : 'Team Member',
        estimate_hrs: Number(taskForm.estimateHrs),
        startDate: taskForm.startDate,
        dueDate: taskForm.dueDate,
        status: taskForm.status || 'todo',
        projectId: project?.id || 'proj-1',
        projectName: project?.name || 'BMC Control-M',
      });
      showNotification('Task created and linked to allocated resource', 'success');
      setTaskOpen(false);
      setTaskForm({
        title: '',
        assigneeId: '',
        estimateHrs: 8,
        startDate: '2026-11-10',
        dueDate: '2026-11-20',
        status: 'todo',
      });
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to create task', 'error');
    }
  };

  const handleOpenEditTask = (task) => {
    setSelectedTask(task);
    setEditTaskForm({
      title: task.title || '',
      assigneeId: task.assigneeId || task.assignee_id || '',
      estimateHrs: task.estimateHrs || task.estimate_hrs || 8,
      startDate: task.startDate || task.start_date || '',
      dueDate: task.dueDate || task.due_date || '',
      status: task.status || 'todo',
    });
    setEditTaskOpen(true);
  };

  const handleSaveEditTask = async (e) => {
    e.preventDefault();
    if (!editTaskForm.assigneeId) {
      showNotification('Assignee is mandatory.', 'error');
      return;
    }
    if (!editTaskForm.estimateHrs || Number(editTaskForm.estimateHrs) <= 0) {
      showNotification('Estimated hours are mandatory and must be greater than zero.', 'error');
      return;
    }
    try {
      const assignee = allocatedMembers.find(
        (m) => (m.employeeId || m.employee_id || m.id) === editTaskForm.assigneeId
      );
      await updateTask(selectedTask.id, {
        title: editTaskForm.title,
        assignee_id: editTaskForm.assigneeId,
        assigneeId: editTaskForm.assigneeId,
        assigneeName: assignee ? (assignee.employeeName || assignee.name) : selectedTask.assigneeName,
        estimate_hrs: Number(editTaskForm.estimateHrs),
        estimateHrs: Number(editTaskForm.estimateHrs),
        startDate: editTaskForm.startDate || selectedTask.startDate || null,
        dueDate: editTaskForm.dueDate,
        status: editTaskForm.status,
      });
      showNotification('Task updated successfully!', 'success');
      setEditTaskOpen(false);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to update task', 'error');
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete) return;
    try {
      await deleteTask(taskToDelete.id);
      showNotification(`Deleted task "${taskToDelete.title}"`, 'info');
      setTaskToDelete(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to delete task', 'error');
    }
  };

  const handleOpenEditDate = () => {
    setProjectEndDate(project?.dueDate || project?.endDate || '2027-03-31');
    setDateError('');
    setEditDateOpen(true);
  };

  const handleSaveProjectDate = async (e) => {
    e.preventDefault();
    if (project?.startDate && projectEndDate < project.startDate) {
      setDateError(`End date cannot be earlier than start date (${project.startDate})`);
      return;
    }
    try {
      await updateProject(project?.id || 'proj-1', {
        dueDate: projectEndDate,
        endDate: projectEndDate,
      });
      showNotification('Project end / delivery date updated successfully!', 'success');
      setEditDateOpen(false);
      onRefresh && onRefresh();
    } catch (err) {
      setDateError(err.message || 'Failed to update delivery date');
    }
  };

  const matchColumns = [
    {
      field: 'name',
      headerName: 'Person',
      minWidth: 170,
      renderCell: (row) => (
        <Box
          sx={{
            cursor: onResourceClick ? 'pointer' : 'default',
            '&:hover': { textDecoration: onResourceClick ? 'underline' : 'none' },
          }}
          onClick={() => onResourceClick && onResourceClick(row)}
        >
          <Typography variant="body2" fontWeight={600} color={onResourceClick ? 'primary.main' : 'inherit'}>
            {row.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.designation}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'skillMatch',
      headerName: 'Skill Match %',
      minWidth: 185,
      renderCell: (row) => (
        <Box>
          <ProgressCell percent={row.skillMatch} />
          {row.primaryMatch !== undefined && (
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
              Primary {row.primaryMatch}%
              {row.secondaryMatch !== null && row.secondaryMatch !== undefined
                ? ` · Secondary ${row.secondaryMatch}%`
                : ' · Primary only'}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      field: 'decision',
      headerName: 'Eligibility',
      minWidth: 140,
      renderCell: (row) => {
        const decision = row.finalDecision || row.decision;
        if (!decision) return <StatusChip label="Eligible" tone="success" />;
        const tone =
          decision === 'eligible'
            ? 'success'
            : decision === 'conditional' || decision === 'capacity_warning'
            ? 'warning'
            : 'danger';
        const label =
          decision === 'capacity_warning'
            ? 'Capacity Warning'
            : row.decisionLabel || (decision === 'eligible' ? 'Eligible' : decision === 'conditional' ? 'Conditional' : 'Not eligible');
        return <StatusChip label={label} tone={tone} />;
      },
    },
    {
      field: 'freeOnStart',
      headerName: 'Allocation Status (Multi-Project)',
      minWidth: 220,
      renderCell: (row) => {
        const personAllocs = (allocations || []).filter(
          (a) => (a.employeeId || a.employee_id) === row.id && a.status !== 'RELEASED'
        );
        const totalConcurrent = personAllocs.reduce((sum, a) => sum + Number(a.percent || 0), 0);
        const allocated = personAllocs.length > 0 ? totalConcurrent : Math.max(0, 100 - (row.freeOnStart || 0));
        const freeCap = Math.max(0, 100 - allocated);
        return (
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {allocated}% Allocated · {freeCap}% Free
            </Typography>
            {personAllocs.length > 0 ? (
              <Typography variant="caption" color="text.secondary" display="block">
                Simultaneous:{' '}
                {personAllocs
                  .map((a) => `${a.projectName || a.projectId} (${a.percent}%)`)
                  .join(' + ')}
              </Typography>
            ) : (
              <Typography variant="caption" color="text.secondary">
                Ready for simultaneous multi-project allocation
              </Typography>
            )}
          </Box>
        );
      },
    },
    {
      field: 'availability',
      headerName: 'Availability',
      minWidth: 140,
      renderCell: (row) => <StatusChip status={row.availability} />,
    },
    {
      field: 'score',
      headerName: 'Overall Score',
      minWidth: 120,
      align: 'center',
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={700} sx={{ fontSize: '1rem' }}>
          {row.overallScore !== undefined ? `${row.overallScore}%` : row.score}
        </Typography>
      ),
    },
    {
      field: 'action',
      headerName: 'Action',
      minWidth: 125,
      align: 'right',
      renderCell: (row) => {
        const isNotEligible = row.decision === 'not_eligible' || row.finalDecision === 'not_eligible';
        return (
          <Tooltip title={isNotEligible ? 'Not eligible: Primary skill match < 80%' : 'Allocate resource'}>
            <span>
              <Button
                variant="contained"
                size="small"
                disabled={isNotEligible}
                onClick={() => handleOpenAllocate(row)}
                sx={{
                  py: 0.5,
                  px: 2,
                  backgroundColor: isNotEligible ? undefined : THEME_COLORS.primary,
                  fontSize: '0.8125rem',
                }}
              >
                {isNotEligible ? 'Not eligible' : 'Allocate'}
              </Button>
            </span>
          </Tooltip>
        );
      },
    },
  ];

  const taskColumns = [
    { field: 'title', headerName: 'Task Title', minWidth: 200 },
    {
      field: 'assigneeName',
      headerName: 'Assigned To',
      minWidth: 140,
      renderCell: (row) => (
        <Typography
          variant="body2"
          sx={{
            cursor: onResourceClick ? 'pointer' : 'default',
            color: onResourceClick ? 'primary.main' : 'inherit',
            fontWeight: 600,
            '&:hover': { textDecoration: onResourceClick ? 'underline' : 'none' },
          }}
          onClick={() =>
            onResourceClick &&
            onResourceClick({
              id: row.assigneeId || row.assignee_id,
              name: row.assigneeName,
            })
          }
        >
          {row.assigneeName || 'Unassigned'}
        </Typography>
      ),
    },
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
    {
      field: 'actions',
      headerName: 'Action',
      minWidth: 165,
      align: 'right',
      renderCell: (row) => (
        <Box sx={{ display: 'inline-flex', gap: 0.75, justifyContent: 'flex-end' }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => handleOpenEditTask(row)}
            sx={{ py: 0.25, px: 1.5, fontSize: '0.75rem' }}
          >
            Edit
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<DeleteOutlineIcon sx={{ fontSize: 15 }} />}
            onClick={() => setTaskToDelete(row)}
            sx={{ py: 0.25, px: 1.25, fontSize: '0.75rem' }}
          >
            Delete
          </Button>
        </Box>
      ),
    },
    {
      field: 'publishPlan',
      headerName: 'Publish Plan',
      minWidth: 165,
      align: 'center',
      renderCell: (row) => {
        const published = isTaskPublished(row);
        return (
          <Tooltip title={published ? 'Published to team — click to unpublish' : 'Unpublished draft — click to publish'}>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                px: 1,
                py: 0.25,
                borderRadius: 2,
                border: '1px solid',
                borderColor: published ? 'success.light' : 'divider',
                backgroundColor: published ? 'rgba(34, 197, 94, 0.08)' : 'transparent',
              }}
            >
              {published ? (
                <PublicOutlinedIcon sx={{ fontSize: 16, color: 'success.main' }} />
              ) : (
                <VisibilityOffOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
              )}
              <Switch
                size="small"
                checked={published}
                onChange={() => handleTogglePublishTask(row)}
                color="success"
                inputProps={{ 'aria-label': `Toggle publish for ${row.title}` }}
              />
              <Typography
                variant="caption"
                fontWeight={600}
                color={published ? 'success.main' : 'text.secondary'}
              >
                {published ? 'Published' : 'Unpublished'}
              </Typography>
            </Box>
          </Tooltip>
        );
      },
    },
  ];

  const showPlanning = section === 'all' || section === 'planning';
  const showTasks = section === 'all' || section === 'tasks';

  return (
    <Box>
      {/* 1. Project Summary Card + Work % Formula Explanation */}
      {showPlanning && (
        <SectionCard sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 700, mb: 0.5 }}>
                {project?.name || 'BMC Control-M'}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 1.5 }}>
                <Typography variant="body2" color="text.secondary">
                  Client: {project?.client || 'BMC'} · {formatDate(project?.startDate || '2026-04-01')} – {formatDate(project?.dueDate || project?.endDate || '2027-03-31')} · Budget: sample value
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={handleOpenEditDate}
                  sx={{ py: 0.2, px: 1, fontSize: '0.75rem' }}
                >
                  Edit End Date
                </Button>
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                {(project?.technologies || ['Control-M', 'Python', 'React', 'PostgreSQL', 'AWS']).map((tech) => (
                  <Chip key={tech} label={tech} size="small" variant="outlined" />
                ))}
              </Box>
              {/* How Work % is calculated info banner */}
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 1.5,
                  backgroundColor: 'rgba(251, 102, 0, 0.08)',
                  border: '1px solid rgba(251, 102, 0, 0.25)',
                }}
              >
                <InfoOutlinedIcon sx={{ fontSize: 16, color: THEME_COLORS.primary }} />
                <Typography variant="caption" color="text.primary" fontWeight={500}>
                  <strong>Work % Formula:</strong> (Estimated Hours of Done Tasks ÷ Total Estimated Hours) × 100
                  {totalEstHrs > 0 && (
                    <>
                      {' '}
                      = <strong>{doneEstHrs}h / {totalEstHrs}h = {computedWorkPct}%</strong>
                    </>
                  )}
                </Typography>
              </Box>
            </Box>
            <StatusChip status="on_track" label="On track" />
          </Box>
        </SectionCard>
      )}

      {/* 2. Step 1: Find People (Supports Simultaneous Multi-Project Work) */}
      {showPlanning && (
        <SectionCard
          title="1 · Find people"
          subtitle="Check skill eligibility first (Primary ≥ 80%, Secondary ≥ 50%; 80% Primary + 20% Secondary), then verify weekly hours ≤ 100%."
          noPadding
          sx={{ mb: 3 }}
        >
          <DataTable columns={matchColumns} rows={matches} />
        </SectionCard>
      )}

      {/* 3. Step 2: Tasks & Milestones (Per-Task Publish/Unpublish toggle after Action) */}
      {showTasks && (
        <SectionCard
          title="Tasks & Milestones Plan"
          subtitle="Break down deliverables, allocate active work to assigned resources, and toggle Published / Unpublished per task. Completed tasks are automatically removed from this active list."
          noPadding
          sx={{ mb: 3 }}
          actions={
            <Button variant="contained" size="small" color="primary" onClick={() => setTaskOpen(true)}>
              + Add Task
            </Button>
          }
        >
          <DataTable columns={taskColumns} rows={activeProjectTasks} />
        </SectionCard>
      )}

      {/* Allocate Dialog (MG-3 with 100% rule validation) */}
      <Dialog open={allocateOpen} onClose={() => setAllocateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>
          Allocate {selectedPerson?.name}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Assign <strong>{selectedPerson?.name}</strong> to project <strong>{project?.name || 'BMC Control-M'}</strong>. Total commitment cannot exceed 100% on any day.
          </Typography>

          {selectedPerson?.decision === 'conditional' && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              Conditional match (Primary {selectedPerson.primaryMatch}%, Secondary {selectedPerson.secondaryMatch}% &lt; 50%). Manager review / training support recommended.
            </Alert>
          )}

          {selectedPerson?.decision === 'not_eligible' && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
              Not eligible by skill check (Primary {selectedPerson.primaryMatch}% &lt; 80% minimum).
            </Alert>
          )}

          {periodCapacityPreview && (
            <Alert
              severity={periodCapacityPreview.totalPercent > 100 ? 'error' : periodCapacityPreview.totalPercent === 100 ? 'info' : 'success'}
              sx={{ mb: 2, borderRadius: 2 }}
            >
              Weekly Period Check ({periodCapacityPreview.periodStart} – {periodCapacityPreview.periodEnd}):{' '}
              <strong>{periodCapacityPreview.totalHours}h / {periodCapacityPreview.capacityHours}h</strong> ={' '}
              <strong>{periodCapacityPreview.totalPercent}%</strong> ({periodCapacityPreview.freeHours}h free
              {periodCapacityPreview.leaveHours > 0 ? `, ${periodCapacityPreview.leaveHours}h leave deducted` : ''}).
            </Alert>
          )}

          {allocError && (
            <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
              {allocError}
            </Alert>
          )}

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Role on Project"
                fullWidth
                value={allocForm.role}
                onChange={(e) => setAllocForm({ ...allocForm, role: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Allocation % (1–100)"
                type="number"
                fullWidth
                inputProps={{ min: 1, max: 100 }}
                value={allocForm.percent}
                onChange={(e) => setAllocForm({ ...allocForm, percent: Number(e.target.value) })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="From Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={allocForm.fromDate}
                onChange={(e) => setAllocForm({ ...allocForm, fromDate: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="To Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={allocForm.toDate}
                onChange={(e) => setAllocForm({ ...allocForm, toDate: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setAllocateOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmAllocate}
            variant="contained"
            color="primary"
            disabled={
              selectedPerson?.decision === 'not_eligible' ||
              selectedPerson?.finalDecision === 'not_eligible' ||
              (periodCapacityPreview && periodCapacityPreview.totalPercent > 100)
            }
          >
            Confirm Allocation
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Task Dialog */}
      <Dialog open={taskOpen} onClose={() => setTaskOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleCreateTask}>
          <DialogTitle sx={{ fontWeight: 600 }}>Create New Task</DialogTitle>
          <DialogContent>
            <TextField
              label="Task Title"
              fullWidth
              required
              sx={{ mb: 2, mt: 1 }}
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            />

            {/* Filtered Assignee dropdown - only employees active on project (Feature 5) */}
            <TextField
              select
              label="Assignee (Must have active allocation on project)"
              fullWidth
              required
              sx={{ mb: 2 }}
              value={taskForm.assigneeId}
              onChange={(e) => setTaskForm({ ...taskForm, assigneeId: e.target.value })}
              helperText="Only team members allocated to this project can be assigned"
            >
              {allocatedMembers.length === 0 ? (
                <MenuItem disabled value="">
                  No active allocations on this project. Allocate team members first.
                </MenuItem>
              ) : (
                allocatedMembers.map((m) => {
                  const id = m.employeeId || m.employee_id || m.id;
                  const name = m.employeeName || m.employee_name || m.name || 'Team Member';
                  return (
                    <MenuItem key={id} value={id}>
                      {name} ({m.percent || 100}% allocated)
                    </MenuItem>
                  );
                })
              )}
            </TextField>

            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Estimate Hours"
                  type="number"
                  fullWidth
                  required
                  value={taskForm.estimateHrs}
                  onChange={(e) => setTaskForm({ ...taskForm, estimateHrs: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Start Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={taskForm.startDate}
                  onChange={(e) => setTaskForm({ ...taskForm, startDate: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Due Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                />
              </Grid>
            </Grid>

            <TextField
              select
              label="Status"
              fullWidth
              value={taskForm.status}
              onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
            >
              {taskStatuses.map((st) => (
                <MenuItem key={st.key} value={st.key}>
                  {st.label}
                </MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setTaskOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Create Task
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Edit Task Dialog (Per Manager Demo Requirement) */}
      <Dialog open={editTaskOpen} onClose={() => setEditTaskOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveEditTask}>
          <DialogTitle sx={{ fontWeight: 600 }}>Edit Task</DialogTitle>
          <DialogContent>
            <TextField
              label="Task Title"
              fullWidth
              required
              sx={{ mb: 2, mt: 1 }}
              value={editTaskForm.title}
              onChange={(e) => setEditTaskForm({ ...editTaskForm, title: e.target.value })}
            />

            <TextField
              select
              label="Assignee (Must have active allocation on project)"
              fullWidth
              required
              sx={{ mb: 2 }}
              value={editTaskForm.assigneeId}
              onChange={(e) => setEditTaskForm({ ...editTaskForm, assigneeId: e.target.value })}
            >
              {allocatedMembers.map((m) => {
                const id = m.employeeId || m.employee_id || m.id;
                const name = m.employeeName || m.employee_name || m.name || 'Team Member';
                return (
                  <MenuItem key={id} value={id}>
                    {name} ({m.percent || 100}% allocated)
                  </MenuItem>
                );
              })}
            </TextField>

            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Estimate Hours"
                  type="number"
                  fullWidth
                  required
                  value={editTaskForm.estimateHrs}
                  onChange={(e) => setEditTaskForm({ ...editTaskForm, estimateHrs: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Start Date"
                  type="date"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={editTaskForm.startDate}
                  onChange={(e) => setEditTaskForm({ ...editTaskForm, startDate: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Due Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={editTaskForm.dueDate}
                  onChange={(e) => setEditTaskForm({ ...editTaskForm, dueDate: e.target.value })}
                  helperText="Adjust task due date if delivery schedule changed"
                />
              </Grid>
            </Grid>

            <TextField
              select
              label="Status"
              fullWidth
              value={editTaskForm.status}
              onChange={(e) => setEditTaskForm({ ...editTaskForm, status: e.target.value })}
            >
              {taskStatuses.map((st) => (
                <MenuItem key={st.key} value={st.key}>
                  {st.label}
                </MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditTaskOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Save Changes
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Edit Project Delivery Date Dialog (Per Demo: End Date Editable by Manager/Sales) */}
      <Dialog open={editDateOpen} onClose={() => setEditDateOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveProjectDate}>
          <DialogTitle sx={{ fontWeight: 600 }}>Edit Delivery Date</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2, mt: 1 }}>
              Update the project delivery date for <strong>{project?.name || 'Project'}</strong>.
              Start date: <strong>{formatDate(project?.startDate || '2026-04-01')}</strong>.
            </Typography>

            {dateError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {dateError}
              </Alert>
            )}

            <TextField
              label="New Project End / Delivery Date"
              type="date"
              fullWidth
              required
              InputLabelProps={{ shrink: true }}
              value={projectEndDate}
              onChange={(e) => setProjectEndDate(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditDateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Update Date
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Delete Task Confirmation Dialog */}
      <Dialog open={Boolean(taskToDelete)} onClose={() => setTaskToDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete Task?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Do you want to permanently delete{' '}
            <strong>{taskToDelete?.title || 'this task'}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setTaskToDelete(null)}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleConfirmDeleteTask}>
            Delete Task
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default PlanProjectTab;

