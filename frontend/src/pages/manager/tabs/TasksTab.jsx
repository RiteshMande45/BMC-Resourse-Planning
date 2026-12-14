import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import IconButton from '@mui/material/IconButton';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import Divider from '@mui/material/Divider';
import { useTheme } from '@mui/material/styles';
import { SectionCard } from '../../../components/common/SectionCard';
import { formatDate } from '../../../utils/dates';
import { updateTask, deleteTask } from '../../../api/services/taskService';
import { useNotification } from '../../../context/NotificationContext';
import { useTaskStatuses } from '../../../context/TaskStatusContext';

export function TasksTab({ tasks = [], onRefresh }) {
  const theme = useTheme();
  const { showNotification } = useNotification();
  const { statuses: columns, removeStatus } = useTaskStatuses();
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [activeTask, setActiveTask] = useState(null);
  const [colMenuAnchor, setColMenuAnchor] = useState(null);
  const [activeColumn, setActiveColumn] = useState(null);
  const [statusToDelete, setStatusToDelete] = useState(null);

  // Edit task modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    startDate: '',
    dueDate: '',
    estimateHrs: 8,
    status: 'todo',
    blockedReason: '',
  });

  // Delete confirmation dialog state (two options: Cancel / Delete Task)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState(null);

  const handleOpenMenu = (e, task) => {
    setMenuAnchor(e.currentTarget);
    setActiveTask(task);
  };

  const handleCloseMenu = () => {
    setMenuAnchor(null);
    setActiveTask(null);
  };

  const handleOpenEdit = () => {
    if (!activeTask) return;
    setEditForm({
      title: activeTask.title || '',
      startDate: activeTask.startDate || activeTask.start_date || '',
      dueDate: activeTask.dueDate || activeTask.due_date || '',
      estimateHrs: activeTask.estimateHrs || activeTask.estimate_hrs || 8,
      status: activeTask.status || 'todo',
      blockedReason: activeTask.blockedReason || '',
    });
    setMenuAnchor(null);
    setEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!activeTask) return;
    try {
      await updateTask(activeTask.id, {
        title: editForm.title,
        startDate: editForm.startDate || activeTask.startDate || null,
        dueDate: editForm.dueDate,
        estimateHrs: Number(editForm.estimateHrs),
        estimate_hrs: Number(editForm.estimateHrs),
        status: editForm.status,
        blockedReason: editForm.status === 'blocked' ? editForm.blockedReason : null,
      });
      showNotification('Task updated successfully', 'success');
      setEditOpen(false);
      setActiveTask(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to update task', 'error');
    }
  };

  const handleRequestDeleteTask = (task = activeTask) => {
    if (!task) return;
    setTaskToDelete(task);
    setMenuAnchor(null);
    setActiveTask(null);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete) return;
    try {
      await deleteTask(taskToDelete.id);
      showNotification(`Deleted task "${taskToDelete.title}"`, 'info');
      setDeleteDialogOpen(false);
      setTaskToDelete(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message || 'Failed to delete task', 'error');
    }
  };

  const handleCancelDeleteTask = () => {
    setDeleteDialogOpen(false);
    setTaskToDelete(null);
  };

  const handleOpenColMenu = (e, col) => {
    setColMenuAnchor(e.currentTarget);
    setActiveColumn(col);
  };

  const handleCloseColMenu = () => {
    setColMenuAnchor(null);
    setActiveColumn(null);
  };

  const handleRequestDeleteStatus = (col = activeColumn) => {
    if (!col) return;
    setStatusToDelete(col);
    setColMenuAnchor(null);
    setActiveColumn(null);
  };

  const handleConfirmDeleteStatus = () => {
    if (!statusToDelete) return;
    removeStatus(statusToDelete.key);
    showNotification(`Deleted "${statusToDelete.label}" status from Task & Milestone Tracking`, 'info');
    setStatusToDelete(null);
  };

  const handleCancelDeleteStatus = () => {
    setStatusToDelete(null);
  };

  const handleMoveStatus = async (newStatus) => {
    if (!activeTask) return;
    try {
      await updateTask(activeTask.id, { status: newStatus });
      showNotification(`Moved task to ${newStatus}`, 'success');
      handleCloseMenu();
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  return (
    <SectionCard title="Task & Milestone Tracking" subtitle="Kanban status of deliverables across managed projects.">
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            lg: `repeat(${Math.min(columns.length, 5)}, minmax(220px, 1fr))`,
          },
          gap: 2.5,
          overflowX: 'auto',
        }}
      >
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);

          return (
            <Box
              key={col.key}
              sx={{
                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : '#F9FAFB',
                borderRadius: 2.5,
                p: 2,
                border: `1px solid ${theme.palette.divider}`,
                minHeight: 400,
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  {col.label}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Chip
                    label={colTasks.length}
                    size="small"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      height: 22,
                      bgcolor: col.color,
                      color: '#FFFFFF',
                    }}
                  />
                  <IconButton
                    size="small"
                    aria-label={`Column actions for ${col.label}`}
                    onClick={(e) => handleOpenColMenu(e, col)}
                    sx={{ p: 0.25 }}
                  >
                    <MoreVertIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {colTasks.map((task) => {
                  const isLate = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'done';
                  const isOverEstimate = task.loggedHrs > task.estimateHrs;

                  return (
                    <Card
                      key={task.id}
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.04)',
                        border: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                        <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.3 }}>
                          {task.title}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0, mt: -0.5, mr: -0.5 }}>
                          <IconButton
                            size="small"
                            color="error"
                            aria-label={`Delete ${task.title}`}
                            onClick={() => handleRequestDeleteTask(task)}
                            sx={{ p: 0.25 }}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={`More actions for ${task.title}`}
                            onClick={(e) => handleOpenMenu(e, task)}
                            sx={{ p: 0.25 }}
                          >
                            <MoreVertIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      </Box>

                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                        {task.projectName} · {task.assigneeName}
                      </Typography>

                      {task.blockedReason && (
                        <Box sx={{ p: 1, mb: 1, bgcolor: 'rgba(239, 68, 68, 0.1)', borderRadius: 1 }}>
                          <Typography variant="caption" color="error.main" fontWeight={600} display="block">
                            BLOCKER:
                          </Typography>
                          <Typography variant="caption" color="error.dark">
                            {task.blockedReason}
                          </Typography>
                        </Box>
                      )}

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          Due {formatDate(task.dueDate)}
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                          {isLate && <Chip label="Late" size="small" color="error" sx={{ height: 20, fontSize: '0.6875rem' }} />}
                          {isOverEstimate && <Chip label="Over Est" size="small" color="warning" sx={{ height: 20, fontSize: '0.6875rem' }} />}
                        </Box>
                      </Box>
                    </Card>
                  );
                })}
              </Box>
            </Box>
          );
        })}
      </Box>

      {/* Task status change & action menu */}
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleCloseMenu}>
        <MenuItem onClick={handleOpenEdit} sx={{ fontWeight: 600, color: 'primary.main' }}>
          ✏️ Edit Task Details
        </MenuItem>
        <MenuItem onClick={() => handleRequestDeleteTask(activeTask)} sx={{ fontWeight: 600, color: 'error.main' }}>
          <DeleteOutlineIcon fontSize="small" sx={{ mr: 1 }} />
          Delete Task
        </MenuItem>
        <Divider sx={{ my: 0.5 }} />
        <Typography variant="caption" sx={{ px: 2, py: 0.5, display: 'block', color: 'text.secondary' }}>
          MOVE STATUS
        </Typography>
        {columns.map((col) => (
          <MenuItem key={col.key} onClick={() => handleMoveStatus(col.key)}>
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: col.color, mr: 1 }} />
            {col.label}
          </MenuItem>
        ))}
      </Menu>

      {/* Edit Task Dialog (Per Manager Demo Requirement: adjust due date, estimate, status) */}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveEdit}>
          <DialogTitle sx={{ fontWeight: 600 }}>Edit Task Details</DialogTitle>
          <DialogContent>
            <TextField
              label="Task Title"
              fullWidth
              required
              sx={{ mb: 2, mt: 1 }}
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />

            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Estimate Hours"
                  type="number"
                  fullWidth
                  required
                  value={editForm.estimateHrs}
                  onChange={(e) => setEditForm({ ...editForm, estimateHrs: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Start Date"
                  type="date"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={editForm.startDate}
                  onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Due Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={editForm.dueDate}
                  onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                  helperText="Adjust if the deadline was too long or changed"
                />
              </Grid>
            </Grid>

            <TextField
              select
              label="Status"
              fullWidth
              sx={{ mb: 2 }}
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
            >
              {columns.map((col) => (
                <MenuItem key={col.key} value={col.key}>
                  {col.label}
                </MenuItem>
              ))}
            </TextField>

            {editForm.status === 'blocked' && (
              <TextField
                label="Blocker Reason / Blocker Note"
                fullWidth
                multiline
                rows={2}
                value={editForm.blockedReason}
                onChange={(e) => setEditForm({ ...editForm, blockedReason: e.target.value })}
                helperText="Describe what is blocking this task"
              />
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Save Changes
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Kanban Column Three-Dots Menu (Available on all statuses from To Do to newly created) */}
      <Menu anchorEl={colMenuAnchor} open={Boolean(colMenuAnchor)} onClose={handleCloseColMenu}>
        <MenuItem
          onClick={() => handleRequestDeleteStatus(activeColumn)}
          sx={{ fontWeight: 600, color: 'error.main' }}
        >
          <DeleteOutlineIcon fontSize="small" sx={{ mr: 1 }} />
          Delete
        </MenuItem>
      </Menu>

      {/* Delete Status Confirmation Dialog (Two options: Cancel or Delete) */}
      <Dialog open={Boolean(statusToDelete)} onClose={handleCancelDeleteStatus} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete Status Column?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Are you sure you want to delete{' '}
            <strong>{statusToDelete?.label || 'this status'}</strong> from Task &amp; Milestone Tracking?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={handleCancelDeleteStatus}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleConfirmDeleteStatus}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Task Confirmation Dialog (Two options: Cancel or Delete Task) */}
      <Dialog open={deleteDialogOpen} onClose={handleCancelDeleteTask} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete Task?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Do you want to permanently delete{' '}
            <strong>{taskToDelete?.title || 'this task'}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={handleCancelDeleteTask}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleConfirmDeleteTask}>
            Delete Task
          </Button>
        </DialogActions>
      </Dialog>
    </SectionCard>
  );
}

export default TasksTab;

