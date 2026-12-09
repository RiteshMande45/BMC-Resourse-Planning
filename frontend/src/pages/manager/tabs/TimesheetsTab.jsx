import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { NoteDialog } from '../../../components/common/NoteDialog';
import { formatDate } from '../../../utils/dates';
import { formatClockHours } from '../../../utils/timesheetAutoFill';
import { approveTimesheet, returnTimesheet } from '../../../api/services/timesheetService';
import { useNotification } from '../../../context/NotificationContext';

export function TimesheetsTab({ weeks = [], timeEntries = [], loading = false, onRefresh }) {
  const { showNotification } = useNotification();
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [selectedWeekRow, setSelectedWeekRow] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedWeekStart, setSelectedWeekStart] = useState('all');

  // Combine submitted weeks with calculated hours from employee work entries
  const calculatedRows = useMemo(() => {
    return (weeks || []).map((w) => {
      const start = dayjs(w.weekStart);
      const end = start.add(6, 'day');
      const entriesInWeek = (timeEntries || []).filter((e) => {
        if (w.employeeId && e.employeeId && e.employeeId !== w.employeeId) return false;
        const d = dayjs(e.workDate);
        return !d.isBefore(start, 'day') && !d.isAfter(end, 'day');
      });
      const workedFromEntries = entriesInWeek.reduce((sum, e) => sum + Number(e.hours || 0), 0);
      const hoursWorked =
        workedFromEntries > 0
          ? Math.max(Number(w.hoursLogged || 0), workedFromEntries)
          : Number(w.hoursLogged || 0);

      return {
        ...w,
        hoursWorked,
        monthKey: start.isValid() ? start.format('YYYY-MM') : 'other',
        monthLabel: start.isValid() ? start.format('MMM YYYY') : 'Other',
        weekRangeLabel: start.isValid()
          ? `${start.format('D MMM')} – ${end.format('D MMM YYYY')}`
          : w.weekStart,
      };
    });
  }, [weeks, timeEntries]);

  // Month options derived from employee work weeks
  const monthOptions = useMemo(() => {
    const map = new Map();
    calculatedRows.forEach((r) => {
      if (!map.has(r.monthKey)) {
        map.set(r.monthKey, r.monthLabel);
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, label]) => ({ key, label }));
  }, [calculatedRows]);

  // Week options scoped to the selected month
  const weekOptions = useMemo(() => {
    const rowsInMonth =
      selectedMonth === 'all'
        ? calculatedRows
        : calculatedRows.filter((r) => r.monthKey === selectedMonth);
    const map = new Map();
    rowsInMonth.forEach((r) => {
      if (!map.has(r.weekStart)) {
        map.set(r.weekStart, r.weekRangeLabel);
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([weekStart, label]) => ({ weekStart, label }));
  }, [calculatedRows, selectedMonth]);

  const filteredRows = useMemo(() => {
    return calculatedRows.filter((r) => {
      if (selectedMonth !== 'all' && r.monthKey !== selectedMonth) return false;
      if (selectedWeekStart !== 'all' && r.weekStart !== selectedWeekStart) return false;
      return true;
    });
  }, [calculatedRows, selectedMonth, selectedWeekStart]);

  const handleMonthChange = (nextMonth) => {
    setSelectedMonth(nextMonth);
    setSelectedWeekStart('all');
  };

  const handleApprove = async (weekId) => {
    try {
      await approveTimesheet(weekId);
      showNotification('Timesheet approved', 'success');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleOpenReturn = (week) => {
    setSelectedWeekRow(week);
    setReturnDialogOpen(true);
  };

  const handleConfirmReturn = async (note) => {
    if (!selectedWeekRow) return;
    try {
      await returnTimesheet(selectedWeekRow.id, note);
      showNotification('Timesheet returned to employee with note', 'warning');
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const columns = [
    {
      field: 'employeeName',
      headerName: 'Employee',
      minWidth: 160,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.employeeName}
        </Typography>
      ),
    },
    {
      field: 'weekStart',
      headerName: 'Week Commencing',
      minWidth: 160,
      renderCell: (row) => row.weekRangeLabel || formatDate(row.weekStart),
    },
    {
      field: 'hoursWorked',
      headerName: 'Hours',
      minWidth: 120,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={700}>
          {formatClockHours(row.hoursWorked)} hrs
        </Typography>
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 120,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
    {
      field: 'actions',
      headerName: 'Actions',
      minWidth: 180,
      renderCell: (row) => (
        <Box sx={{ display: 'flex', gap: 1 }}>
          {row.status === 'submitted' && (
            <>
              <Button
                variant="contained"
                size="small"
                onClick={() => handleApprove(row.id)}
                sx={{ fontSize: '0.75rem', py: 0.5 }}
              >
                Approve
              </Button>
              <Button
                variant="outlined"
                color="error"
                size="small"
                onClick={() => handleOpenReturn(row)}
                sx={{ fontSize: '0.75rem', py: 0.5 }}
              >
                Return
              </Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <SectionCard
      title="Timesheet Approvals"
      subtitle="Hours calculated from employee task logs & weekly submissions. Filter by month and week."
      noPadding
      actions={
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
          <TextField
            select
            size="small"
            label="Month"
            value={selectedMonth}
            onChange={(e) => handleMonthChange(e.target.value)}
            sx={{ minWidth: 145 }}
          >
            <MenuItem value="all">All Months</MenuItem>
            {monthOptions.map((m) => (
              <MenuItem key={m.key} value={m.key}>
                {m.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Week"
            value={selectedWeekStart}
            onChange={(e) => setSelectedWeekStart(e.target.value)}
            sx={{ minWidth: 195 }}
          >
            <MenuItem value="all">All Weeks</MenuItem>
            {weekOptions.map((w) => (
              <MenuItem key={w.weekStart} value={w.weekStart}>
                {w.label}
              </MenuItem>
            ))}
          </TextField>

          <Button
            variant="outlined"
            size="small"
            onClick={() => showNotification('Reminders sent to all pending employees', 'info')}
          >
            Send Reminder
          </Button>
        </Box>
      }
    >
      <DataTable columns={columns} rows={filteredRows} loading={loading} />

      {/* Return Timesheet Dialog with mandatory note */}
      <NoteDialog
        open={returnDialogOpen}
        title="Return Timesheet for Correction"
        prompt={`Specify what needs correction in ${selectedWeekRow?.employeeName}'s timesheet for week ${formatDate(selectedWeekRow?.weekStart)}:`}
        placeholder="e.g. Hours on task #3 exceed allocated scope without explanation..."
        minLength={5}
        confirmLabel="Return Timesheet"
        confirmColor="error"
        onClose={() => setReturnDialogOpen(false)}
        onSubmit={handleConfirmReturn}
      />
    </SectionCard>
  );
}

export default TimesheetsTab;

