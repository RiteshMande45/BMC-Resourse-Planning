import React from 'react';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import PageHeader from '../../components/layout/PageHeader';
import { KpiCard, KpiGrid } from '../../components/common/KpiCard';
import { TabPanelSet, TabPanel } from '../../components/common/TabPanelSet';
import { useAsync } from '../../hooks/useAsync';
import { useSyncedTab } from '../../hooks/useSyncedTab';
import { useNotification } from '../../context/NotificationContext';
import { getPortfolio, getUtilisation, getRevenue, getAuditLog, getUsers, getSettings } from '../../api/services/reportService';
import { getProjects } from '../../api/services/projectService';
import { getAllocations } from '../../api/services/allocationService';
import { getResourceRequests } from '../../api/services/resourceRequestService';
import { getLeaves } from '../../api/services/hrService';
import { LEAVE_STATUS } from '../../constants/statuses';

import OverviewTab from './tabs/OverviewTab';
import RequestsInboxTab from './tabs/RequestsInboxTab';
import RolesResponsibilitiesTab from './tabs/RolesResponsibilitiesTab';
import UtilisationRevenueTab from './tabs/UtilisationRevenueTab';
import UsersSettingsTab from './tabs/UsersSettingsTab';
import AuditLogTab from './tabs/AuditLogTab';

export function OwnerDashboard() {
  const [activeTab, handleTabChange, setActiveTab] = useSyncedTab(0, 5);
  const { showNotification } = useNotification();

  // Fetch data through services
  const { data: portfolioData, reload: reloadPortfolio } = useAsync(getPortfolio);
  const { data: projects = [], loading: projectsLoading, error: projectsError } = useAsync(getProjects);
  const { data: allocations = [] } = useAsync(getAllocations);
  const { data: monthlyUtilisation = [] } = useAsync(getUtilisation);
  const { data: revenueData = [] } = useAsync(getRevenue);
  const { data: requests = [], reload: reloadRequests } = useAsync(getResourceRequests);
  const { data: leaveData = {}, reload: reloadLeaves } = useAsync(getLeaves);
  const { data: users = [], reload: reloadUsers } = useAsync(getUsers);
  const { data: settings = {} } = useAsync(getSettings);
  const { data: auditLog = [], reload: reloadAuditLog } = useAsync(getAuditLog);

  const needsAttention = portfolioData?.needsAttention || [];
  const pendingOwnerRequests = (requests || []).filter(
    (r) => r.status === 'sent_to_owner'
  ).length;
  const pendingOwnerLeaves = (leaveData?.leaves || []).filter(
    (l) => l.status === LEAVE_STATUS.PENDING_OWNER
  ).length;

  const activeProjectsCount = (projects || []).filter((p) => p.status === 'active').length;
  const upcomingProjectsCount = (projects || []).filter((p) => p.status === 'upcoming').length;

  const ownerKpis = [
    {
      label: 'ACTIVE PROJECTS',
      value: activeProjectsCount || 4,
      caption: `+${upcomingProjectsCount || 1} upcoming`,
      trend: '↗ +4.2% vs last month',
      showMenu: true,
    },
    {
      label: 'TOTAL WORKFORCE',
      value: 40,
      caption: '3 on bench',
      showMenu: true,
    },
    {
      label: 'BILLABLE UTILISATION',
      value: '76%',
      caption: 'Last 4 weeks',
      trend: '↗ +2.4% vs last week',
      showMenu: true,
    },
    {
      label: 'MONTHLY REVENUE',
      value: '₹1.24 Cr',
      caption: 'Sample',
      trend: '↗ +5.4% YoY',
      showMenu: true,
    },
  ];

  const handleExportReport = () => {
    const csvLines = [
      'Metric,Value,Detail',
      ...ownerKpis.map((k) => `"${k.label}","${k.value}","${k.caption}"`),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'owner-portfolio-overview.csv';
    link.click();
    URL.revokeObjectURL(url);
    showNotification('Exported Owner Portfolio report CSV', 'success');
  };

  const tabs = [
    { label: 'Overview' },
    { label: 'Requests Inbox' },
    { label: 'Roles & Responsibilities' },
    { label: 'Utilisation & Revenue' },
    { label: 'Users & Settings' },
    { label: 'Audit Log' },
  ];

  return (
    <Box>
      <PageHeader
        eyebrow="OWNER"
        title="Portfolio Overview"
        subtitle="Portfolio health, utilisation, bench and revenue on one screen. Sample data shown."
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Button
              variant="outlined"
              onClick={handleExportReport}
              sx={{ fontWeight: 600, py: 0.75, px: 2 }}
            >
              Export Report
            </Button>
            <Button
              variant="contained"
              color="primary"
              onClick={() => setActiveTab(1)}
              sx={{ fontWeight: 600, py: 0.75, px: 2 }}
            >
              Approve Requests ({pendingOwnerRequests + pendingOwnerLeaves})
            </Button>
          </Box>
        }
      />

      {/* Top KPI Cards: Single row of 4 matching executive overview */}
      <KpiGrid>
        {ownerKpis.map((kpi, index) => (
          <KpiCard
            key={index}
            label={kpi.label}
            value={kpi.value}
            caption={kpi.caption}
            trend={kpi.trend}
            showMenu={kpi.showMenu}
          />
        ))}
      </KpiGrid>

      {/* Navigation Tabs matching Left Sidebar */}
      <TabPanelSet tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      {/* Tab Panels */}
      <TabPanel value={activeTab} index={0}>
        <OverviewTab
          projects={projects}
          projectsLoading={projectsLoading}
          projectsError={projectsError}
          needsAttention={needsAttention}
          monthlyUtilisation={monthlyUtilisation}
          allocations={allocations}
          onNavigateTab={(targetTab) => setActiveTab(targetTab)}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={1}>
        <RequestsInboxTab
          requests={requests}
          leaves={leaveData?.leaves || []}
          onRefresh={() => {
            reloadRequests();
            reloadLeaves();
            reloadPortfolio();
            reloadAuditLog();
          }}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={2}>
        <RolesResponsibilitiesTab allocations={allocations} projects={projects} />
      </TabPanel>

      <TabPanel value={activeTab} index={3}>
        <UtilisationRevenueTab
          monthlyUtilisation={monthlyUtilisation}
          revenueData={revenueData}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={4}>
        <UsersSettingsTab users={users} settings={settings} onRefresh={reloadUsers} />
      </TabPanel>

      <TabPanel value={activeTab} index={5}>
        <AuditLogTab auditLog={auditLog} onAuditUpdated={reloadAuditLog} />
      </TabPanel>
    </Box>
  );
}

export default OwnerDashboard;

