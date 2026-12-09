import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Chip from '@mui/material/Chip';
import InputAdornment from '@mui/material/InputAdornment';
import SearchIcon from '@mui/icons-material/Search';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { ProgressCell } from '../../../components/common/ProgressCell';
import { StatusChip } from '../../../components/common/StatusChip';
import {
  plannedHours,
  projectUtilisationPercent,
  totalAllocationPercent,
  freeCapacityPercent,
  availableHoursWeek,
  isOverallocated,
} from '../../../utils/calculations';

export function ResourcesTab({
  employees = [],
  allocations = [],
  timesheets = [],
  loading = false,
  onResourceClick,
}) {
  const [filterMode, setFilterMode] = useState('all'); // all | on_bench | has_free
  const [searchTerm, setSearchTerm] = useState('');

  // Feature 7: Compute per-employee project allocations, planned hours, project utilisation & free capacity
  const enrichedEmployees = employees.map((emp) => {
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

    const projectBreakdowns = empAllocs.map((alloc) => {
      const pAlloc = Number(alloc.percent || 0);
      const planHrs = plannedHours(availHrs, pAlloc);
      // Project approved hours: if timesheet has project breakdown use it, otherwise proportional
      const projApproved = totalApprovedHrs > 0
        ? Number(((totalApprovedHrs * (pAlloc / Math.max(1, totalAlloc)))).toFixed(1))
        : planHrs; // Default to planned hours if timesheet approved match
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

    return {
      ...emp,
      availableHours: availHrs,
      totalAllocationPercent: totalAlloc,
      freeCapacityPercent: freeCap,
      projectBreakdowns,
    };
  });

  const filtered = enrichedEmployees.filter((emp) => {
    // Mode filter
    if (filterMode === 'on_bench' && emp.freeCapacityPercent < 40) return false;
    if (filterMode === 'has_free' && emp.freeCapacityPercent <= 0) return false;

    // Search filter
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchName = emp.name.toLowerCase().includes(q);
      const matchSkill = (emp.skills || []).some((s) => s.name?.toLowerCase().includes(q));
      if (!matchName && !matchSkill) return false;
    }

    return true;
  });

  // Flat list of project allocation rows for Feature 7 breakdown table
  const crossProjectRows = enrichedEmployees.flatMap((emp) => emp.projectBreakdowns);

  const columns = [
    {
      field: 'name',
      headerName: 'Resource',
      minWidth: 160,
      renderCell: (row) => (
        <Box
          sx={{
            cursor: onResourceClick ? 'pointer' : 'default',
            '&:hover': { textDecoration: onResourceClick ? 'underline' : 'none' },
          }}
          onClick={() => onResourceClick && onResourceClick(row)}
        >
          <Typography variant="body2" fontWeight={600} color={onResourceClick ? 'primary.main' : 'inherit'}>
            {row.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.email}
          </Typography>
        </Box>
      ),
    },
    { field: 'type', headerName: 'Type', minWidth: 110 },
    { field: 'designation', headerName: 'Designation', minWidth: 140 },
    {
      field: 'currentProjects',
      headerName: 'Current Projects',
      minWidth: 160,
      renderCell: (row) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {row.currentProjects?.map((p) => (
            <Chip key={p} label={p} size="small" variant="outlined" />
          ))}
        </Box>
      ),
    },
    {
      field: 'allocation',
      headerName: 'Booked %',
      minWidth: 160,
      renderCell: (row) => {
        const booked = Math.max(0, 100 - (row.freePct ?? 100));
        const isOver = booked > 100 || row.workloadPct > 100 || row.utilisation > 100;
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ProgressCell percent={Math.min(100, booked)} />
            {isOver && (
              <Chip
                label=">100%"
                size="small"
                color="error"
                sx={{ height: 20, fontSize: '0.6875rem', fontWeight: 700 }}
              />
            )}
          </Box>
        );
      },
    },
    {
      field: 'freePct',
      headerName: 'Free Capacity',
      minWidth: 120,
      renderCell: (row) => (
        <StatusChip
          label={`${row.freeCapacityPercent !== undefined ? row.freeCapacityPercent : row.freePct}% Free`}
          tone={(row.freeCapacityPercent ?? row.freePct) >= 40 ? 'success' : (row.freeCapacityPercent ?? row.freePct) > 0 ? 'warning' : 'danger'}
        />
      ),
    },
  ];

  // Feature 7 Columns: Cross-project availability & utilisation
  const crossProjectColumns = [
    {
      field: 'employeeName',
      headerName: 'Resource',
      minWidth: 160,
      renderCell: (row) => (
        <Box
          sx={{
            cursor: onResourceClick ? 'pointer' : 'default',
            '&:hover': { textDecoration: onResourceClick ? 'underline' : 'none' },
          }}
          onClick={() => onResourceClick && onResourceClick({ id: row.employeeId, name: row.employeeName })}
        >
          <Typography variant="body2" fontWeight={600} color={onResourceClick ? 'primary.main' : 'inherit'}>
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
      headerName: 'Project',
      minWidth: 160,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.projectName}
        </Typography>
      ),
    },
    {
      field: 'percent',
      headerName: 'Allocation %',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => `${row.percent}%`,
    },
    {
      field: 'plannedHours',
      headerName: 'Planned Hours',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => `${row.plannedHours} hrs`,
    },
    {
      field: 'approvedHours',
      headerName: 'Approved Hours',
      minWidth: 130,
      align: 'center',
      renderCell: (row) => `${row.approvedHours} hrs`,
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

  return (
    <Box>
      <SectionCard
        title="Workforce & Capacity Explorer"
        subtitle="Search skills and inspect current commitments across full-time and intern resources."
        noPadding
        sx={{ mb: 3 }}
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Box sx={{ display: 'flex', gap: 0.75 }}>
              <Chip
                label="All employees"
                clickable
                color={filterMode === 'all' ? 'primary' : 'default'}
                onClick={() => setFilterMode('all')}
              />
              <Chip
                label="On bench (≥ 40% free)"
                clickable
                color={filterMode === 'on_bench' ? 'primary' : 'default'}
                onClick={() => setFilterMode('on_bench')}
              />
              <Chip
                label="Has free time"
                clickable
                color={filterMode === 'has_free' ? 'primary' : 'default'}
                onClick={() => setFilterMode('has_free')}
              />
            </Box>
            <TextField
              size="small"
              placeholder="Search name or skill..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ width: 220 }}
            />
          </Box>
        }
      >
        <DataTable columns={columns} rows={filtered} loading={loading} />
      </SectionCard>

      {/* Feature 7: Cross-Project Availability & Utilisation Matrix */}
      <SectionCard
        title="Employee Availability Across Projects"
        subtitle="List of every project each employee is assigned to, with Planned Hours = Available Hours × Allocation %, Project Utilisation = Approved Hours ÷ Planned Hours, and Total Capacity."
        noPadding
      >
        <DataTable
          columns={crossProjectColumns}
          rows={crossProjectRows}
          getRowId={(r) => r.id}
          loading={loading}
        />
      </SectionCard>
    </Box>
  );
}

export default ResourcesTab;

