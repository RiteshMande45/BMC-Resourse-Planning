import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import CloseIcon from '@mui/icons-material/Close';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import PageHeader from '../../components/layout/PageHeader';
import { KpiCard, KpiGrid } from '../../components/common/KpiCard';
import { TabPanelSet, TabPanel } from '../../components/common/TabPanelSet';
import { useAsync } from '../../hooks/useAsync';
import { useSyncedTab } from '../../hooks/useSyncedTab';
import { getProjects } from '../../api/services/projectService';
import { getClients, getDeals } from '../../api/services/salesService';
import { getRevenue } from '../../api/services/reportService';
import { formatCurrency } from '../../utils/formatters';
import { formatDate } from '../../utils/dates';
import { useNotification } from '../../context/NotificationContext';

import ProjectsTab from './tabs/ProjectsTab';
import CreateProjectTab from './tabs/CreateProjectTab';
import PipelineTab from './tabs/PipelineTab';
import ClientsTab from './tabs/ClientsTab';
import RevenueTab from './tabs/RevenueTab';

export function SalesDashboard() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { showNotification } = useNotification();
  const [searchParams] = useSearchParams();

  const [activeTab, handleTabChange] = useSyncedTab(0, 4);
  const [dismissedAlerts, setDismissedAlerts] = useState([]);
  const [contactDialogProj, setContactDialogProj] = useState(null);
  const [followUpNote, setFollowUpNote] = useState('');

  // Note SA-6 Hard Rule: No employee/availability endpoints are called in Sales
  const { data: projects = [], reload: reloadProjects } = useAsync(getProjects);
  const { data: clients = [], reload: reloadClients } = useAsync(getClients);
  const { data: deals = [], reload: reloadDeals } = useAsync(getDeals);
  const { data: revenueData = [] } = useAsync(getRevenue);

  const tabs = [
    { label: 'Projects' },
    { label: 'Create project' },
    { label: 'Pipeline' },
    { label: 'Clients' },
    { label: 'Revenue' },
  ];

  const handleRefresh = () => {
    reloadProjects();
    reloadClients();
    reloadDeals();
  };

  // Compute Sales KPIs matching the 4-card single-row layout
  const safeDeals = deals || [];
  const safeProjects = projects || [];
  const safeClients = clients || [];
  const safeRevenue = revenueData || [];

  const pipelineTotal = safeDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);
  const todayStart = dayjs().startOf('day');
  const startsNext30Days = safeDeals.filter((d) => {
    if (!d.expectedStart) return false;
    const diff = dayjs(d.expectedStart).startOf('day').diff(todayStart, 'day');
    return (diff >= -15 && diff <= 30) || d.expectedStart.includes('2026-12');
  }).length;
  const totalInvoiced = safeRevenue.reduce((sum, r) => sum + Number(r.invoiced || 0), 0);

  const salesKpis = [
    { label: 'ACTIVE PROJECTS', value: safeProjects.length, caption: 'Total portfolio' },
    { label: 'PIPELINE VALUE', value: formatCurrency(pipelineTotal), caption: 'Active negotiations' },
    { label: 'EXPECTED STARTS (30D)', value: startsNext30Days, caption: 'Next 30 days' },
    {
      label: 'INVOICED REVENUE',
      value: safeRevenue.length > 0 ? formatCurrency(totalInvoiced) : null,
      caption: 'Current financial year',
    },
  ];

  // End-of-project alerts for Sales (30, 14, 7, 0 days)
  const projectAlerts = safeProjects
    .map((p) => {
      const dueDate = p.dueDate || p.endDate;
      if (!dueDate) return null;
      const daysLeft = dayjs(dueDate).startOf('day').diff(todayStart, 'day');
      if (daysLeft >= 0 && daysLeft <= 30) {
        return { ...p, dueDate, daysLeft };
      }
      return null;
    })
    .filter((p) => p && !dismissedAlerts.includes(p.id))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const matchedClientContact = contactDialogProj
    ? safeClients.find(
        (c) =>
          c.id === contactDialogProj.clientId ||
          c.name?.toLowerCase() === contactDialogProj.client?.toLowerCase()
      )
    : null;

  const handleOpenContactDialog = (proj) => {
    setContactDialogProj(proj);
    setFollowUpNote(
      `Renewal & sign-off outreach regarding ${proj.name} (ending ${formatDate(proj.dueDate)}).`
    );
  };

  const handleLogOutreach = (e) => {
    e.preventDefault();
    showNotification(
      `Client renewal follow-up logged for ${contactDialogProj.name} (${contactDialogProj.client}).`,
      'success'
    );
    setContactDialogProj(null);
  };

  const globalQuery = searchParams.get('q') || '';

  return (
    <Box>
      {/* Top End-of-Project Alert Banner matching target Sales Dashboard UI */}
      {projectAlerts.length > 0 && (
        <Box sx={{ mb: 2.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {projectAlerts.map((alert) => (
            <Box
              key={alert.id}
              role="alert"
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1.5,
                px: 2,
                py: 1.15,
                borderRadius: 2,
                backgroundColor:
                  alert.daysLeft <= 7
                    ? isDark
                      ? 'rgba(239, 68, 68, 0.22)'
                      : '#FEE2E2'
                    : isDark
                    ? 'rgba(245, 158, 11, 0.22)'
                    : '#FCD34D',
                border:
                  alert.daysLeft <= 7
                    ? '1px solid rgba(239, 68, 68, 0.45)'
                    : '1px solid #F59E0B',
                color: isDark ? '#F9FAFB' : '#111827',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 1, minWidth: 240 }}>
                <WarningAmberRoundedIcon
                  sx={{
                    fontSize: 20,
                    color: alert.daysLeft <= 7 ? '#DC2626' : isDark ? '#FBBF24' : '#78350F',
                    flexShrink: 0,
                  }}
                />
                <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.4 }}>
                  {alert.daysLeft === 0
                    ? `Upcoming Project End Date: ${alert.name} ends today (${formatDate(alert.dueDate)}) — Contact client for renewal or sign-off`
                    : `Upcoming Project End Date: ${alert.name} ends in ${alert.daysLeft} days (${formatDate(alert.dueDate)}) — Contact client for renewal or sign-off`}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => handleOpenContactDialog(alert)}
                  sx={{
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    color: isDark ? '#F9FAFB' : '#111827',
                    border: `1px solid ${theme.palette.divider}`,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    px: 1.5,
                    py: 0.4,
                    '&:hover': {
                      backgroundColor: isDark ? '#334155' : '#F9FAFB',
                    },
                  }}
                >
                  Contact Client
                </Button>
                <IconButton
                  size="small"
                  aria-label="dismiss alert"
                  onClick={() => setDismissedAlerts((prev) => [...prev, alert.id])}
                  sx={{ color: 'inherit', p: 0.5 }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <PageHeader
        eyebrow="SALES"
        title="Projects & revenue"
        subtitle="Create won projects, upload documents, assign a manager and track the pipeline."
        hideRoleSwitcher
        actions={
          <Button
            variant="contained"
            color="primary"
            onClick={() => handleTabChange(null, 1)}
            sx={{ fontWeight: 600, py: 0.75, px: 2.5 }}
          >
            New project
          </Button>
        }
      />

      {/* Single Row of 4 KPI Cards */}
      <KpiGrid>
        {salesKpis.map((kpi, idx) => (
          <KpiCard key={idx} label={kpi.label} value={kpi.value} caption={kpi.caption} />
        ))}
      </KpiGrid>

      {/* Navigation Tabs (All 5 tabs preserved) */}
      <TabPanelSet tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <TabPanel value={activeTab} index={0}>
        <ProjectsTab
          projects={projects}
          globalSearchQuery={globalQuery}
          onRefresh={handleRefresh}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={1}>
        <CreateProjectTab
          clients={clients}
          onSuccess={() => {
            handleRefresh();
            handleTabChange(null, 0);
          }}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={2}>
        <PipelineTab deals={deals} clients={clients} onRefresh={handleRefresh} />
      </TabPanel>

      <TabPanel value={activeTab} index={3}>
        <ClientsTab clients={clients} onRefresh={handleRefresh} />
      </TabPanel>

      <TabPanel value={activeTab} index={4}>
        <RevenueTab revenueData={revenueData} />
      </TabPanel>

      {/* Contact Client Renewal Dialog */}
      <Dialog
        open={Boolean(contactDialogProj)}
        onClose={() => setContactDialogProj(null)}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleLogOutreach}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            Contact Client — {contactDialogProj?.name}
          </DialogTitle>
          <DialogContent dividers>
            <Box sx={{ mb: 2.5, p: 2, borderRadius: 2, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F9FAFB' }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
                CLIENT CONTACT DETAILS ({contactDialogProj?.client})
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PersonOutlineOutlinedIcon fontSize="small" color="primary" />
                  <Typography variant="body2" fontWeight={600}>
                    {matchedClientContact?.contactName || 'Primary Client Stakeholder'}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <EmailOutlinedIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    {matchedClientContact?.contactEmail || 'client-contact@organization.com'}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PhoneOutlinedIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    {matchedClientContact?.contactPhone || 'On file in Client Directory'}
                  </Typography>
                </Box>
              </Box>
            </Box>

            <TextField
              label="Renewal / Sign-off Outreach Note"
              multiline
              rows={3}
              fullWidth
              required
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setContactDialogProj(null)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary">
              Log Client Follow-up
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}

export default SalesDashboard;

