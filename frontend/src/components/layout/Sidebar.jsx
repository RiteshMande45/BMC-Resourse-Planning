import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import TimelineOutlinedIcon from '@mui/icons-material/TimelineOutlined';
import PeopleOutlineOutlinedIcon from '@mui/icons-material/PeopleOutlineOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import BeachAccessOutlinedIcon from '@mui/icons-material/BeachAccessOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import DonutLargeOutlinedIcon from '@mui/icons-material/DonutLargeOutlined';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import { DRAWER_WIDTH } from '../../constants/navigation';
import { ROLES, ROLE_HOME } from '../../constants/roles';
import { THEME_COLORS } from '../../theme/theme';
import { useAuth } from '../../hooks/useAuth';
import { ElliotBrand } from '../common/ElliotLogo';

const WORKSPACE_MENUS = {
  owner: {
    sectionLabel: 'OWNER',
    basePath: '/owner',
    defaultTab: 0,
    items: [
      { label: 'Overview', tabIndex: 0, icon: <DashboardOutlinedIcon fontSize="small" /> },
      { label: 'Requests Inbox', tabIndex: 1, icon: <InboxOutlinedIcon fontSize="small" /> },
      { label: 'Roles & Responsibilities', tabIndex: 2, icon: <AssignmentIndOutlinedIcon fontSize="small" /> },
      { label: 'Utilisation & Revenue', tabIndex: 3, icon: <BarChartOutlinedIcon fontSize="small" /> },
      { label: 'Users & Settings', tabIndex: 4, icon: <SettingsOutlinedIcon fontSize="small" /> },
      { label: 'Audit Log', tabIndex: 5, icon: <HistoryOutlinedIcon fontSize="small" /> },
    ],
  },
  sales: {
    sectionLabel: 'SALES',
    basePath: '/sales',
    defaultTab: 0,
    items: [
      { label: 'Projects & Revenue', tabIndex: 0, icon: <DashboardOutlinedIcon fontSize="small" /> },
      { label: 'Create Project', tabIndex: 1, icon: <AddCircleOutlineOutlinedIcon fontSize="small" /> },
      { label: 'New Project Opportunities', tabIndex: 2, icon: <TimelineOutlinedIcon fontSize="small" /> },
      { label: 'Clients', tabIndex: 3, icon: <PeopleOutlineOutlinedIcon fontSize="small" /> },
      { label: 'Invoices & Revenue', tabIndex: 4, icon: <ReceiptLongOutlinedIcon fontSize="small" /> },
    ],
  },
  manager: {
    sectionLabel: 'MANAGER / TEAM LEAD',
    basePath: '/manager',
    defaultTab: 1,
    items: [
      { label: 'My Projects', tabIndex: 0, icon: <FolderOpenOutlinedIcon fontSize="small" /> },
      { label: 'Resource Allocation', tabIndex: 1, icon: <EventNoteOutlinedIcon fontSize="small" /> },
      { label: 'Tasks & Milestones', tabIndex: 2, icon: <ChecklistOutlinedIcon fontSize="small" /> },
      { label: 'Timesheet Approvals', tabIndex: 3, icon: <AccessTimeOutlinedIcon fontSize="small" /> },
      { label: 'Staffing Requests', tabIndex: 4, icon: <GroupAddOutlinedIcon fontSize="small" /> },
      { label: 'Project Closure', tabIndex: 5, icon: <AssignmentTurnedInOutlinedIcon fontSize="small" /> },
      { label: 'Yearly Goal Plans', tabIndex: 6, icon: <VerifiedOutlinedIcon fontSize="small" /> },
    ],
  },
  employee: {
    sectionLabel: 'EMPLOYEE',
    basePath: '/employee',
    defaultTab: 0,
    items: [
      { label: 'My Tasks', tabIndex: 0, icon: <ChecklistOutlinedIcon fontSize="small" /> },
      { label: 'My Projects', tabIndex: 1, icon: <WorkOutlineOutlinedIcon fontSize="small" /> },
      { label: 'Skills & Certificates', tabIndex: 2, icon: <VerifiedOutlinedIcon fontSize="small" /> },
      { label: 'Weekly Timesheet', tabIndex: 3, icon: <AccessTimeOutlinedIcon fontSize="small" /> },
      { label: 'Leave', tabIndex: 4, icon: <BeachAccessOutlinedIcon fontSize="small" /> },
      { label: 'Yearly Goal Plan', tabIndex: 5, icon: <AssignmentTurnedInOutlinedIcon fontSize="small" /> },
    ],
  },
  hr: {
    sectionLabel: 'HR WORKSPACE',
    basePath: '/hr',
    defaultTab: 0,
    items: [
      { label: 'Resource Requests', tabIndex: 0, icon: <InboxOutlinedIcon fontSize="small" /> },
      { label: 'Skills Forms', tabIndex: 1, icon: <FactCheckOutlinedIcon fontSize="small" /> },
      { label: 'Skill Coverage', tabIndex: 2, icon: <DonutLargeOutlinedIcon fontSize="small" /> },
      { label: 'Certificates', tabIndex: 3, icon: <VerifiedOutlinedIcon fontSize="small" /> },
      { label: 'Leave', tabIndex: 4, icon: <BeachAccessOutlinedIcon fontSize="small" /> },
      { label: 'Interns', tabIndex: 5, icon: <SchoolOutlinedIcon fontSize="small" /> },
    ],
  },
};

function resolveWorkspaceKey(pathname, userRole) {
  if (pathname.startsWith('/owner')) return 'owner';
  if (pathname.startsWith('/sales')) return 'sales';
  if (pathname.startsWith('/manager')) return 'manager';
  if (pathname.startsWith('/employee')) return 'employee';
  if (pathname.startsWith('/hr')) return 'hr';
  if (userRole && WORKSPACE_MENUS[userRole]) return userRole;
  return ROLES.EMPLOYEE;
}

export function Sidebar({ mobileOpen, onMobileClose }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const workspaceKey = resolveWorkspaceKey(location.pathname, user?.role);
  const workspace = WORKSPACE_MENUS[workspaceKey] || WORKSPACE_MENUS.employee;
  const searchParams = new URLSearchParams(location.search);
  const tabRaw = searchParams.get('tab');
  const currentTabParam = tabRaw !== null ? Number(tabRaw) : workspace.defaultTab;

  const drawerContent = (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#181C22',
        color: '#F3F4F6',
      }}
    >
      {/* Brand Header: Elliot Logo with Resource Planning / Elliot Systems Pvt Ltd */}
      <Box
        onClick={() => navigate(ROLE_HOME[user?.role] || workspace.basePath)}
        sx={{ p: 2.5, cursor: 'pointer' }}
      >
        <ElliotBrand
          title="Resource Planning"
          subtitle="Elliot Systems Pvt Ltd"
          iconSize={38}
          bracketColor="#FFFFFF"
          titleSx={{ color: '#FFFFFF' }}
          subtitleSx={{ color: '#9CA3AF' }}
        />
      </Box>

      <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.08)' }} />

      {/* Current Role Workspace Tabs (No other dashboards listed) */}
      <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 2 }}>
        <Typography
          variant="caption"
          sx={{
            px: 2,
            py: 1,
            display: 'block',
            fontWeight: 700,
            fontSize: '0.6875rem',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: '#9CA3AF',
          }}
        >
          {workspace.sectionLabel}
        </Typography>

        <List disablePadding>
          {workspace.items.map((item) => {
            const isSelected = currentTabParam === item.tabIndex;
            return (
              <ListItem key={item.tabIndex} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton
                  onClick={() => {
                    navigate(`${workspace.basePath}?tab=${item.tabIndex}`);
                    onMobileClose && onMobileClose();
                  }}
                  sx={{
                    borderRadius: 2,
                    py: 1,
                    px: 1.75,
                    backgroundColor: isSelected ? '#FDECE0' : 'transparent',
                    color: isSelected ? '#C2410C' : '#D1D5DB',
                    '&:hover': {
                      backgroundColor: isSelected ? '#FDECE0' : 'rgba(255, 255, 255, 0.06)',
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: isSelected ? THEME_COLORS.primary : '#9CA3AF',
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: isSelected ? 700 : 500,
                          color: isSelected ? '#111827' : '#E5E7EB',
                          fontSize: '0.875rem',
                        }}
                      >
                        {item.label}
                      </Typography>
                    }
                  />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      </Box>
    </Box>
  );

  return (
    <Box
      component="nav"
      sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}
      aria-label="navigation drawers"
    >
      {/* Mobile temporary drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
        }}
      >
        {drawerContent}
      </Drawer>

      {/* Desktop permanent drawer */}
      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', md: 'block' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: DRAWER_WIDTH,
            borderRight: (t) => `1px solid ${t.palette.divider}`,
          },
        }}
      >
        {drawerContent}
      </Drawer>
    </Box>
  );
}

export default Sidebar;
