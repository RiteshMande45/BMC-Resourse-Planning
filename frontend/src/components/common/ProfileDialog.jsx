import React, { useState, useEffect, useRef } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Avatar from '@mui/material/Avatar';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import Chip from '@mui/material/Chip';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Alert from '@mui/material/Alert';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import LockResetOutlinedIcon from '@mui/icons-material/LockResetOutlined';
import { useAuth } from '../../hooks/useAuth';
import { useNotification } from '../../context/NotificationContext';
import { ROLE_LABELS } from '../../constants/roles';
import { THEME_COLORS } from '../../theme/theme';
import { changeManagedUserPassword } from '../../utils/userStore';

export function ProfileDialog({ open, onClose }) {
  const { user, updateProfile } = useAuth();
  const { showNotification } = useNotification();
  const fileInputRef = useRef(null);

  const [tab, setTab] = useState(0); // 0: Profile Details | 1: Change Password

  const [form, setForm] = useState({
    name: '',
    designation: '',
    department: '',
    phone: '',
    location: '',
    bio: '',
    avatarUrl: '',
  });

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  useEffect(() => {
    if (open && user) {
      setTab(user.mustChangePassword ? 1 : 0);
      setForm({
        name: user.name || '',
        designation: user.designation || ROLE_LABELS[user.role] || '',
        department: user.department || '',
        phone: user.phone || '',
        location: user.location || 'Pune, India',
        bio: user.bio || '',
        avatarUrl: user.avatarUrl || '',
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    }
  }, [open, user]);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotification('Please select a valid image file (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showNotification('Image size must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, avatarUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setForm((prev) => ({ ...prev, avatarUrl: '' }));
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showNotification('Full name is required.', 'error');
      return;
    }
    updateProfile({
      name: form.name.trim(),
      designation: form.designation.trim(),
      department: form.department.trim(),
      phone: form.phone.trim(),
      location: form.location.trim(),
      bio: form.bio.trim(),
      avatarUrl: form.avatarUrl,
    });
    showNotification('Profile updated successfully.', 'success');
    onClose();
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showNotification('New password and confirmation do not match.', 'error');
      return;
    }
    try {
      changeManagedUserPassword(user?.email, pwForm.currentPassword, pwForm.newPassword);
      updateProfile({ mustChangePassword: false });
      showNotification('Password updated successfully! Use your new password on next login.', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      onClose();
    } catch (err) {
      showNotification(err.message || 'Failed to update password.', 'error');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 1,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Typography variant="h6" fontWeight={700}>
            My Profile &amp; Security
          </Typography>
          {user?.role && (
            <Chip
              label={ROLE_LABELS[user.role] || user.role}
              size="small"
              color="primary"
              variant="outlined"
              sx={{ fontWeight: 600 }}
            />
          )}
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="close profile dialog">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box sx={{ px: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ minHeight: 40 }}>
          <Tab label="Profile Details" sx={{ textTransform: 'none', fontWeight: 600, minHeight: 40 }} />
          <Tab
            icon={<LockResetOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Change Password"
            sx={{ textTransform: 'none', fontWeight: 600, minHeight: 40 }}
          />
        </Tabs>
      </Box>

      {tab === 0 ? (
        <form onSubmit={handleSaveProfile}>
          <DialogContent dividers sx={{ pt: 2.5 }}>
            {/* Photo Upload Section */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2.5,
                mb: 3,
                flexWrap: 'wrap',
              }}
            >
              <Box sx={{ position: 'relative' }}>
                <Avatar
                  src={form.avatarUrl || undefined}
                  alt={form.name || 'User'}
                  sx={{
                    width: 76,
                    height: 76,
                    bgcolor: THEME_COLORS.primary,
                    fontSize: '1.75rem',
                    fontWeight: 700,
                  }}
                >
                  {form.name ? form.name.charAt(0).toUpperCase() : 'U'}
                </Avatar>
                <IconButton
                  size="small"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="change profile photo"
                  sx={{
                    position: 'absolute',
                    bottom: -2,
                    right: -2,
                    bgcolor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    boxShadow: 1,
                    '&:hover': { bgcolor: 'primary.main', color: '#fff' },
                  }}
                >
                  <PhotoCameraOutlinedIcon sx={{ fontSize: 16 }} />
                </IconButton>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handlePhotoChange}
                />
              </Box>

              <Box sx={{ flex: 1, minWidth: 200 }}>
                <Typography variant="subtitle1" fontWeight={700}>
                  {form.name || user?.name || 'User'}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {user?.email || 'No email on file'}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<PhotoCameraOutlinedIcon fontSize="small" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {form.avatarUrl ? 'Change Photo' : 'Add Photo'}
                  </Button>
                  {form.avatarUrl && (
                    <Button
                      size="small"
                      variant="text"
                      color="error"
                      startIcon={<DeleteOutlineOutlinedIcon fontSize="small" />}
                      onClick={handleRemovePhoto}
                    >
                      Remove
                    </Button>
                  )}
                </Box>
              </Box>
            </Box>

            {/* Editable User Info */}
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Full Name"
                  required
                  fullWidth
                  size="small"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Email Address"
                  fullWidth
                  size="small"
                  value={user?.email || ''}
                  disabled
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Designation / Job Title"
                  fullWidth
                  size="small"
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="e.g. Sales Lead, Senior Developer"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Department"
                  fullWidth
                  size="small"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="e.g. Enterprise Sales, Engineering"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Phone Number"
                  fullWidth
                  size="small"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="e.g. +91 98765 43210"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Office / Location"
                  fullWidth
                  size="small"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Pune, India"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Bio / About"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Short summary of your responsibilities or expertise..."
                />
              </Grid>
            </Grid>
          </DialogContent>

          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Save Profile
            </Button>
          </DialogActions>
        </form>
      ) : (
        <form onSubmit={handleChangePassword}>
          <DialogContent dividers sx={{ pt: 2.5 }}>
            {user?.mustChangePassword && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                You signed in with an HR-issued temporary password. Please set your personal password now.
              </Alert>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Update the password for <strong>{user?.email}</strong>.
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Current / Temporary Password"
                type="password"
                required
                fullWidth
                size="small"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              />
              <TextField
                label="New Password (minimum 6 characters)"
                type="password"
                required
                fullWidth
                size="small"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              />
              <TextField
                label="Confirm New Password"
                type="password"
                required
                fullWidth
                size="small"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              />
            </Box>
          </DialogContent>

          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Update Password
            </Button>
          </DialogActions>
        </form>
      )}
    </Dialog>
  );
}

export default ProfileDialog;
