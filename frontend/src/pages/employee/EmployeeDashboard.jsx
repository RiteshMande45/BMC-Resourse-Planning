import React, { useState, useMemo, useCallback } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import AutoFixHighOutlinedIcon from '@mui/icons-material/AutoFixHighOutlined';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import PageHeader from '../../components/layout/PageHeader';
import { KpiCard, KpiGrid } from '../../components/common/KpiCard';
import { TabPanelSet, TabPanel } from '../../components/common/TabPanelSet';
import { useAsync } from '../../hooks/useAsync';
import { useSyncedTab } from '../../hooks/useSyncedTab';
import { useNotification } from '../../context/NotificationContext';
import { getTasks } from '../../api/services/taskService';
import { getAllocations } from '../../api/services/allocationService';
import { getLeaves, getCertificates } from '../../api/services/hrService';
import { submitWeek } from '../../api/services/timesheetService';
import { buildAutoFilledWeekRows, formatClockHours } from '../../utils/timesheetAutoFill';
import { appendAuditEvent } from '../../utils/yearlyPlanStore';
import { useAuth } from '../../hooks/useAuth';

import MyTasksTab from './tabs/MyTasksTab';
import MyProjectsTab from './tabs/MyProjectsTab';
import SkillsCertificatesTab from './tabs/SkillsCertificatesTab';
import TimesheetTab from './tabs/TimesheetTab';
import LeaveTab from './tabs/LeaveTab';
import YearlyPlanTab from './tabs/YearlyPlanTab';
import LogHoursDialog from './LogHoursDialog';

const FALLBACK_ALLOCATIONS = [
  {
    id: 'alloc-1',
    employeeId: 'emp-4',
    projectId: 'proj-1',
    projectName: 'BMC Control-M',
    role: 'Developer',
    percent: 60,
    fromDate: '2026-04-01',
    toDate: '2027-03-31',
    kind: 'planned',
  },
  {
    id: 'alloc-2',
    employeeId: 'emp-4',
    projectId: 'proj-3',
    projectName: 'ElliotAI',
    role: 'Developer',
    percent: 40,
    fromDate: '2026-01-01',
    toDate: '2027-06-30',
    kind: 'planned',
  },
];

export function EmployeeDashboard() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const [activeTab, handleTabChange] = useSyncedTab(0, 5);
  const [logHoursOpen, setLogHoursOpen] = useState(false);
  const [selectedTaskForLog, setSelectedTaskForLog] = useState(null);

  // Weekly Timesheet state synced with KPIs & PageHeader controls
  const [weekStart, setWeekStart] = useState('2026-11-30');
  const [weeklyStatusMap, setWeeklyStatusMap] = useState({});
  const [weeklyHoursMap, setWeeklyHoursMap] = useState({});

  // Fetch employee's tasks and allocations
  const { data: tasks = [], reload: reloadTasks } = useAsync(() => getTasks({ assigneeId: 'emp-4' }));
  const { data: allocations = [], reload: reloadAllocations } = useAsync(() => getAllocations({ employeeId: 'emp-4' }));
  const { data: leaveData = {}, reload: reloadLeaves } = useAsync(getLeaves);
  const { data: certificates = [], reload: reloadCertificates } = useAsync(getCertificates);

  const tabs = [
    { label: 'My Tasks' },
    { label: 'My Projects' },
    { label: 'Skills & Certificates' },
    { label: 'Weekly Timesheet' },
    { label: 'Leave' },
    { label: 'Yearly Goal Plan' },
  ];

  const effectiveAllocations = useMemo(
    () => (allocations?.length ? allocations : FALLBACK_ALLOCATIONS),
    [allocations]
  );

  const generateAutoRowsForWeek = useCallback(
    (targetWeekStart) =>
      buildAutoFilledWeekRows({
        weekStart: targetWeekStart,
        allocations: effectiveAllocations,
        tasks: tasks || [],
        leaves: leaveData?.leaves || [],
      }),
    [effectiveAllocations, tasks, leaveData]
  );

  const currentMatrixRows = useMemo(() => {
    if (weeklyHoursMap[weekStart]) {
      return weeklyHoursMap[weekStart];
    }
    return generateAutoRowsForWeek(weekStart);
  }, [weeklyHoursMap, weekStart, generateAutoRowsForWeek]);

  const weekStatus = weeklyStatusMap[weekStart] || 'draft';

  const weeklyTotal = useMemo(
    () =>
      currentMatrixRows.reduce(
        (sum, row) => sum + row.hours.reduce((rSum, h) => rSum + Number(h || 0), 0),
        0
      ),
    [currentMatrixRows]
  );

  const weeklyCapacity = 40;
  const progressPct = Math.round((weeklyTotal / weeklyCapacity) * 100);

  const weekRangeLabel = useMemo(() => {
    const start = dayjs(weekStart);
    const end = start.add(6, 'day');
    if (start.month() === end.month()) {
      return `${start.format('D')} – ${end.format('D MMM YYYY')}`;
    }
    return `${start.format('D MMM')} – ${end.format('D MMM YYYY')}`;
  }, [weekStart]);

  const handleHourChange = (rowId, dayIndex, value) => {
    const parsed = value === '' ? 0 : Math.max(0, Math.min(24, Number(value)));
    if (Number.isNaN(parsed)) return;
    setWeeklyHoursMap((prev) => {
      const rows = prev[weekStart] || generateAutoRowsForWeek(weekStart);
      return {
        ...prev,
        [weekStart]: rows.map((row) =>
          row.id === rowId
            ? {
                ...row,
                autoFilled: false,
                hours: row.hours.map((h, idx) => (idx === dayIndex ? parsed : h)),
              }
            : row
        ),
      };
    });
  };

  const handleAutoFillFromDates = () => {
    const autoRows = generateAutoRowsForWeek(weekStart);
    setWeeklyHoursMap((prev) => ({
      ...prev,
      [weekStart]: autoRows,
    }));
    showNotification(
      `Timesheet auto-filled from allocation Start/End/Release dates (${weekRangeLabel}).`,
      'success'
    );
  };

  const handleCopyPreviousWeek = () => {
    const prevWeekKey = dayjs(weekStart).subtract(7, 'day').format('YYYY-MM-DD');
    const sourceRows = weeklyHoursMap[prevWeekKey] || generateAutoRowsForWeek(prevWeekKey);
    setWeeklyHoursMap((prev) => ({
      ...prev,
      [weekStart]: sourceRows.map((row) => ({ ...row, autoFilled: false, hours: [...row.hours] })),
    }));
    showNotification('Copied hours from previous week.', 'success');
  };

  const handleSubmitWeek = async () => {
    try {
      await submitWeek(weekStart, 'emp-4', Number(weeklyTotal.toFixed(4)), user?.name || 'Test Employee');
      setWeeklyStatusMap((prev) => ({ ...prev, [weekStart]: 'submitted' }));
      appendAuditEvent({
        user: user?.name || 'Test Employee',
        table: 'timesheets',
        action: 'UPDATE',
        record: `${weekStart}`,
        before: { status: weekStatus },
        after: { status: 'submitted', totalHours: Number(weeklyTotal.toFixed(1)) },
      });
      showNotification(`Timesheet (${weekRangeLabel}) submitted for manager review`, 'success');
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleOpenLogHours = (task = null) => {
    setSelectedTaskForLog(task);
    setLogHoursOpen(true);
  };

  const handleRefreshAll = () => {
    reloadTasks();
    reloadAllocations();
  };

  const safeAllocations = effectiveAllocations.filter((a) => a.status !== 'RELEASED');
  const totalAllocationPct =
    safeAllocations.length > 0
      ? safeAllocations.reduce((sum, a) => sum + Number(a.percent || 0), 0)
      : 100;
  const projectCount =
    safeAllocations.length > 0
      ? new Set(safeAllocations.map((a) => a.projectId || a.projectName)).size
      : 2;
  const freeCapacityPct = Math.max(0, 100 - totalAllocationPct);

  const blockedTasks = (tasks || []).filter((task) => task.status === 'blocked').length;

  const employeeKpis = [
    {
      label: 'MY ALLOCATION',
      value: `${totalAllocationPct}%`,
      caption: `${projectCount} projects`,
    },
    {
      label: 'LOGGED THIS WEEK',
      value: (
        <Box component="span">
          {formatClockHours(weeklyTotal)}{' '}
          <Box component="span" sx={{ color: 'text.secondary', fontSize: '1.15rem', fontWeight: 500 }}>
            / {weeklyCapacity}.00 hrs
          </Box>
        </Box>
      ),
      caption: `Progress ${progressPct}%`,
    },
    {
      label: 'FREE CAPACITY',
      value: `${freeCapacityPct}%`,
      caption: 'Next 2 weeks',
    },
    {
      label: 'BLOCKED TASKS',
      value: blockedTasks,
      badge: blockedTasks > 0 ? blockedTasks : null,
      tone: blockedTasks > 0 ? 'danger' : 'neutral',
      caption: blockedTasks > 0 ? 'Requires attention' : 'All tasks clear',
    },
  ];

  const isTimesheetTab = activeTab === 3;

  return (
    <Box>
      <PageHeader
        eyebrow="EMPLOYEE"
        title={isTimesheetTab ? 'Weekly Timesheet' : 'My Work'}
        subtitle={
          isTimesheetTab
            ? undefined
            : 'Log time against tasks, update status, report blockers and track your yearly performance plan.'
        }
        actions={
          isTimesheetTab ? (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  border: `1px solid ${theme.palette.divider}`,
                  borderRadius: 2,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F3F4F6',
                  px: 0.5,
                  py: 0.25,
                }}
              >
                <IconButton
                  size="small"
                  onClick={() =>
                    setWeekStart((prev) => dayjs(prev).subtract(7, 'day').format('YYYY-MM-DD'))
                  }
                  aria-label="Previous week"
                >
                  <ChevronLeftIcon fontSize="small" />
                </IconButton>
                <Typography variant="body2" fontWeight={600} sx={{ px: 1.25, whiteSpace: 'nowrap' }}>
                  {weekRangeLabel}
                </Typography>
                <IconButton
                  size="small"
                  onClick={() =>
                    setWeekStart((prev) => dayjs(prev).add(7, 'day').format('YYYY-MM-DD'))
                  }
                  aria-label="Next week"
                >
                  <ChevronRightIcon fontSize="small" />
                </IconButton>
              </Box>
              <Button
                variant="outlined"
                startIcon={<AutoFixHighOutlinedIcon fontSize="small" />}
                onClick={handleAutoFillFromDates}
                disabled={weekStatus === 'submitted' || weekStatus === 'approved'}
                sx={{ fontWeight: 600 }}
              >
                Auto-Fill from Dates
              </Button>
              <Button
                variant="outlined"
                onClick={handleCopyPreviousWeek}
                disabled={weekStatus === 'submitted' || weekStatus === 'approved'}
                sx={{ fontWeight: 600 }}
              >
                Copy Previous Week
              </Button>
              <Button
                variant="contained"
                color="primary"
                onClick={handleSubmitWeek}
                disabled={weekStatus === 'submitted' || weekStatus === 'approved'}
                sx={{ fontWeight: 600 }}
              >
                {weekStatus === 'submitted' ? 'Submitted' : 'Submit Week'}
              </Button>
            </Box>
          ) : (
            <Button
              variant="contained"
              color="primary"
              onClick={() => handleOpenLogHours(null)}
              sx={{ fontWeight: 600, py: 0.75, px: 2.5 }}
            >
              Log hours
            </Button>
          )
        }
      />

      {/* KPI Cards: One row of four */}
      <KpiGrid>
        {employeeKpis.map((kpi, idx) => (
          <KpiCard
            key={idx}
            label={kpi.label}
            value={kpi.value}
            caption={kpi.caption}
            badge={kpi.badge}
            tone={kpi.tone}
          />
        ))}
      </KpiGrid>

      {/* Top Tabs matching Left Sidebar */}
      <TabPanelSet tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <TabPanel value={activeTab} index={0}>
        <MyTasksTab
          tasks={tasks || []}
          myProjects={allocations || []}
          onOpenLogHours={handleOpenLogHours}
          onRefresh={handleRefreshAll}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={1}>
        <MyProjectsTab allocations={allocations || []} />
      </TabPanel>

      <TabPanel value={activeTab} index={2}>
        <SkillsCertificatesTab certificates={certificates || []} onRefresh={reloadCertificates} />
      </TabPanel>

      <TabPanel value={activeTab} index={3}>
        <TimesheetTab
          weekStart={weekStart}
          rows={currentMatrixRows}
          weekStatus={weekStatus}
          onHourChange={handleHourChange}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={4}>
        <LeaveTab
          leaves={leaveData?.leaves || []}
          leaveSummary={leaveData?.summary || {}}
          onRefresh={reloadLeaves}
        />
      </TabPanel>

      <TabPanel value={activeTab} index={5}>
        <YearlyPlanTab allocations={allocations || []} tasks={tasks || []} />
      </TabPanel>

      {/* Log Hours Dialog */}
      <LogHoursDialog
        open={logHoursOpen}
        initialTask={selectedTaskForLog}
        tasks={tasks || []}
        leaves={leaveData?.leaves || []}
        onClose={() => setLogHoursOpen(false)}
        onSuccess={handleRefreshAll}
      />
    </Box>
  );
}

export default EmployeeDashboard;

