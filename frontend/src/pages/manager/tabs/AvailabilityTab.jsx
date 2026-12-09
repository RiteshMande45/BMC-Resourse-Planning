import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import { useTheme } from '@mui/material/styles';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { LoadingState } from '../../../components/common/LoadingState';
import {
  plannedHours,
  projectUtilisationPercent,
  totalAllocationPercent,
  freeCapacityPercent,
  availableHoursWeek,
  isOverallocated,
} from '../../../utils/calculations';

export function AvailabilityTab({
  availabilityData = {},
  employees = [],
  allocations = [],
  timesheets = [],
  loading = false,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  // Feature 7: Calculate cross-project allocation, planned hours, utilisation & capacity
  const projectRows = employees.flatMap((emp) => {
    const empId = emp.id || emp.employeeId || emp.employee_id;
    const empAllocs = (allocations || []).filter(
      (a) => (a.employeeId || a.employee_id) === empId && a.status !== 'RELEASED'
    );

    const availHrs = availableHoursWeek(emp.weeklyHours || 40, emp.approvedLeaveHours || 0);
    const totalAlloc = totalAllocationPercent(empAllocs);
    const freeCap = freeCapacityPercent(totalAlloc);

    // Sum approved timesheet hours
    const empTimesheets = (timesheets || []).filter(
      (ts) => (ts.employeeId || ts.employee_id) === empId
    );
    let totalApprovedHrs = 0;
    empTimesheets.forEach((ts) => {
      const isApproved = String(ts.status || '').toLowerCase() === 'approved';
      if (isApproved) {
        totalApprovedHrs += Number(ts.totalHours || ts.total_hours || ts.hours || 0);
      }
    });

    if (empAllocs.length === 0) {
      return [
        {
          id: `${empId}-bench`,
          employeeId: empId,
          employeeName: emp.name,
          designation: emp.designation,
          projectName: 'On Bench / Unassigned',
          percent: 0,
          availableHours: availHrs,
          plannedHours: 0,
          approvedHours: 0,
          utilisationPercent: 0,
          totalAllocationPercent: 0,
          freeCapacityPercent: 100,
          isOver: false,
        },
      ];
    }

    return empAllocs.map((alloc) => {
      const pAlloc = Number(alloc.percent || 0);
      const planHrs = plannedHours(availHrs, pAlloc);
      const projApproved = totalApprovedHrs > 0
        ? Number(((totalApprovedHrs * (pAlloc / Math.max(1, totalAlloc)))).toFixed(1))
        : planHrs;
      const pUtil = projectUtilisationPercent(projApproved, planHrs);

      return {
        id: `${empId}-${alloc.id}`,
        employeeId: empId,
        employeeName: emp.name,
        designation: emp.designation,
        projectName: alloc.projectName || alloc.project_name || 'Assigned Project',
        percent: pAlloc,
        availableHours: availHrs,
        plannedHours: planHrs,
        approvedHours: projApproved,
        utilisationPercent: pUtil,
        totalAllocationPercent: totalAlloc,
        freeCapacityPercent: freeCap,
        isOver: isOverallocated(totalAlloc, pUtil),
      };
    });
  });

  const projectColumns = [
    {
      field: 'employeeName',
      headerName: 'Employee',
      minWidth: 160,
      renderCell: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {row.employeeName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.designation}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'projectName',
      headerName: 'Project Name',
      minWidth: 160,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.projectName}
        </Typography>
      ),
    },
    {
      field: 'percent',
      headerName: 'Project Allocation %',
      minWidth: 150,
      align: 'center',
      renderCell: (row) => `${row.percent}%`,
    },
    {
      field: 'plannedHours',
      headerName: 'Planned Hours',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => `${row.plannedHours}h`,
    },
    {
      field: 'approvedHours',
      headerName: 'Approved Hours',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => `${row.approvedHours}h`,
    },
    {
      field: 'utilisationPercent',
      headerName: 'Project Utilisation %',
      minWidth: 160,
      align: 'center',
      renderCell: (row) => {
        const isHigh = row.utilisationPercent > 100;
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75 }}>
            <Typography variant="body2" fontWeight={600} color={isHigh ? 'error.main' : 'inherit'}>
              {row.utilisationPercent}%
            </Typography>
            {isHigh && (
              <Chip label=">100%" size="small" color="error" sx={{ height: 18, fontSize: '0.625rem', fontWeight: 700 }} />
            )}
          </Box>
        );
      },
    },
    {
      field: 'totalAllocationPercent',
      headerName: 'Total Allocation %',
      minWidth: 150,
      align: 'center',
      renderCell: (row) => {
        const isOver = row.totalAllocationPercent > 100;
        return (
          <Chip
            label={`${row.totalAllocationPercent}%`}
            size="small"
            color={isOver ? 'error' : row.totalAllocationPercent === 100 ? 'primary' : 'default'}
            sx={{ fontWeight: 600 }}
          />
        );
      },
    },
    {
      field: 'freeCapacityPercent',
      headerName: 'Free Capacity',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => (
        <StatusChip
          label={`${row.freeCapacityPercent}% Free`}
          tone={row.freeCapacityPercent >= 40 ? 'success' : row.freeCapacityPercent > 0 ? 'warning' : 'danger'}
        />
      ),
    },
  ];

  if (loading) {
    return <LoadingState message="Calculating week-by-week availability..." />;
  }

  const {
    weekLabels = ['W1', 'W2', 'W3', 'W4', 'W1', 'W2', 'W3', 'W4'],
    monthGroups = [
      { label: 'Month 1', span: 4 },
      { label: 'Month 2', span: 4 },
    ],
    people = [],
  } = availabilityData;

  const getCellStyles = (pct, hasLeave) => {
    if (hasLeave) {
      return {
        bg: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
        color: isDark ? '#FCA5A5' : '#991B1B',
        label: 'Leave',
      };
    }
    if (pct > 100) {
      return {
        bg: isDark ? 'rgba(220, 38, 38, 0.35)' : '#FEE2E2',
        color: '#DC2626',
        label: `${pct}%`,
      };
    }
    if (pct === 100) {
      return {
        bg: '#FB6600',
        color: '#FFFFFF',
        label: '100%',
      };
    }
    if (pct >= 61) {
      return {
        bg: isDark ? 'rgba(245, 158, 11, 0.25)' : '#FEF3C7',
        color: isDark ? '#FDE047' : '#92400E',
        label: `${pct}%`,
      };
    }
    return {
      bg: isDark ? 'rgba(34, 197, 94, 0.2)' : '#DCFCE7',
      color: isDark ? '#86EFAC' : '#166534',
      label: `${pct}%`,
    };
  };

  return (
    <Box>
      <SectionCard
        title="Team Availability Matrix (Next 8 Weeks)"
      subtitle="Week-by-week booked capacity. Cells indicate planned load and approved/applied leave."
      noPadding
    >
      <Box sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="caption" fontWeight={700}>LEGEND:</Typography>
        <Chip label="≤ 60% Light Load" size="small" sx={{ bgcolor: '#DCFCE7', color: '#166534' }} />
        <Chip label="61–99% Moderate" size="small" sx={{ bgcolor: '#FEF3C7', color: '#92400E' }} />
        <Chip label="100% Fully Booked" size="small" sx={{ bgcolor: '#FB6600', color: '#FFFFFF' }} />
        <Chip label="> 100% Over-allocated" size="small" sx={{ bgcolor: '#FEE2E2', color: '#DC2626' }} />
        <Chip label="Leave (Approved/Applied)" size="small" variant="outlined" color="error" />
      </Box>

      <TableContainer sx={{ overflowX: 'auto' }}>
        <Table sx={{ minWidth: 800 }}>
          <TableHead>
            {monthGroups?.length > 0 && (
              <TableRow>
                <TableCell sx={{ minWidth: 180, borderBottom: 'none', pb: 0.5 }} />
                {monthGroups.map((mg, mIdx) => (
                  <TableCell
                    key={mIdx}
                    colSpan={mg.span}
                    align="center"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      color: 'primary.main',
                      borderBottom: `1px solid ${theme.palette.divider}`,
                      py: 0.75,
                    }}
                  >
                    {mg.label}
                  </TableCell>
                ))}
              </TableRow>
            )}
            <TableRow>
              <TableCell sx={{ minWidth: 180 }}>PERSON</TableCell>
              {weekLabels.map((w, idx) => (
                <TableCell key={idx} align="center" sx={{ minWidth: 85 }}>
                  {w}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {people.map((person, idx) => (
              <TableRow key={idx} hover>
                <TableCell>
                  <Typography variant="body2" fontWeight={600}>
                    {person.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {person.designation}
                  </Typography>
                </TableCell>
                {person.weeks.map((pct, weekIdx) => {
                  const hasLeave = person.leaveWeek === weekIdx;
                  const style = getCellStyles(pct, hasLeave);
                  return (
                    <TableCell key={weekIdx} align="center" sx={{ p: 1 }}>
                      <Tooltip
                        title={
                          hasLeave
                            ? `${person.name} on approved leave during ${weekLabels[weekIdx]}`
                            : `${pct}% booked load on ${weekLabels[weekIdx]}`
                        }
                      >
                        <Box
                          sx={{
                            backgroundColor: style.bg,
                            color: style.color,
                            fontWeight: 700,
                            fontSize: '0.75rem',
                            py: 0.75,
                            px: 1,
                            borderRadius: 1.5,
                            display: 'inline-block',
                            minWidth: 54,
                            textAlign: 'center',
                          }}
                        >
                          {style.label}
                        </Box>
                      </Tooltip>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>

    {/* Feature 7: Employee availability and project utilisation across projects */}
    <SectionCard
      title="Employee Project Availability & Utilisation Across Projects"
      subtitle="For each employee: project allocation %, planned hours (available × allocation %), project utilisation (approved ÷ planned hours), and free capacity."
      noPadding
      sx={{ mt: 3 }}
    >
      <DataTable
        columns={projectColumns}
        rows={projectRows}
        getRowId={(r) => r.id}
        loading={loading}
      />
    </SectionCard>
  </Box>
  );
}

export default AvailabilityTab;

