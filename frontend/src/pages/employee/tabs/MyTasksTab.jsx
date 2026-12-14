import React, { useState, useEffect, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { NoteDialog } from '../../../components/common/NoteDialog';
import { formatDate } from '../../../utils/dates';
import { formatClockHours } from '../../../utils/timesheetAutoFill';
import { updateTask } from '../../../api/services/taskService';
import { createTimeEntry } from '../../../api/services/timesheetService';
import { useNotification } from '../../../context/NotificationContext';
import { useTaskStatuses } from '../../../context/TaskStatusContext';

export function MyTasksTab({
  tasks = [],
  myProjects = [],
  onOpenLogHours,
  onRefresh,
}) {
  const theme = useTheme();
  const { showNotification } = useNotification();
  const { statuses: contextStatuses } = useTaskStatuses();

  const [selectedProject, setSelectedProject] = useState('all');
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [blockerDialogOpen, setBlockerDialogOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasRunningTask = (tasks || []).some((t) => t.status === 'in_progress' && t.startedAt);
  useEffect(() => {
    if (!hasRunningTask) return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasRunningTask]);

  const projectOptions = useMemo(() => {
    const map = new Map();
    (myProjects || []).forEach((p) => {
      const name = p.projectName || p.name;
      const id = p.projectId || p.id || name;
      if (name && !map.has(name)) {
        map.set(name, { id, name });
      }
    });
    (tasks || []).forEach((t) => {
      const name = t.projectName || 'Assigned Project';
      const id = t.projectId || t.project_id || name;
      if (!map.has(name)) {
        map.set(name, { id, name });
      }
    });
    return Array.from(map.values());
  }, [myProjects, tasks]);

  const filteredTasks = useMemo(() => {
    if (selectedProject === 'all') return tasks || [];
    return (tasks || []).filter(
      (t) =>
        (t.projectName && t.projectName === selectedProject) ||
        (t.projectId && t.projectId === selectedProject)
    );
  }, [tasks, selectedProject]);

  const columns = useMemo(
    () =>
      (contextStatuses?.length
        ? contextStatuses
        : [
          { key: 'todo', label: 'To Do', color: '#6B7280' },
          { key: 'in_progress', label: 'In Progress', color: '#FB6600' },
          { key: 'blocked', label: 'Blocked', color: '#EF4444' },
          { key: 'done', label: 'Done', color: '#16A34A' },
        ]
      ).map((st) => ({
        ...st,
        isDanger: st.key === 'blocked',
        isSuccess: st.key === 'done' || st.key === 'completed',
      })),
    [contextStatuses]
  );

  const statusMetaMap = useMemo(() => {
    const map = {};
    columns.forEach((c) => {
      map[c.key] = c;
    });
    return map;
  }, [columns]);

  const handleOpenMenu = (e, task) => {
    setMenuAnchor(e.currentTarget);
    setSelectedTask(task);
  };

  const handleCloseMenu = () => {
    setMenuAnchor(null);
  };

  const handleStartTask = async (task) => {
    if (!task) return;
    const startedAt = new Date().toISOString();
    const workDate = dayjs(startedAt).format('YYYY-MM-DD');
    try {
      await updateTask(task.id, {
        status: 'in_progress',
        startedAt,
        started_at: startedAt,
        workDate,
        work_date: workDate,
      });
      showNotification(
        `Started "${task.title}" on ${formatDate(workDate)} at ${dayjs(startedAt).format('hh:mm A')}. Tracking hours & minutes.`,
        'info'
      );
      handleCloseMenu();
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleStopOrCompleteTask = async (task, targetStatus = 'in_progress') => {
    if (!task) return;
    try {
      const workDate = dayjs().format('YYYY-MM-DD');
      let addedDecimalHrs = 0;
      if (task.startedAt) {
        const diffMs = Math.max(60000, Date.now() - new Date(task.startedAt).getTime());
        const elapsedMinutes = Math.max(1, Math.round(diffMs / 60000));
        addedDecimalHrs = Number((elapsedMinutes / 60).toFixed(4));
        await createTimeEntry({
          taskId: task.id,
          taskTitle: task.title,
          employeeId: task.assigneeId || 'emp-4',
          employeeName: task.assigneeName || 'Test Employee',
          workDate,
          hours: addedDecimalHrs,
          note: `Auto-tracked session for "${task.title}" (${formatClockHours(addedDecimalHrs)} hrs)`,
          source: 'task_timer',
        });
      }
      const nextLoggedHrs = Number((Number(task.loggedHrs || 0) + addedDecimalHrs).toFixed(4));
      await updateTask(task.id, {
        status: targetStatus,
        loggedHrs: nextLoggedHrs,
        logged_hrs: nextLoggedHrs,
        startedAt: null,
        started_at: null,
        workDate,
        work_date: workDate,
        ...(targetStatus === 'done' ? { completedAt: workDate } : {}),
      });
      if (addedDecimalHrs > 0) {
        showNotification(
          `Logged ${formatClockHours(addedDecimalHrs)} hrs on ${formatDate(workDate)} for "${task.title}"`,
          'success'
        );
      } else {
        showNotification(`Task status updated to ${targetStatus}`, 'success');
      }
      handleCloseMenu();
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedTask) return;
    if (newStatus === 'in_progress' && (selectedTask.status !== 'in_progress' || !selectedTask.startedAt)) {
      return handleStartTask(selectedTask);
    }
    if (newStatus === 'done') {
      return handleStopOrCompleteTask(selectedTask, 'done');
    }
    try {
      await updateTask(selectedTask.id, { status: newStatus });
      showNotification(`Task status updated to ${newStatus}`, 'success');
      handleCloseMenu();
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleOpenBlocker = () => {
    handleCloseMenu();
    setBlockerDialogOpen(true);
  };

  const handleSaveBlocker = async (reason) => {
    if (!selectedTask) return;
    try {
      await updateTask(selectedTask.id, {
        status: 'blocked',
        blockedReason: reason,
        blockedReportedDaysAgo: 0,
      });
      showNotification('Blocker reported and team notified', 'warning');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const getStatusChipStyle = (statusKey) => {
    if (statusKey === 'blocked') return { bgcolor: '#FEE2E2', color: '#991B1B' };
    if (statusKey === 'done' || statusKey === 'completed') return { bgcolor: '#DCFCE7', color: '#166534' };
    if (statusKey === 'in_progress') return { bgcolor: '#FFEDD5', color: '#C2410C' };
    return { bgcolor: 'rgba(107, 114, 128, 0.14)', color: 'text.primary' };
  };

  return (
    <Box>
      {/* Project Select Box */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-start', mb: 2.5 }}>
        <TextField
          select
          size="small"
          label="Select Project"
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          sx={{ minWidth: 230 }}
        >
          <MenuItem value="all">All Projects</MenuItem>
          {projectOptions.map((proj) => (
            <MenuItem key={proj.name} value={proj.name}>
              {proj.name}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {/* Kanban Status Columns for Selected Project */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            lg: `repeat(${Math.min(columns.length, 4)}, 1fr)`,
          },
          gap: 2.5,
        }}
      >
        {columns.map((col) => {
          const colTasks = filteredTasks.filter((t) => t.status === col.key);

          return (
            <Box
              key={col.key}
              sx={{
                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : '#F9FAFB',
                borderRadius: 2.5,
                p: 2,
                border: `1px solid ${theme.palette.divider}`,
                minHeight: 320,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  {col.label}
                </Typography>
                <Chip
                  label={colTasks.length}
                  size="small"
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    height: 20,
                    minWidth: 22,
                    bgcolor: col.isDanger ? '#FEE2E2' : col.isSuccess ? '#DCFCE7' : 'rgba(0, 0, 0, 0.06)',
                    color: col.isDanger ? '#991B1B' : col.isSuccess ? '#166534' : 'text.primary',
                  }}
                />
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {colTasks.length === 0 ? (
                  <Typography variant="caption" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                    No tasks in {col.label}
                  </Typography>
                ) : (
                  colTasks.map((task) => {
                    const est = Number(task.estimateHrs || task.estimate_hrs || 0);
                    const logged = Number(task.loggedHrs || task.logged_hrs || 0);
                    const statusLabel = statusMetaMap[task.status]?.label || col.label;
                    const chipStyle = getStatusChipStyle(task.status);

                    return (
                      <Card
                        key={task.id}
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          border: `1px solid ${theme.palette.divider}`,
                        }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
                          <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.3 }}>
                            {task.title}
                          </Typography>
                          <IconButton
                            size="small"
                            onClick={(e) => handleOpenMenu(e, task)}
                            sx={{ p: 0.25, mt: -0.5, mr: -0.5 }}
                          >
                            <MoreVertIcon fontSize="small" />
                          </IconButton>
                        </Box>

                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75, flexWrap: 'wrap' }}>
                          <Chip
                            label={statusLabel}
                            size="small"
                            sx={{
                              height: 20,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              ...chipStyle,
                            }}
                          />
                          <Typography variant="caption" color="text.secondary">
                            {task.projectName}
                          </Typography>
                        </Box>

                        {task.status === 'in_progress' ? (
                          <Box>
                            {est > 0 && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                {formatClockHours(logged)} of {formatClockHours(est)} hrs
                              </Typography>
                            )}
                            {task.startedAt && (() => {
                              const elapsedSecs = Math.max(0, Math.floor((nowMs - new Date(task.startedAt).getTime()) / 1000));
                              const h = Math.floor(elapsedSecs / 3600);
                              const m = Math.floor((elapsedSecs % 3600) / 60);
                              const s = elapsedSecs % 60;
                              return (
                                <Typography variant="caption" color="primary.main" fontWeight={600} display="block" sx={{ mt: 0.25 }}>
                                  Started {formatDate(task.workDate || task.startedAt)} · {h}.{String(m).padStart(2, '0')}h ({String(s).padStart(2, '0')}s)
                                </Typography>
                              );
                            })()}
                            {!task.startedAt && task.workDate && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                Last worked {formatDate(task.workDate)}
                              </Typography>
                            )}
                          </Box>
                        ) : task.status === 'blocked' ? (
                          <Typography variant="caption" color="error.main" fontWeight={500} display="block">
                            {task.blockedReason || 'Waiting on: HR · reported 2 days ago'}
                          </Typography>
                        ) : task.status === 'done' ? (
                          <Typography variant="caption" color="text.secondary" display="block">
                            Completed {formatDate(task.completedAt || task.workDate || '2026-11-03')} · {formatClockHours(logged)} hrs logged
                          </Typography>
                        ) : (
                          <Typography variant="caption" color="text.secondary" display="block">
                            Due {formatDate(task.dueDate)}
                          </Typography>
                        )}

                        <Box sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                          {(task.status === 'todo' || (task.status === 'in_progress' && !task.startedAt)) && (
                            <Button
                              size="small"
                              variant="contained"
                              color="primary"
                              startIcon={<PlayArrowRoundedIcon sx={{ fontSize: 15 }} />}
                              onClick={() => handleStartTask(task)}
                              sx={{ fontSize: '0.72rem', py: 0.25, px: 1 }}
                            >
                              Start Task
                            </Button>
                          )}
                          {task.status === 'in_progress' && task.startedAt && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="success"
                              startIcon={<StopRoundedIcon sx={{ fontSize: 15 }} />}
                              onClick={() => handleStopOrCompleteTask(task, 'done')}
                              sx={{ fontSize: '0.72rem', py: 0.25, px: 1 }}
                            >
                              Complete & Log
                            </Button>
                          )}
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => onOpenLogHours && onOpenLogHours(task)}
                            sx={{ fontSize: '0.75rem', p: 0, minWidth: 0, color: 'primary.main' }}
                          >
                            Log hours
                          </Button>
                        </Box>
                      </Card>
                    );
                  })
                )}
              </Box>
            </Box>
          );
        })}
      </Box>

      {/* Task Action Menu */}
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleCloseMenu}>
        <MenuItem onClick={() => { handleCloseMenu(); onOpenLogHours && onOpenLogHours(selectedTask); }}>
          Log Hours
        </MenuItem>
        <MenuItem onClick={() => handleStatusChange('in_progress')}>
          Set In Progress
        </MenuItem>
        <MenuItem onClick={handleOpenBlocker} sx={{ color: 'error.main' }}>
          Report Blocker
        </MenuItem>
        <MenuItem onClick={() => handleStatusChange('done')} sx={{ color: 'success.main' }}>
          Mark as Done
        </MenuItem>
      </Menu>

      {/* Report Blocker Dialog */}
      <NoteDialog
        open={blockerDialogOpen}
        title="Report Task Blocker"
        prompt="Explain what or who is blocking this task (e.g. Waiting on HR credentials / API dependencies):"
        placeholder="Describe the blocker..."
        minLength={5}
        confirmLabel="Report Blocker"
        confirmColor="error"
        onClose={() => setBlockerDialogOpen(false)}
        onSubmit={handleSaveBlocker}
      />
    </Box>
  );
}

export default MyTasksTab;
