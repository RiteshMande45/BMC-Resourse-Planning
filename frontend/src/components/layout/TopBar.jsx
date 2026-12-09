import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Badge from '@mui/material/Badge';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Avatar from '@mui/material/Avatar';
import Tooltip from '@mui/material/Tooltip';
import Popover from '@mui/material/Popover';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import InputBase from '@mui/material/InputBase';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import { useTheme } from '@mui/material/styles';
import { useColorMode } from '../../theme/ColorModeContext';
import { useAuth } from '../../hooks/useAuth';
import { useNotification } from '../../context/NotificationContext';
import { ROLE_LABELS, ROLES } from '../../constants/roles';
import { THEME_COLORS } from '../../theme/theme';
import { ElliotIcon } from '../common/ElliotLogo';
import { ProfileDialog } from '../common/ProfileDialog';
import { TaskStatusSettingsDialog } from '../common/TaskStatusSettingsDialog';
import { RecruitUserDialog } from '../common/RecruitUserDialog';

export function TopBar({ onMobileToggle }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { toggleColorMode } = useColorMode();
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markAllRead } = useNotification();
  const location = useLocation();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [userMenuAnchor, setUserMenuAnchor] = useState(null);
  const [notifAnchor, setNotifAnchor] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recruitOpen, setRecruitOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking'); // 'connected' | 'offline' | 'checking'
  const [globalSearch, setGlobalSearch] = useState(() => {
    return new URLSearchParams(location.search).get('q') || '';
  });

  // Keyboard shortcut Ctrl+K / Cmd+K focuses global search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep search value synced with URL query param
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q') || '';
    setGlobalSearch(q);
  }, [location.search]);

  const handleGlobalSearchChange = (e) => {
    const val = e.target.value;
    setGlobalSearch(val);
    const params = new URLSearchParams(location.search);
    if (val.trim()) {
      params.set('q', val);
    } else {
      params.delete('q');
    }
    const qs = params.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });
  };

  // Probe backend health status on mount
  useEffect(() => {
    let active = true;
    const checkBackend = async () => {
      try {
        const res = await fetch('http://localhost:8000/health');
        if (res.ok) {
          const data = await res.json();
          if (active && data.status === 'healthy') {
            setBackendStatus('connected');
            return;
          }
        }
      } catch {
        // backend not reachable
      }
      if (active) {
        setBackendStatus('offline');
      }
    };
    checkBackend();
    const interval = setInterval(checkBackend, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleUserMenuOpen = (event) => setUserMenuAnchor(event.currentTarget);
  const handleUserMenuClose = () => setUserMenuAnchor(null);

  const handleNotifOpen = (event) => setNotifAnchor(event.currentTarget);
  const handleNotifClose = () => setNotifAnchor(null);

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        width: '100%',
        backgroundColor: theme.palette.background.paper,
        color: theme.palette.text.primary,
        borderBottom: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Toolbar sx={{ justifyContent: 'space-between', px: { xs: 2, md: 4 }, minHeight: 64, gap: 2 }}>
        {/* Left: Mobile hamburger, Elliot Logo & Global Search */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, maxWidth: 480 }}>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={onMobileToggle}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          <Box sx={{ display: { xs: 'block', md: 'none' } }}>
            <ElliotIcon size={28} />
          </Box>

          {/* Global Search Input (matches target design) */}
          <Box
            sx={{
              display: { xs: 'none', sm: 'flex' },
              alignItems: 'center',
              flex: 1,
              maxWidth: 340,
              px: 1.5,
              py: 0.5,
              borderRadius: 2,
              border: `1px solid ${theme.palette.divider}`,
              backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB',
              '&:focus-within': {
                borderColor: THEME_COLORS.primary,
                backgroundColor: theme.palette.background.paper,
              },
            }}
          >
            <SearchIcon sx={{ fontSize: 18, color: 'text.secondary', mr: 1 }} />
            <InputBase
              inputRef={searchInputRef}
              value={globalSearch}
              onChange={handleGlobalSearchChange}
              placeholder="Search projects, clients..."
              inputProps={{ 'aria-label': 'search projects and clients' }}
              sx={{ flex: 1, fontSize: '0.84rem', color: 'text.primary' }}
            />
            <Chip
              label="Ctrl+K"
              size="small"
              sx={{
                height: 20,
                fontSize: '0.6875rem',
                fontWeight: 600,
                borderRadius: 1,
                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#E5E7EB',
                color: 'text.secondary',
              }}
            />
          </Box>
        </Box>

        {/* Right tools: API Status dot, Theme toggle, Notifications, Profile */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          {/* Compact API status indicator */}
          <Tooltip
            title={
              backendStatus === 'connected'
                ? 'Backend API (port 8000) is running and healthy'
                : 'Backend API is currently offline. Operating on mock layer'
            }
          >
            <Box
              sx={{
                display: { xs: 'none', lg: 'flex' },
                alignItems: 'center',
                gap: 0.75,
                px: 1.25,
                py: 0.4,
                borderRadius: 5,
                backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F3F4F6',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: 'text.secondary',
              }}
            >
              <Box
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: backendStatus === 'connected' ? '#22C55E' : '#F59E0B',
                }}
              />
              {backendStatus === 'connected' ? 'Connected' : 'Mock Mode'}
            </Box>
          </Tooltip>

          {/* Theme Mode Toggle */}
          <Tooltip title={`Switch to ${isDark ? 'light' : 'dark'} mode`}>
            <IconButton onClick={toggleColorMode} color="inherit" size="small">
              {isDark ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>

          {/* Notifications Bell */}
          <Tooltip title="Notifications">
            <IconButton onClick={handleNotifOpen} color="inherit" size="small">
              <Badge badgeContent={unreadCount} color="error">
                <NotificationsNoneOutlinedIcon fontSize="small" />
              </Badge>
            </IconButton>
          </Tooltip>

          {/* Notifications Popover */}
          <Popover
            open={Boolean(notifAnchor)}
            anchorEl={notifAnchor}
            onClose={handleNotifClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            PaperProps={{ sx: { width: 340, p: 1, borderRadius: 3 } }}
          >
            <Box sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="subtitle2" fontWeight={700}>
                Notifications
              </Typography>
              {unreadCount > 0 && (
                <Button size="small" onClick={markAllRead} sx={{ fontSize: '0.75rem', p: 0 }}>
                  Mark all read
                </Button>
              )}
            </Box>
            <Divider />
            <List dense sx={{ maxHeight: 280, overflowY: 'auto' }}>
              {notifications.map((n) => (
                <ListItem key={n.id} sx={{ px: 1.5, py: 1 }}>
                  <ListItemText
                    primary={<Typography variant="body2" fontWeight={n.isRead ? 400 : 600}>{n.title}</Typography>}
                    secondary={
                      <>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {n.message}
                        </Typography>
                        <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.6875rem' }}>
                          {n.time}
                        </Typography>
                      </>
                    }
                  />
                </ListItem>
              ))}
            </List>
          </Popover>

          <Divider orientation="vertical" flexItem sx={{ my: 1.5, mx: 0.5 }} />

          {/* User Avatar + Name */}
          <Box
            onClick={handleUserMenuOpen}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              cursor: 'pointer',
              p: 0.5,
              borderRadius: 2,
              '&:hover': { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)' },
            }}
          >
            <Avatar
              src={user?.avatarUrl || undefined}
              alt={user?.name || 'User'}
              sx={{
                width: 34,
                height: 34,
                bgcolor: THEME_COLORS.primary,
                fontSize: '0.875rem',
                fontWeight: 600,
              }}
            >
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </Avatar>
            <Box sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left' }}>
              <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.2 }}>
                {user?.name || 'User'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.designation || ROLE_LABELS[user?.role] || user?.role || ''}
              </Typography>
            </Box>
          </Box>

          <Menu
            anchorEl={userMenuAnchor}
            open={Boolean(userMenuAnchor)}
            onClose={handleUserMenuClose}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            PaperProps={{ sx: { minWidth: 200, borderRadius: 2, mt: 1 } }}
          >
            <Box sx={{ px: 2, py: 1 }}>
              <Typography variant="body2" fontWeight={600}>{user?.name}</Typography>
              <Typography variant="caption" color="text.secondary">{user?.email}</Typography>
            </Box>
            <Divider />
            <MenuItem
              onClick={() => {
                handleUserMenuClose();
                setProfileOpen(true);
              }}
              sx={{ gap: 1.5, py: 1 }}
            >
              <PersonOutlineOutlinedIcon fontSize="small" color="action" />
              Edit Profile
            </MenuItem>
            {(user?.role === ROLES.MANAGER || location.pathname.startsWith('/manager')) && (
              <MenuItem
                onClick={() => {
                  handleUserMenuClose();
                  setSettingsOpen(true);
                }}
                sx={{ gap: 1.5, py: 1 }}
              >
                <SettingsOutlinedIcon fontSize="small" color="action" />
                Settings
              </MenuItem>
            )}
            {(user?.role === ROLES.HR || location.pathname.startsWith('/hr')) && (
              <MenuItem
                onClick={() => {
                  handleUserMenuClose();
                  setRecruitOpen(true);
                }}
                sx={{ gap: 1.5, py: 1 }}
              >
                <PersonAddAltOutlinedIcon fontSize="small" color="primary" />
                Recruit &amp; Onboard User
              </MenuItem>
            )}
            <Divider />
            <MenuItem onClick={logout} sx={{ gap: 1.5, color: 'error.main', py: 1 }}>
              <LogoutOutlinedIcon fontSize="small" />
              Sign out
            </MenuItem>
          </Menu>
        </Box>
      </Toolbar>

      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
      <TaskStatusSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <RecruitUserDialog open={recruitOpen} onClose={() => setRecruitOpen(false)} />
    </AppBar>
  );
}

export default TopBar;

