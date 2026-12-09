import React, { useMemo, useState, useEffect } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Alert from '@mui/material/Alert';
import { useTheme } from '@mui/material/styles';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common/SectionCard';
import { StatusChip } from '../../../components/common/StatusChip';
import { formatDate } from '../../../utils/dates';
import { formatClockHours, parseClockHoursToDecimal } from '../../../utils/timesheetAutoFill';

const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function ClockHourInput({ value, disabled, onCommit, theme, isDark }) {
  const formatted = formatClockHours(value, { zeroAsZero: true });
  const [text, setText] = useState(formatted);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatClockHours(value, { zeroAsZero: true }));
    }
  }, [value, focused]);

  const commitValue = (raw) => {
    const parsed = parseClockHoursToDecimal(raw);
    if (parsed === null) {
      setText(formatClockHours(value, { zeroAsZero: true }));
      return;
    }
    onCommit && onCommit(parsed);
    setText(formatClockHours(parsed, { zeroAsZero: true }));
  };

  return (
    <Box
      component="input"
      type="text"
      inputMode="decimal"
      placeholder="0.00"
      disabled={disabled}
      value={text}
      onFocus={() => {
        setFocused(true);
        if (text === '0') setText('');
      }}
      onChange={(e) => {
        const next = e.target.value;
        if (/^\d{0,2}([.:]\d{0,2})?$/.test(next)) {
          setText(next);
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitValue(text);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      sx={{
        width: 62,
        height: 34,
        textAlign: 'center',
        fontSize: '0.875rem',
        fontWeight: 600,
        fontFamily: 'inherit',
        borderRadius: '8px',
        border: `1px solid ${theme.palette.divider}`,
        backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
        color: theme.palette.text.primary,
        outline: 'none',
        '&:focus': {
          borderColor: theme.palette.primary.main,
          boxShadow: '0 0 0 2px rgba(251, 102, 0, 0.16)',
        },
        '&:disabled': {
          opacity: 0.65,
          cursor: 'not-allowed',
        },
      }}
    />
  );
}

export function TimesheetTab({
  weekStart = '2026-11-30',
  rows = [],
  weekStatus = 'draft',
  onHourChange,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const days = useMemo(() => {
    const start = dayjs(weekStart);
    return DAY_LABELS.map((dayName, idx) => {
      const dateObj = start.add(idx, 'day');
      return {
        dayName,
        dateLabel: dateObj.format('D MMM'),
      };
    });
  }, [weekStart]);

  const dailyTotals = useMemo(
    () =>
      DAY_LABELS.map((_, dayIdx) =>
        rows.reduce((sum, row) => sum + Number(row.hours?.[dayIdx] || 0), 0)
      ),
    [rows]
  );

  const weeklyTotal = useMemo(
    () => dailyTotals.reduce((sum, val) => sum + val, 0),
    [dailyTotals]
  );

  const isLocked = weekStatus === 'submitted' || weekStatus === 'approved';
  const hasAutoFilledRows = rows.some((r) => r.autoFilled);

  return (
    <Box>
      <SectionCard
        title="Weekly Timesheet Matrix"
        subtitle="Clock format HH.MM (e.g. 2.30 = 2h 30m, 2.15 = 2h 15m). Auto-filled from active allocations excluding weekends & approved leave."
        noPadding
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {hasAutoFilledRows && (
              <Chip label="Auto-Filled from Allocations" size="small" color="info" variant="outlined" />
            )}
            {weekStatus !== 'draft' && <StatusChip status={weekStatus} />}
          </Box>
        }
      >
        {weekStatus === 'returned' && (
          <Alert severity="error" sx={{ m: 2.5, borderRadius: 2 }}>
            <strong>Manager Note:</strong> Please verify hours logged on Thursday. Deliverable scope was revised.
          </Alert>
        )}

        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: 780 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 230 }}>PROJECT / TASK</TableCell>
                {days.map((d) => (
                  <TableCell key={d.dayName} align="center" sx={{ minWidth: 78 }}>
                    <Typography variant="caption" fontWeight={700} display="block" sx={{ lineHeight: 1.2 }}>
                      {d.dayName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.7rem' }}>
                      {d.dateLabel}
                    </Typography>
                  </TableCell>
                ))}
                <TableCell align="center" sx={{ minWidth: 96, fontWeight: 700 }}>
                  TOTAL
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => {
                const rowTotal = (row.hours || []).reduce((sum, h) => sum + Number(h || 0), 0);
                return (
                  <TableRow key={row.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700}>
                        {row.project}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {row.task}
                      </Typography>
                      {row.fromDate && (
                        <Typography variant="caption" color="primary" sx={{ fontSize: '0.7rem', fontWeight: 600 }}>
                          {formatDate(row.fromDate)} → {row.effectiveEndDate ? formatDate(row.effectiveEndDate) : 'Ongoing'}
                          {row.isReleased ? ' (Released)' : ''}
                        </Typography>
                      )}
                    </TableCell>

                    {days.map((_, hIdx) => {
                      const val = row.hours?.[hIdx] ?? 0;
                      return (
                        <TableCell key={hIdx} align="center" sx={{ px: 1 }}>
                          <ClockHourInput
                            value={val}
                            disabled={isLocked}
                            theme={theme}
                            isDark={isDark}
                            onCommit={(decimalVal) => onHourChange && onHourChange(row.id, hIdx, decimalVal)}
                          />
                        </TableCell>
                      );
                    })}

                    <TableCell align="center">
                      <Typography variant="body2" fontWeight={700}>
                        {formatClockHours(rowTotal)}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}

              {/* Summary Row */}
              <TableRow
                sx={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.015)',
                  '&:last-child td, &:last-child th': { border: 0 },
                }}
              >
                <TableCell>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Total
                  </Typography>
                </TableCell>
                {dailyTotals.map((tot, idx) => (
                  <TableCell key={idx} align="center">
                    <Typography variant="body2" fontWeight={700}>
                      {formatClockHours(tot)}
                    </Typography>
                  </TableCell>
                ))}
                <TableCell
                  align="center"
                  sx={{
                    backgroundColor: isDark ? 'rgba(251, 102, 0, 0.16)' : '#FFF1E6',
                  }}
                >
                  <Typography
                    variant="subtitle2"
                    fontWeight={800}
                    sx={{ color: isDark ? '#FDBA74' : '#C2410C', whiteSpace: 'nowrap' }}
                  >
                    {formatClockHours(weeklyTotal)} hrs
                  </Typography>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>
    </Box>
  );
}

export default TimesheetTab;

