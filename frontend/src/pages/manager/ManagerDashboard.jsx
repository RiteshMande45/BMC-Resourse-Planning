import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Chip from '@mui/material/Chip';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import CloseIcon from '@mui/icons-material/Close';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import PageHeader from '../../components/layout/PageHeader';
import { KpiCard, KpiGrid } from '../../components/common/KpiCard';
import { TabPanelSet, TabPanel } from '../../components/common/TabPanelSet';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useSyncedTab } from '../../hooks/useSyncedTab';
import { getProjects, getProjectMatches, getProjectStaffing } from '../../api/services/projectService';
import { getEmployees, getEmployeeAvailability } from '../../api/services/employeeService';
import { getAllocations } from '../../api/services/allocationService';
import { getTasks } from '../../api/services/taskService';
import { getTimesheetWeeks, getTimeEntries } from '../../api/services/timesheetService';
import { getResourceRequests } from '../../api/services/resourceRequestService';
import { getLeaves } from '../../api/services/hrService';
import { formatDate } from '../../utils/dates';
import { projectWorkPercent } from '../../utils/calculations';

import ProjectsTab from './tabs/ProjectsTab';
import PlanProjectTab from './tabs/PlanProjectTab';
import ResourceAllocationTab from './tabs/ResourceAllocationTab';
import StaffingRequestsTab from './tabs/StaffingRequestsTab';
import TasksTab from './tabs/TasksTab';
import TimesheetsTab from './tabs/TimesheetsTab';
import ProjectClosureTab from './tabs/ProjectClosureTab';
import TeamAppraisalsTab from './tabs/TeamAppraisalsTab';
import ResourceDetailModal from '../../components/common/ResourceDetailModal';

export function ManagerDashboard() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { user } = useAuth();
  // Default tab: Resource Allocation (index 1 matching Image 1)
  const [activeTab, handleTabChange, setActiveTab] = useSyncedTab(1, 6);
  const [dismissedReleaseAlerts, setDismissedReleaseAlerts] = useState([]);
  const [dismissedProjAlerts, setDismissedProjAlerts] = useState([]);

  // Data fetching
  const { data: projects = [], reload: reloadProjects } = useAsync(getProjects);
  const { data: matches = [], reload: reloadMatches } = useAsync(() => getProjectMatches('proj-1'));
  const { data: staffing = [], reload: reloadStaffing } = useAsync(() => getProjectStaffing('proj-1'));
  const { data: employees = [], reload: reloadEmployees } = useAsync(getEmployees);
  const { data: availabilityData = {} } = useAsync(getEmployeeAvailability);
  const { data: allocations = [], reload: reloadAllocations } = useAsync(getAllocations);
  const { data: tasks = [], reload: reloadTasks } = useAsync(getTasks);
  const { data: timesheetWeeks = [], reload: reloadTimesheets } = useAsync(getTimesheetWeeks);
  const { data: timeEntries = [], reload: reloadTimeEntries } = useAsync(getTimeEntries);
  const { data: requests = [], reload: reloadRequests } = useAsync(getResourceRequests);
  const { data: leaveData = {} } = useAsync(getLeaves);

  const activeProject = (projects || []).find((p) => p.id === 'proj-1') || (projects || [])[0];

  const [drillDownResource, setDrillDownResource] = useState(null);
  const [drillDownOpen, setDrillDownOpen] = useState(false);

  const handleDrillDown = (resource) => {
    setDrillDownResource(resource);
    setDrillDownOpen(true);
  };

  const tabs = [
    { label: 'My Projects' },
    { label: 'Resource Allocation' },
    { label: 'Tasks & Milestones' },
    { label: 'Timesheet Approvals' },
    { label: 'Staffing Requests' },
    { label: 'Project Closure' },
    { label: 'Yearly Goal Plans' },
  ];

  const handleStartPlanning = () => {
    setActiveTab(1); // switch to Resource Allocation tab
  };

  const reloadAll = () => {
    reloadProjects();
    reloadMatches();
    reloadStaffing();
    reloadEmployees();
    reloadAllocations();
    reloadTasks();
    reloadTimesheets();
    reloadTimeEntries();
    reloadRequests();
  };

  // Manager-specific KPIs: scope to projects managed by the signed-in manager
  const currentManagerEmp = (employees || []).find(
    (e) =>
      (user?.id && e.userId === user.id) ||
      (user?.email && e.email?.toLowerCase() === user.email.toLowerCase())
  );
  const managerOwnedProjects = (projects || []).filter(
    (p) =>
      (currentManagerEmp?.id && (p.managerId || p.manager_id) === currentManagerEmp.id) ||
      (user?.id && (p.managerId || p.manager_id) === user.id) ||
      (user?.name && p.managerName === user.name)
  );
  const scopedProjects =
    managerOwnedProjects.length > 0
      ? managerOwnedProjects
      : activeProject
      ? [activeProject]
      : [];
  const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));

  const activeProjectTasks = (tasks || []).filter(
    (t) => scopedProjectIds.size === 0 || scopedProjectIds.has(t.projectId || t.project_id)
  );
  const doneEstHrs = activeProjectTasks
    .filter((t) => t.status === 'done' || t.status === 'completed')
    .reduce((sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0), 0);
  const totalEstHrs = activeProjectTasks.reduce(
    (sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0),
    0
  );
  const workCompletedPct = projectWorkPercent(activeProjectTasks);

  const activeProjAllocations = (allocations || []).filter(
    (a) => scopedProjectIds.size === 0 || scopedProjectIds.has(a.projectId || a.project_id)
  );
  const todayStart = dayjs().startOf('day');
  const alreadyReleasedCount = activeProjAllocations.filter((a) => {
    if (a.status === 'RELEASED') return true;
    const to = a.toDate || a.to_date;
    return to ? dayjs(to).startOf('day').isBefore(todayStart, 'day') : false;
  }).length;
  const releasingSoonCount = activeProjAllocations.filter((a) => {
    if (a.status === 'RELEASED') return false;
    const to = a.toDate || a.to_date;
    if (!to) return false;
    const diff = dayjs(to).startOf('day').diff(todayStart, 'day');
    return diff >= 0 && diff <= 14;
  }).length;

  const activeProjectsCount =
    (managerOwnedProjects.length > 0
      ? managerOwnedProjects.filter((p) => p.status === 'active').length
      : (projects || []).filter((p) => p.status === 'active').length) || 1;
  const scopeLabel =
    scopedProjects.length === 1
      ? scopedProjects[0].name
      : `${scopedProjects.length} managed projects`;
  const managerKpis = [
    { label: 'MY PROJECTS', value: activeProjectsCount, caption: `${activeProjectsCount} active` },
    {
      label: 'TASK DELIVERY PROGRESS',
      value: `${workCompletedPct}%`,
      caption: `${doneEstHrs} / ${totalEstHrs} est. hrs (${scopeLabel})`,
    },
    { label: 'TOTAL RESOURCES', value: activeProjAllocations.length, caption: 'Active and released' },
    { label: 'ALREADY RELEASED', value: alreadyReleasedCount, caption: 'Allocations ended' },
    { label: 'RELEASING SOON (≤14D)', value: releasingSoonCount, caption: 'Pending completion' },
  ];

  // End-of-project alerts for Manager (30, 14, 7, 0 days)
  const today = dayjs();
  const managerProjectAlerts = (projects || [])
    .map((p) => {
      const dueDate = p.dueDate || p.endDate;
      if (!dueDate) return null;
      const daysLeft = dayjs(dueDate).diff(today, 'day');
      if (daysLeft >= 0 && daysLeft <= 30) {
        return { ...p, daysLeft };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // 15-day Resource Release Alert for Manager / Team Lead (Per Demo Client Requirement)
  const resourceReleaseAlerts = (allocations || [])
    .map((alloc) => {
      const toDate = alloc.toDate || alloc.to_date;
      if (!toDate) return null;
      const daysLeft = dayjs(toDate).diff(today, 'day');
      // If resource is releasing within 15 days or today
      if (daysLeft >= 0 && daysLeft <= 15) {
        const emp = (employees || []).find((e) => e.id === (alloc.employeeId || alloc.employee_id)) || {};
        const proj = (projects || []).find((p) => p.id === (alloc.projectId || alloc.project_id)) || {};
        return {
          ...alloc,
          employeeName: alloc.employeeName || alloc.employee_name || emp.name || 'Team Member',
          projectName: alloc.projectName || alloc.project_name || proj.name || 'Project',
          daysLeft,
          employee: emp,
        };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const [releasePopUpDismissed, setReleasePopUpDismissed] = useState(false);

  return (
    <Box>
      {/* Resource Release Alerts: Next 15 days bench prevention banner (Sales-style top alert bar) */}
      {resourceReleaseAlerts.filter((r) => !dismissedReleaseAlerts.includes(r.id || r.employeeName)).length > 0 && (
        <Box sx={{ mb: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {resourceReleaseAlerts
            .filter((r) => !dismissedReleaseAlerts.includes(r.id || r.employeeName))
            .map((rel, idx) => {
              const alertKey = rel.id || rel.employeeName || idx;
              return (
                <Box
                  key={alertKey}
                  role="alert"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    px: 2,
                    py: 1.1,
                    borderRadius: 2,
                    backgroundColor:
                      rel.daysLeft <= 5
                        ? isDark
                          ? 'rgba(239, 68, 68, 0.22)'
                          : '#FEE2E2'
                        : isDark
                        ? 'rgba(245, 158, 11, 0.22)'
                        : '#FCD34D',
                    border:
                      rel.daysLeft <= 5
                        ? '1px solid rgba(239, 68, 68, 0.45)'
                        : '1px solid #F59E0B',
                    color: isDark ? '#F9FAFB' : '#111827',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 1, minWidth: 240 }}>
                    <WarningAmberRoundedIcon
                      sx={{
                        fontSize: 20,
                        color: rel.daysLeft <= 5 ? '#DC2626' : isDark ? '#FBBF24' : '#78350F',
                        flexShrink: 0,
                      }}
                    />
                    <Typography variant="body2" fontWeight={600}>
                      Resource Release Alert: <strong>{rel.employeeName}</strong> releases from{' '}
                      <strong>{rel.projectName}</strong> in <strong>{rel.daysLeft} days</strong> ({formatDate(rel.toDate)}) — Extend or reassign to avoid bench time
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => handleDrillDown(rel.employee)}
                      sx={{
                        backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                        color: isDark ? '#F9FAFB' : '#111827',
                        border: `1px solid ${theme.palette.divider}`,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        px: 1.5,
                        py: 0.4,
                        '&:hover': { backgroundColor: isDark ? '#334155' : '#F9FAFB' },
                      }}
                    >
                      Extend / Reassign
                    </Button>
                    <IconButton
                      size="small"
                      aria-label="dismiss release alert"
                      onClick={() => setDismissedReleaseAlerts((prev) => [...prev, rel.id || rel.employeeName])}
                      sx={{ color: 'inherit', p: 0.5 }}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
              );
            })}
        </Box>
      )}

      {/* End-of-Project Reminders (30, 14, 7, 0 days) */}
      {managerProjectAlerts.filter((p) => !dismissedProjAlerts.includes(p.id)).length > 0 && (
        <Box sx={{ mb: 2.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {managerProjectAlerts
            .filter((p) => !dismissedProjAlerts.includes(p.id))
            .map((alert) => (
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
                  py: 1.1,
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
                  <Typography variant="body2" fontWeight={600}>
                    {alert.daysLeft === 0
                      ? `Project Closure Today: ${alert.name} (${alert.client}) reaches completion today (${formatDate(alert.dueDate)})`
                      : `Project Closure Approaching: ${alert.name} (${alert.client}) ends in ${alert.daysLeft} days (${formatDate(alert.dueDate)})`}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => setActiveTab(5)}
                    sx={{
                      backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                      color: isDark ? '#F9FAFB' : '#111827',
                      border: `1px solid ${theme.palette.divider}`,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      px: 1.5,
                      py: 0.4,
                      '&:hover': { backgroundColor: isDark ? '#334155' : '#F9FAFB' },
                    }}
                  >
                    Open Closure View
                  </Button>
                  <IconButton
                    size="small"
                    aria-label="dismiss project alert"
                    onClick={() => setDismissedProjAlerts((prev) => [...prev, alert.id])}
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
        eyebrow="MANAGER / TEAM LEAD"
        title="Resource Allocation & Delivery"
        subtitle="Pick up new projects from Sales, find the right people, split their time across projects and follow tasks and timesheets."
      />

      {/* KPI Cards: My Projects + Closure & Resource Release Summary */}
      <KpiGrid columns={5}>
        {managerKpis.map((kpi, idx) => (
          <KpiCard key={idx} label={kpi.label} value={kpi.value} caption={kpi.caption} />
        ))}
      </KpiGrid>

      {/* Tabs */}
      <TabPanelSet tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <TabPanel value={activeTab} index={0}>
        <ProjectsTab projects={projects} onStartPlanning={handleStartPlanning} />
      </TabPanel>

      <TabPanel value={activeTab} index={1}>
        <ResourceAllocationTab
          project={activeProject}
          projects={projects}
          matches={matches}
          tasks={tasks}
          employees={employees}
          allocations={allocations}
          timesheets={timesheetWeeks}
          availabilityData={availabilityData}
          leaves={leaveData?.leaves || []}
          onRefresh={reloadAll}
          onResourceClick={handleDrillDown}
          onRequestResource={() => setActiveTab(4)}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={2}>
        <PlanProjectTab
          project={activeProject}
          matches={matches}
          tasks={tasks}
          allocations={allocations}
          section="tasks"
          onRefresh={reloadAll}
          onResourceClick={handleDrillDown}
        />
        <TasksTab tasks={tasks} onRefresh={reloadAll} />
      </TabPanel>

      <TabPanel value={activeTab} index={3}>
        <TimesheetsTab weeks={timesheetWeeks} timeEntries={timeEntries} onRefresh={reloadAll} />
      </TabPanel>

      <TabPanel value={activeTab} index={4}>
        <StaffingRequestsTab
          staffing={staffing}
          requests={requests}
          projects={projects}
          onRefresh={reloadAll}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={5}>
        <ProjectClosureTab
          projects={projects}
          tasks={tasks}
          allocations={allocations}
          onRefresh={reloadAll}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={6}>
        <TeamAppraisalsTab />
      </TabPanel>

      {/* Resource Drill-down Modal (Feature 4 with Extension Support) */}
      <ResourceDetailModal
        open={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        resource={drillDownResource}
        tasks={tasks}
        allocations={allocations}
        timesheets={timesheetWeeks}
        leaves={leaveData?.leaves || []}
        onAllocationUpdated={reloadAll}
      />

      {/* Pop-up Alert on Login for Releases in ≤15 Days (Per Demo Client Requirement) */}
      <Dialog
        open={!releasePopUpDismissed && resourceReleaseAlerts.length > 0}
        onClose={() => setReleasePopUpDismissed(true)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, color: 'warning.main', display: 'flex', alignItems: 'center', gap: 1 }}>
          ⚠️ Upcoming Resource Release Notice
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            The following team members are scheduled to be released from their projects within the next <strong>15 days</strong>.
            Please reassign or extend their release dates to prevent them from sitting on the bench.
          </Typography>

          {resourceReleaseAlerts.map((rel, idx) => (
            <Box
              key={idx}
              sx={{
                p: 1.5,
                mb: 1.5,
                border: 1,
                borderColor: 'warning.light',
                borderRadius: 2,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: 'rgba(245, 158, 11, 0.05)',
              }}
            >
              <Box>
                <Typography variant="subtitle2" fontWeight={700}>
                  {rel.employeeName}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  Project: <strong>{rel.projectName}</strong> · Release Date: <strong>{formatDate(rel.toDate)}</strong>
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip
                  label={`In ${rel.daysLeft} days`}
                  size="small"
                  color={rel.daysLeft <= 5 ? 'error' : 'warning'}
                  sx={{ fontWeight: 600 }}
                />
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    setReleasePopUpDismissed(true);
                    handleDrillDown(rel.employee);
                  }}
                  sx={{ py: 0.25, px: 1, fontSize: '0.75rem' }}
                >
                  Manage
                </Button>
              </Box>
            </Box>
          ))}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReleasePopUpDismissed(true)} variant="contained" color="primary">
            Acknowledge
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ManagerDashboard;

