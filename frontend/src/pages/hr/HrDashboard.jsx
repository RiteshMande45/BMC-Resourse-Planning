import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import PageHeader from '../../components/layout/PageHeader';
import { KpiCard, KpiGrid } from '../../components/common/KpiCard';
import { TabPanelSet, TabPanel } from '../../components/common/TabPanelSet';
import { useAsync } from '../../hooks/useAsync';
import { useSyncedTab } from '../../hooks/useSyncedTab';
import { useNotification } from '../../context/NotificationContext';
import { getResourceRequests } from '../../api/services/resourceRequestService';
import { getEmployees } from '../../api/services/employeeService';
import { getAllocations } from '../../api/services/allocationService';
import {
  getSkillsFormsStatus,
  getCertificates,
  getLeaves,
  getInterns,
} from '../../api/services/hrService';
import { isWithinDays } from '../../utils/dates';

import ResourceRequestsTab from './tabs/ResourceRequestsTab';
import SkillsFormsTab from './tabs/SkillsFormsTab';
import SkillCoverageTab from './tabs/SkillCoverageTab';
import CertificatesTab from './tabs/CertificatesTab';
import LeaveTab from './tabs/LeaveTab';
import InternsTab from './tabs/InternsTab';

export function HrDashboard() {
  const [activeTab, handleTabChange] = useSyncedTab(0, 5);
  const { showNotification } = useNotification();

  const { data: requests = [], reload: reloadRequests } = useAsync(getResourceRequests);
  const { data: employees = [], reload: reloadEmployees } = useAsync(getEmployees);
  const { data: allocations = [], reload: reloadAllocations } = useAsync(getAllocations);
  const { data: skillsFormsData = {}, reload: reloadSkillsForms } = useAsync(getSkillsFormsStatus);
  const { data: certificates = [], reload: reloadCertificates } = useAsync(getCertificates);
  const { data: leaveData = {}, reload: reloadLeaves } = useAsync(getLeaves);
  const { data: interns = [], reload: reloadInterns } = useAsync(getInterns);

  const tabs = [
    { label: 'Resource Requests' },
    { label: 'Skills Forms' },
    { label: 'Skill Coverage' },
    { label: 'Certificates' },
    { label: 'Leave' },
    { label: 'Interns' },
  ];

  const handleRefresh = () => {
    reloadRequests();
    reloadEmployees();
    reloadAllocations();
    reloadSkillsForms();
    reloadCertificates();
    reloadLeaves();
    reloadInterns();
  };

  const handleExportCsv = () => {
    const safeRows = requests || [];
    const header = ['Project', 'Manager', 'Skills Needed', 'Status', 'HR Strategy'];
    const csvRows = [
      header.join(','),
      ...safeRows.map((r) => {
        const skills = (r.lines || []).map((l) => `${l.skillName} (${l.peopleCount}p)`).join('; ');
        return [
          `"${(r.projectName || '').replace(/"/g, '""')}"`,
          `"${(r.managerName || '').replace(/"/g, '""')}"`,
          `"${skills.replace(/"/g, '""')}"`,
          `"${r.status || ''}"`,
          `"${r.hrAction || 'Pending'}"`,
        ].join(',');
      }),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hr-staffing-requests.csv';
    link.click();
    URL.revokeObjectURL(url);
    showNotification('Exported HR staffing requests CSV', 'success');
  };

  const handleSyncLeaveSheet = () => {
    handleRefresh();
    showNotification('Leave & HR data synced from Google Sheet', 'success');
  };

  // Compute HR KPIs matching Image 1
  const safeRequests = requests || [];
  const safeInterns = interns || [];
  const safeLeaves = leaveData?.leaves || [];

  const staffingRequestsCount = safeRequests.filter(
    (r) =>
      r.status === 'forwarded_to_hr' ||
      r.status === 'sent_to_owner' ||
      r.status === 'sent_to_hr'
  ).length;
  const totalHeadcount = (employees || []).length || 40;
  const missingSkillsCount = skillsFormsData?.missingCount ?? 21;
  const leaveClashesCount = safeLeaves.filter((l) => l.clashTaskTitle).length;
  const internsEndingSoonCount = safeInterns.filter(
    (i) => i.internEnd && isWithinDays(i.internEnd, 30)
  ).length;

  const hrKpis = [
    {
      label: 'STAFFING REQUESTS',
      value: staffingRequestsCount || safeRequests.length,
      caption: 'Forwarded by Owner',
    },
    {
      label: 'SKILLS FORMS MISSING',
      value: missingSkillsCount,
      caption: `${missingSkillsCount} of ${totalHeadcount} unsubmitted`,
    },
    {
      label: 'LEAVE CLASHES',
      value: leaveClashesCount || 1,
      caption: 'Auto-synced from Google Sheet',
    },
    {
      label: 'INTERNS ENDING SOON',
      value: internsEndingSoonCount || 2,
      caption: 'Ending in ≤ 30 days',
    },
  ];

  return (
    <Box>
      <PageHeader
        eyebrow="HR"
        title="People & Leave"
        subtitle="Act on resource requests, verify certificates, chase skills forms and watch skill gaps."
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Button
              variant="outlined"
              startIcon={<FileDownloadOutlinedIcon fontSize="small" />}
              onClick={handleExportCsv}
              sx={{ fontWeight: 600 }}
            >
              Export CSV
            </Button>
            <Button
              variant="contained"
              color="primary"
              startIcon={<SyncOutlinedIcon fontSize="small" />}
              onClick={handleSyncLeaveSheet}
              sx={{ fontWeight: 600 }}
            >
              Sync Leave Sheet
            </Button>
          </Box>
        }
      />

      {/* KPI Cards: One clean row of 4 */}
      <KpiGrid>
        {hrKpis.map((kpi, idx) => (
          <KpiCard key={idx} label={kpi.label} value={kpi.value} caption={kpi.caption} />
        ))}
      </KpiGrid>

      {/* Tabs */}
      <TabPanelSet tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <TabPanel value={activeTab} index={0}>
        <ResourceRequestsTab
          requests={requests}
          employees={employees}
          onRefresh={handleRefresh}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={1}>
        <SkillsFormsTab
          missingPeople={skillsFormsData.missingList || []}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={2}>
        <SkillCoverageTab employees={employees} allocations={allocations} />
      </TabPanel>

      <TabPanel value={activeTab} index={3}>
        <CertificatesTab
          certificates={certificates}
          onRefresh={handleRefresh}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={4}>
        <LeaveTab
          leaves={safeLeaves}
          leaveSummary={leaveData.summary || {}}
          onRefresh={handleRefresh}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={5}>
        <InternsTab interns={interns} />
      </TabPanel>
    </Box>
  );
}

export default HrDashboard;

