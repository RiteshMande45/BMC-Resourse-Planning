import React, { useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import MuiTooltip from '@mui/material/Tooltip';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useTheme } from '@mui/material/styles';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { MOCK_EMPLOYEES } from '../../../mocks/employees';
import { MOCK_ALLOCATIONS } from '../../../mocks/allocations';
import { getManagedEmployees } from '../../../utils/userStore';

const CORE_DOMAINS = [
  'Control-M',
  'Python',
  'React',
  'PostgreSQL',
  'AWS',
  'Deep Learning',
  'QA Testing',
];

function getEmployeeFreePct(emp, allAllocations) {
  const empId = emp.id || emp.employeeId || emp.employee_id;
  const activeAllocs = (allAllocations || []).filter(
    (a) => (a.employeeId || a.employee_id) === empId && a.status !== 'RELEASED'
  );
  if (activeAllocs.length > 0) {
    const totalAllocated = activeAllocs.reduce((sum, a) => sum + Number(a.percent || 0), 0);
    return Math.max(0, 100 - totalAllocated);
  }
  if (typeof emp.freePct === 'number') {
    return Math.max(0, emp.freePct);
  }
  return 100;
}

function HoverListTooltip({ title, items, emptyText, children }) {
  const tooltipContent = (
    <Box sx={{ p: 0.5, maxWidth: 260 }}>
      <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: items.length ? 0.5 : 0 }}>
        {title}
      </Typography>
      {items.length > 0 ? (
        items.map((item, idx) => (
          <Typography key={idx} variant="caption" sx={{ display: 'block', lineHeight: 1.5 }}>
            • {item}
          </Typography>
        ))
      ) : (
        <Typography variant="caption" sx={{ display: 'block', opacity: 0.85 }}>
          {emptyText}
        </Typography>
      )}
    </Box>
  );

  return (
    <MuiTooltip title={tooltipContent} arrow placement="top">
      {children}
    </MuiTooltip>
  );
}

export function SkillCoverageTab({ employees = [], allocations = [] }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const coverageData = useMemo(() => {
    const activeEmployees = employees?.length ? employees : getManagedEmployees() || MOCK_EMPLOYEES;
    const activeAllocations = allocations?.length ? allocations : MOCK_ALLOCATIONS;

    const domainOrder = [...CORE_DOMAINS];
    activeEmployees.forEach((emp) => {
      (emp.skills || []).forEach((s) => {
        if (s?.name && !domainOrder.some((d) => d.toLowerCase() === s.name.toLowerCase())) {
          domainOrder.push(s.name);
        }
      });
    });

    return domainOrder.map((domain) => {
      const normalizedDomain = domain.toLowerCase();
      const matched = [];

      activeEmployees.forEach((emp) => {
        const skillEntry = (emp.skills || []).find(
          (s) => s?.name?.toLowerCase() === normalizedDomain
        );
        if (skillEntry) {
          matched.push({
            id: emp.id,
            name: emp.name,
            designation: emp.designation,
            level: Number(skillEntry.level || 0),
            freePct: getEmployeeFreePct(emp, activeAllocations),
          });
        }
      });

      const experts = matched.filter((p) => p.level >= 3);
      const available = matched
        .filter((p) => p.freePct > 0)
        .sort((a, b) => b.freePct - a.freePct);

      let gapStatus = 'Healthy';
      if (matched.length <= 1 && available.length === 0) {
        gapStatus = 'Critical Gap';
      } else if (available.length === 0 || experts.length === 0) {
        gapStatus = 'Gap';
      }

      return {
        id: domain,
        skill: domain,
        totalPeople: matched.length,
        expertLevel3: experts.length,
        expertNames: experts.map((e) => (e.designation ? `${e.name} (${e.designation})` : e.name)),
        freePeople: available.length,
        availableNames: available.map((a) => `${a.name} — ${a.freePct}% free`),
        gapStatus,
      };
    });
  }, [employees, allocations]);

  const countPillSx = (hasItems, tone = 'default') => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 34,
    px: 1.25,
    py: 0.35,
    borderRadius: 1.5,
    fontWeight: 600,
    fontSize: 13,
    cursor: 'help',
    border: '1px dashed',
    borderColor: hasItems
      ? tone === 'success'
        ? isDark
          ? 'rgba(52, 211, 153, 0.45)'
          : 'rgba(16, 185, 129, 0.45)'
        : isDark
          ? 'rgba(251, 146, 60, 0.45)'
          : 'rgba(251, 102, 0, 0.4)'
      : isDark
        ? 'rgba(148, 163, 184, 0.28)'
        : 'rgba(148, 163, 184, 0.45)',
    color: hasItems
      ? tone === 'success'
        ? isDark
          ? '#6EE7B7'
          : '#047857'
        : isDark
          ? '#FDBA74'
          : '#C2410C'
      : 'text.secondary',
    backgroundColor: hasItems
      ? tone === 'success'
        ? isDark
          ? 'rgba(16, 185, 129, 0.12)'
          : 'rgba(16, 185, 129, 0.08)'
        : isDark
          ? 'rgba(251, 102, 0, 0.12)'
          : 'rgba(251, 102, 0, 0.07)'
      : 'transparent',
    transition: 'background-color 0.15s ease',
    '&:hover': {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
    },
  });

  const columns = [
    { field: 'skill', headerName: 'Technology Domain', minWidth: 160 },
    { field: 'totalPeople', headerName: 'Total Headcount', minWidth: 130, align: 'center' },
    {
      field: 'expertLevel3',
      headerName: 'Level 3 (Experts)',
      minWidth: 140,
      align: 'center',
      renderCell: (row) => (
        <HoverListTooltip
          title={`${row.skill} — Level 3 Experts`}
          items={row.expertNames}
          emptyText="No Level 3 experts in this skill"
        >
          <Box component="span" sx={countPillSx(row.expertLevel3 > 0)}>
            {row.expertLevel3}
          </Box>
        </HoverListTooltip>
      ),
    },
    {
      field: 'freePeople',
      headerName: 'Available Now',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => (
        <HoverListTooltip
          title={`${row.skill} — Available Now`}
          items={row.availableNames}
          emptyText="No resources currently available"
        >
          <Box component="span" sx={countPillSx(row.freePeople > 0, 'success')}>
            {row.freePeople}
          </Box>
        </HoverListTooltip>
      ),
    },
    {
      field: 'gapStatus',
      headerName: 'Bench Coverage',
      minWidth: 140,
      renderCell: (row) => (
        <StatusChip
          label={row.gapStatus}
          tone={row.gapStatus === 'Healthy' ? 'success' : row.gapStatus === 'Gap' ? 'warning' : 'danger'}
        />
      ),
    },
  ];

  return (
    <Box>
      <SectionCard title="Enterprise Skill Distribution & Expertise" sx={{ mb: 3 }}>
        <Box sx={{ width: '100%', height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={coverageData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#334155' : '#E5E7EB'} />
              <XAxis dataKey="skill" tick={{ fill: theme.palette.text.secondary, fontSize: 11 }} />
              <YAxis tick={{ fill: theme.palette.text.secondary, fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E5E7EB',
                  borderRadius: 8,
                }}
              />
              <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: 12, fontSize: 12 }} />
              <Bar dataKey="totalPeople" name="Total People" fill="#FB6600" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expertLevel3" name="Level 3 Experts" fill="#FDBA74" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </SectionCard>

      <SectionCard
        title="Skill Allocation Matrix"
        subtitle="Hover over Level 3 (Experts) or Available Now numbers to see employee names"
        noPadding
      >
        <DataTable columns={columns} rows={coverageData} />
      </SectionCard>
    </Box>
  );
}

export default SkillCoverageTab;

