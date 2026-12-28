import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import FilterListOutlinedIcon from '@mui/icons-material/FilterListOutlined';
import AddIcon from '@mui/icons-material/Add';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { useAuth } from '../../../hooks/useAuth';
import { formatDate } from '../../../utils/dates';
import PlanProjectTab from './PlanProjectTab';
import ResourcesTab from './ResourcesTab';
import AvailabilityTab from './AvailabilityTab';
import ProjectClosureTab from './ProjectClosureTab';

const TIMELINE_PRESETS = {
  'Oct 2026 – Dec 2026': [
    { label: 'Oct 2026', year: 2026, month: 9 },
    { label: 'Nov 2026', year: 2026, month: 10 },
    { label: 'Dec 2026', year: 2026, month: 11 },
  ],
  'Nov 2026 – Feb 2027': [
    { label: 'Nov 2026', year: 2026, month: 10 },
    { label: 'Dec 2026', year: 2026, month: 11 },
    { label: 'Jan 2027', year: 2027, month: 0 },
    { label: 'Feb 2027', year: 2027, month: 1 },
  ],
  'Dec 2026 – Mar 2027': [
    { label: 'Dec 2026', year: 2026, month: 11 },
    { label: 'Jan 2027', year: 2027, month: 0 },
    { label: 'Feb 2027', year: 2027, month: 1 },
    { label: 'Mar 2027', year: 2027, month: 2 },
  ],
};

function buildWeekSlots(months) {
  const slots = [];
  months.forEach((m) => {
    const daysInMonth = dayjs(new Date(m.year, m.month, 1)).daysInMonth();
    const ranges = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, daysInMonth],
    ];
    ranges.forEach(([startDay, endDay], idx) => {
      slots.push({
        label: `W${idx + 1}`,
        start: dayjs(new Date(m.year, m.month, startDay)).startOf('day'),
        end: dayjs(new Date(m.year, m.month, endDay)).endOf('day'),
      });
    });
  });
  return slots;
}

const LANE_COLORS = [
  { bg: '#FB6600', color: '#FFFFFF' },
  { bg: '#FDBA74', color: '#7C2D12' },
  { bg: '#3B82F6', color: '#FFFFFF' },
  { bg: '#8B5CF6', color: '#FFFFFF' },
];

export function ResourceAllocationTab({
  project,
  projects = [],
  matches = [],
  tasks = [],
  employees = [],
  allocations = [],
  timesheets = [],
  availabilityData = {},
  leaves = [],
  onRefresh,
  onResourceClick,
  onRequestResource,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { user } = useAuth();

  const [dateRange, setDateRange] = useState('Oct 2026 – Dec 2026');
  const [skillFilter, setSkillFilter] = useState('all');
  const [closureView, setClosureView] = useState(false);
  const [subView, setSubView] = useState(0); // 0: Timeline & Plan | 1: Resources Directory | 2: Availability Matrix (W1-W4)

  // Distinct skills list for filter dropdown
  const allSkills = useMemo(() => {
    const set = new Set();
    (employees || []).forEach((e) => {
      (e.skills || []).forEach((s) => s?.name && set.add(s.name));
    });
    return Array.from(set).sort();
  }, [employees]);

  const activeMonths = TIMELINE_PRESETS[dateRange] || TIMELINE_PRESETS['Oct 2026 – Dec 2026'];
  const weekSlots = useMemo(() => buildWeekSlots(activeMonths), [activeMonths]);
  const totalWeeks = weekSlots.length;

  // Build Gantt timeline rows per employee based on when specific active tasks are allocated
  const timelineRows = useMemo(() => {
    const filteredEmps = (employees || []).filter((emp) => {
      // Do not list the logged-in Manager as a team member in their own allocation timeline
      const isLoggedInManager =
        (user?.id && emp.userId === user.id) ||
        (user?.email && emp.email?.toLowerCase() === user.email.toLowerCase()) ||
        String(emp.designation || '').toLowerCase() === 'project manager';
      if (isLoggedInManager) return false;

      if (skillFilter === 'all') return true;
      return (emp.skills || []).some(
        (s) => s.name?.toLowerCase() === skillFilter.toLowerCase()
      );
    });

    const projectStatusMap = new Map(
      (projects || []).map((p) => [p.id, String(p.status || '').toLowerCase()])
    );

    const rows = filteredEmps.map((emp) => {
      const empId = emp.id || emp.employeeId || emp.employee_id;

      // Active tasks assigned to this employee (exclude completed/done tasks)
      const activeEmpTasks = (tasks || []).filter((t) => {
        const taskAssignee = t.assigneeId || t.assignee_id;
        const matchesEmp =
          (empId && taskAssignee === empId) ||
          (emp.name && t.assigneeName === emp.name);
        if (!matchesEmp) return false;

        const status = String(t.status || '').toLowerCase();
        if (status === 'done' || status === 'completed') return false;

        const projStatus = projectStatusMap.get(t.projectId || t.project_id);
        if (projStatus === 'completed') return false;
        return true;
      });

      const totalTaskHrs = activeEmpTasks.reduce(
        (sum, t) => sum + Number(t.estimateHrs || t.estimate_hrs || 0),
        0
      );

      // Build task-level timeline lanes strictly for each task's allocated dates
      const lanes = [];
      activeEmpTasks.forEach((t, idx) => {
        const estHrs = Number(t.estimateHrs || t.estimate_hrs || 8);
        const estDays = Math.max(0, Math.ceil(estHrs / 8) - 1);
        const rawEnd = t.dueDate || t.due_date || t.startDate || t.start_date;
        if (!rawEnd && !t.startDate && !t.start_date) return;

        const taskEnd = dayjs(rawEnd || t.startDate || t.start_date).endOf('day');
        const rawStart = t.startDate || t.start_date || t.allocatedDate || t.allocated_date;
        const taskStart = rawStart
          ? dayjs(rawStart).startOf('day')
          : taskEnd.subtract(estDays, 'day').startOf('day');

        const firstIdx = weekSlots.findIndex(
          (s) => !taskEnd.isBefore(s.start) && !taskStart.isAfter(s.end)
        );
        let lastIdx = -1;
        weekSlots.forEach((s, sIdx) => {
          if (!taskEnd.isBefore(s.start) && !taskStart.isAfter(s.end)) {
            lastIdx = sIdx;
          }
        });

        if (firstIdx !== -1 && lastIdx >= firstIdx) {
          const palette = LANE_COLORS[idx % LANE_COLORS.length];
          lanes.push({
            label: `${t.title} · ${estHrs}h`,
            tooltip: `${t.title} (${t.projectName || 'Project'}) · ${formatDate(taskStart)} – ${formatDate(taskEnd)} · ${estHrs}h`,
            startCol: firstIdx,
            spanCols: lastIdx - firstIdx + 1,
            bg: palette.bg,
            color: palette.color,
            isTask: true,
          });
        }
      });

      // Show calm availability or out-of-window indicator when no task spans this range
      if (lanes.length === 0) {
        const hasOtherWindowTasks = activeEmpTasks.length > 0;
        lanes.push({
          label: hasOtherWindowTasks
            ? `${activeEmpTasks.length} Task(s) outside ${dateRange} — Open in this window`
            : 'Available — Open for Task Assignment',
          tooltip: hasOtherWindowTasks
            ? `${activeEmpTasks.length} scheduled task(s) fall in a different date range.`
            : 'No active task assigned — available for task allocation.',
          startCol: 0,
          spanCols: weekSlots.length,
          bg: hasOtherWindowTasks
            ? isDark
              ? 'rgba(148, 163, 184, 0.14)'
              : '#F1F5F9'
            : isDark
            ? 'rgba(34, 197, 94, 0.16)'
            : '#DCFCE7',
          color: hasOtherWindowTasks
            ? theme.palette.text.secondary
            : isDark
            ? '#86EFAC'
            : '#166534',
          border: hasOtherWindowTasks
            ? `1px dashed ${theme.palette.divider}`
            : '1px solid rgba(34, 197, 94, 0.35)',
          isTask: false,
        });
      }

      return {
        employee: emp,
        id: empId,
        name: emp.name,
        designation: emp.designation || 'Developer',
        activeTaskCount: activeEmpTasks.length,
        totalTaskHrs,
        lanes,
      };
    });

    // Prioritize resources with active allocated tasks first
    return rows
      .sort((a, b) => b.activeTaskCount - a.activeTaskCount || b.totalTaskHrs - a.totalTaskHrs)
      .slice(0, 10);
  }, [employees, tasks, projects, skillFilter, weekSlots, dateRange, isDark, theme.palette.divider, theme.palette.text.secondary, user]);

  if (closureView) {
    return (
      <Box>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 2,
            mb: 2,
          }}
        >
          <FormControlLabel
            control={
              <Switch
                checked={closureView}
                onChange={(e) => setClosureView(e.target.checked)}
                color="primary"
              />
            }
            label={<Typography variant="body2" fontWeight={600}>Closure View</Typography>}
          />
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={onRequestResource}
          >
            Request Resource
          </Button>
        </Box>
        <ProjectClosureTab
          projects={projects}
          tasks={tasks}
          allocations={allocations}
          onRefresh={onRefresh}
        />
      </Box>
    );
  }

  return (
    <Box>
      {/* Top Bar matching Image 1 */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 2.5,
        }}
      >
        <Box>
          <Typography variant="h2" sx={{ fontSize: '1.35rem', fontWeight: 700, mb: 1 }}>
            Resource Allocation &amp; Timeline
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
            <TextField
              select
              size="small"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              InputProps={{
                startAdornment: (
                  <CalendarMonthOutlinedIcon fontSize="small" sx={{ mr: 0.75, color: 'text.secondary' }} />
                ),
              }}
              sx={{ minWidth: 210, bgcolor: 'background.paper' }}
            >
              <MenuItem value="Oct 2026 – Dec 2026">Oct 2026 – Dec 2026</MenuItem>
              <MenuItem value="Nov 2026 – Feb 2027">Nov 2026 – Feb 2027</MenuItem>
              <MenuItem value="Dec 2026 – Mar 2027">Dec 2026 – Mar 2027</MenuItem>
            </TextField>

            <TextField
              select
              size="small"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              InputProps={{
                startAdornment: (
                  <FilterListOutlinedIcon fontSize="small" sx={{ mr: 0.75, color: 'text.secondary' }} />
                ),
              }}
              sx={{ minWidth: 175, bgcolor: 'background.paper' }}
            >
              <MenuItem value="all">Skill Filter: All</MenuItem>
              {allSkills.map((sk) => (
                <MenuItem key={sk} value={sk}>
                  {sk}
                </MenuItem>
              ))}
            </TextField>

            <FormControlLabel
              control={
                <Switch
                  checked={closureView}
                  onChange={(e) => setClosureView(e.target.checked)}
                  color="primary"
                />
              }
              label={<Typography variant="body2" fontWeight={600}>Closure View</Typography>}
              sx={{ ml: 0.5 }}
            />
          </Box>
        </Box>

        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={onRequestResource}
          sx={{ fontWeight: 600, px: 2.25 }}
        >
          Request Resource
        </Button>
      </Box>

      {/* Gantt Resource Allocation Timeline Grid (Simultaneous processing projects stacked in parallel lanes) */}
      <SectionCard noPadding sx={{ mb: 3 }}>
        {/* Color Legend for quick understanding */}
        <Box
          sx={{
            px: 2.5,
            py: 1.25,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: { xs: 1.5, sm: 2.5 },
            borderBottom: `1px solid ${theme.palette.divider}`,
            backgroundColor: isDark ? 'rgba(255,255,255,0.02)' : '#FAFAFA',
          }}
        >
          {[
            { color: '#FB6600', label: 'Primary Active Project' },
            { color: '#FDBA74', label: 'Concurrent Task Window' },
            { color: '#3B82F6', label: 'Additional Task Allocation' },
            { color: '#22C55E', label: 'Available Capacity (Can add project)' },
          ].map((item) => (
            <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box
                sx={{
                  width: 11,
                  height: 11,
                  borderRadius: '3px',
                  backgroundColor: item.color,
                  flexShrink: 0,
                }}
              />
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                {item.label}
              </Typography>
            </Box>
          ))}
        </Box>

        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: 760, tableLayout: 'fixed' }}>
            <TableHead>
              <TableRow>
                <TableCell
                  rowSpan={2}
                  sx={{
                    width: 245,
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    verticalAlign: 'middle',
                    borderRight: `1px solid ${theme.palette.divider}`,
                  }}
                >
                  TEAM MEMBER
                </TableCell>
                {activeMonths.map((m) => (
                  <TableCell
                    key={m.label}
                    colSpan={4}
                    align="center"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.8125rem',
                      py: 1,
                      borderRight: `1px solid ${theme.palette.divider}`,
                    }}
                  >
                    {m.label}
                  </TableCell>
                ))}
              </TableRow>
              <TableRow>
                {activeMonths.map((m) =>
                  ['W1', 'W2', 'W3', 'W4'].map((wk, wIdx) => (
                    <TableCell
                      key={`${m.label}-${wk}`}
                      align="center"
                      sx={{
                        py: 0.6,
                        px: 0.25,
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        color: 'text.secondary',
                        borderRight:
                          wIdx === 3
                            ? `1px solid ${theme.palette.divider}`
                            : `1px dashed ${isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9'}`,
                      }}
                    >
                      {wk}
                    </TableCell>
                  ))
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {timelineRows.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    onClick={() => onResourceClick && onResourceClick(row.employee)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ borderRight: `1px solid ${theme.palette.divider}`, py: 1.5, verticalAlign: 'middle' }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
                          <ChevronRightIcon fontSize="small" color="action" />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={700} noWrap title={row.name}>
                              {row.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap display="block">
                              {row.designation}
                            </Typography>
                          </Box>
                        </Box>

                        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                          <Chip
                            size="small"
                            label={
                              row.activeTaskCount > 0
                                ? `${row.activeTaskCount} Task${row.activeTaskCount > 1 ? 's' : ''} · ${row.totalTaskHrs}h`
                                : 'Available'
                            }
                            sx={{
                              height: 20,
                              fontSize: '0.6875rem',
                              fontWeight: 600,
                              bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#EEF2F6',
                              color: 'text.secondary',
                            }}
                          />
                        </Box>
                      </Box>
                    </TableCell>

                    <TableCell colSpan={totalWeeks} sx={{ p: 0, position: 'relative', verticalAlign: 'middle' }}>
                      {/* Background week grid lines + Task-date bars */}
                      <Box
                        sx={{
                          position: 'relative',
                          py: 1,
                          px: 0.5,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 0.65,
                        }}
                      >
                        {Array.from({ length: totalWeeks }).map((_, idx) => (
                          <Box
                            key={idx}
                            sx={{
                              position: 'absolute',
                              top: 0,
                              bottom: 0,
                              left: `${(idx / totalWeeks) * 100}%`,
                              borderLeft:
                                idx % 4 === 0 && idx > 0
                                  ? `1px solid ${theme.palette.divider}`
                                  : `1px dashed ${isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9'}`,
                            }}
                          />
                        ))}

                        {row.lanes.map((lane, lIdx) => (
                          <Box
                            key={lIdx}
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: `repeat(${totalWeeks}, minmax(0, 1fr))`,
                              alignItems: 'center',
                              position: 'relative',
                              zIndex: 1,
                            }}
                          >
                            <Tooltip title={lane.tooltip || lane.label} arrow placement="top">
                              <Box
                                sx={{
                                  gridColumn: `${lane.startCol + 1} / span ${lane.spanCols}`,
                                  justifySelf: lane.isTask && lane.startCol >= totalWeeks - 2 ? 'end' : 'start',
                                  width: lane.isTask ? 'max-content' : 'calc(100% - 6px)',
                                  minWidth: lane.isTask ? 'calc(100% - 6px)' : undefined,
                                  maxWidth: lane.isTask ? 235 : 'calc(100% - 6px)',
                                  mx: 0.35,
                                  px: 1.25,
                                  height: 26,
                                  borderRadius: 1.5,
                                  backgroundColor: lane.bg,
                                  color: lane.color,
                                  border: lane.border || 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  overflow: 'hidden',
                                  boxShadow: lane.isTask ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
                                  zIndex: lane.isTask ? 2 : 1,
                                }}
                              >
                                <Typography variant="caption" fontWeight={lane.isTask ? 700 : 600} noWrap>
                                  {lane.label}
                                </Typography>
                              </Box>
                            </Tooltip>
                          </Box>
                        ))}
                      </Box>
                    </TableCell>
                  </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      {/* Secondary Sub-Views preserving ALL Find People, Resources Directory, & Availability Tables */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}>
        <Tabs
          value={subView}
          onChange={(_e, v) => setSubView(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 40,
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, minHeight: 40 },
          }}
        >
          <Tab label="Find People & Simultaneous Allocation" />
          <Tab label="Resources & Cross-Project Breakdown" />
          <Tab label="Monthly Availability Matrix (W1–W4)" />
        </Tabs>
      </Box>

      {subView === 0 && (
        <PlanProjectTab
          project={project}
          matches={matches}
          tasks={tasks}
          allocations={allocations}
          leaves={leaves}
          section="planning"
          onRefresh={onRefresh}
          onResourceClick={onResourceClick}
        />
      )}

      {subView === 1 && (
        <ResourcesTab
          employees={employees}
          allocations={allocations}
          timesheets={timesheets}
          onResourceClick={onResourceClick}
        />
      )}

      {subView === 2 && (
        <AvailabilityTab
          availabilityData={availabilityData}
          employees={employees}
          allocations={allocations}
          timesheets={timesheets}
        />
      )}
    </Box>
  );
}

export default ResourceAllocationTab;
