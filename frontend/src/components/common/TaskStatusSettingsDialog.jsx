import React, { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Divider from '@mui/material/Divider';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useTaskStatuses } from '../../context/TaskStatusContext';
import { useNotification } from '../../context/NotificationContext';

const COLOR_OPTIONS = [
  { label: 'Indigo (Processing)', value: '#6366F1' },
  { label: 'Orange (Active)', value: '#FB6600' },
  { label: 'Emerald (Completed)', value: '#10B981' },
  { label: 'Amber (Review)', value: '#F59E0B' },
  { label: 'Red (Blocked)', value: '#EF4444' },
  { label: 'Slate (Pending)', value: '#64748B' },
];

const QUICK_PRESETS = ['Processing', 'Completed', 'In Review', 'QA Testing'];

export function TaskStatusSettingsDialog({ open, onClose }) {
  const { statuses, addStatus, removeStatus, resetStatuses } = useTaskStatuses();
  const { showNotification } = useNotification();

  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState('#6366F1');
  const [statusToDelete, setStatusToDelete] = useState(null);

  const handleAdd = (e) => {
    e.preventDefault();
    const clean = newLabel.trim();
    if (!clean) return;
    if (statuses.some((s) => s.label.toLowerCase() === clean.toLowerCase())) {
      showNotification(`Status "${clean}" already exists.`, 'warning');
      return;
    }
    addStatus(clean, newColor);
    showNotification(`Added "${clean}" status to Task & Milestone Tracking.`, 'success');
    setNewLabel('');
  };

  const handlePresetClick = (presetLabel) => {
    if (statuses.some((s) => s.label.toLowerCase() === presetLabel.toLowerCase())) {
      showNotification(`Status "${presetLabel}" is already active.`, 'info');
      return;
    }
    const color =
      presetLabel === 'Completed'
        ? '#10B981'
        : presetLabel === 'Processing'
        ? '#6366F1'
        : '#F59E0B';
    addStatus(presetLabel, color);
    showNotification(`Added "${presetLabel}" column to Task & Milestone Tracking.`, 'success');
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <SettingsOutlinedIcon color="primary" />
          <Typography variant="h6" fontWeight={700}>
            Task & Milestone Tracking Settings
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="close settings">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Configure custom status columns (such as <strong>To Do</strong>, <strong>In Progress</strong>,{' '}
          <strong>Blocked</strong>, <strong>Processing</strong>, or <strong>Completed</strong>) shown in Task &amp; Milestone Tracking.
        </Typography>

        {/* Active Statuses List */}
        <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
          ACTIVE TASK STATUSES ({statuses.length})
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2.5 }}>
          {statuses.map((st) => (
            <Box
              key={st.key}
              sx={{
                px: 1.5,
                py: 1,
                borderRadius: 1.5,
                border: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    backgroundColor: st.color,
                  }}
                />
                <Typography variant="body2" fontWeight={600}>
                  {st.label}
                </Typography>
                <Chip
                  label={st.isDefault ? 'Default' : 'Custom'}
                  size="small"
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.6875rem' }}
                />
              </Box>
              <IconButton
                size="small"
                color="error"
                onClick={() => setStatusToDelete(st)}
                aria-label={`Delete ${st.label}`}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
        </Box>

        <Divider sx={{ my: 2 }} />

        {/* Quick Presets */}
        <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
          QUICK ADD PRESETS
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2.5 }}>
          {QUICK_PRESETS.map((preset) => (
            <Chip
              key={preset}
              label={`+ ${preset}`}
              clickable
              size="small"
              color="primary"
              variant="outlined"
              onClick={() => handlePresetClick(preset)}
            />
          ))}
        </Box>

        {/* Create New Custom Status Form */}
        <Box component="form" onSubmit={handleAdd} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            size="small"
            label="New Status Name"
            placeholder="e.g. Processing, Completed, UAT"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            sx={{ flex: 1, minWidth: 180 }}
          />
          <TextField
            select
            size="small"
            label="Badge Color"
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            sx={{ minWidth: 170 }}
          >
            {COLOR_OPTIONS.map((c) => (
              <MenuItem key={c.value} value={c.value}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.value }} />
                  {c.label}
                </Box>
              </MenuItem>
            ))}
          </TextField>
          <Button type="submit" variant="contained" color="primary" startIcon={<AddIcon />}>
            Add Status
          </Button>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.75, justifyContent: 'space-between' }}>
        <Button size="small" color="inherit" onClick={resetStatuses}>
          Reset to Defaults
        </Button>
        <Button onClick={onClose} variant="contained" color="primary">
          Done
        </Button>
      </DialogActions>

      {/* Confirm Status Delete Dialog */}
      <Dialog open={Boolean(statusToDelete)} onClose={() => setStatusToDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete Status?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Are you sure you want to delete <strong>{statusToDelete?.label}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setStatusToDelete(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              if (!statusToDelete) return;
              removeStatus(statusToDelete.key);
              showNotification(`Removed status "${statusToDelete.label}"`, 'info');
              setStatusToDelete(null);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

export default TaskStatusSettingsDialog;
