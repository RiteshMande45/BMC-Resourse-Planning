import { describe, it, expect } from 'vitest';
import {
  buildAutoFilledWeekRows,
  formatClockHours,
  parseClockHoursToDecimal,
} from './timesheetAutoFill';

describe('buildAutoFilledWeekRows', () => {
  it('auto-fills Mon-Fri hours from allocation percent within start/end dates and zeroes Sat-Sun', () => {
    const rows = buildAutoFilledWeekRows({
      weekStart: '2026-11-30',
      allocations: [
        {
          id: 'alloc-1',
          projectId: 'proj-1',
          projectName: 'BMC Control-M',
          percent: 60,
          fromDate: '2026-04-01',
          toDate: '2027-03-31',
        },
        {
          id: 'alloc-2',
          projectId: 'proj-3',
          projectName: 'ElliotAI',
          percent: 40,
          fromDate: '2026-01-01',
          toDate: '2027-06-30',
        },
      ],
      tasks: [{ projectId: 'proj-1', title: 'Write API tests', status: 'in_progress' }],
      leaves: [],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0].hours).toEqual([4.8, 4.8, 4.8, 4.8, 4.8, 0, 0]);
    expect(rows[1].hours).toEqual([3.2, 3.2, 3.2, 3.2, 3.2, 0, 0]);
  });

  it('stops auto-filling after releasedDate and skips approved leave days', () => {
    const rows = buildAutoFilledWeekRows({
      weekStart: '2026-11-30',
      allocations: [
        {
          id: 'alloc-rel',
          projectId: 'proj-1',
          projectName: 'BMC Control-M',
          percent: 50,
          fromDate: '2026-12-01', // Tuesday start
          toDate: '2027-03-31',
          releasedDate: '2026-12-03', // Released Thursday
        },
      ],
      tasks: [],
      leaves: [{ status: 'approved', fromDate: '2026-12-02', toDate: '2026-12-02' }], // Wednesday leave
    });

    expect(rows).toHaveLength(1);
    // Mon (before start)=0, Tue=4, Wed (leave)=0, Thu (releasedDate inclusive)=4, Fri (after release)=0, Sat=0, Sun=0
    expect(rows[0].hours).toEqual([0, 4, 0, 4, 0, 0, 0]);
  });

  it('converts between decimal hours and clock HH.MM format cleanly', () => {
    expect(formatClockHours(4.8)).toBe('4.48');
    expect(formatClockHours(3.2)).toBe('3.12');
    expect(formatClockHours(2.5)).toBe('2.30');
    expect(formatClockHours(2.25)).toBe('2.15');
    expect(formatClockHours(8)).toBe('8.00');
    expect(formatClockHours(0, { zeroAsZero: true })).toBe('0');

    expect(parseClockHoursToDecimal('2.30')).toBe(2.5);
    expect(parseClockHoursToDecimal('2.15')).toBe(2.25);
    expect(parseClockHoursToDecimal('4.48')).toBe(4.8);
    expect(parseClockHoursToDecimal('3.12')).toBe(3.2);
    expect(formatClockHours(parseClockHoursToDecimal('2.30') + parseClockHoursToDecimal('2.45'))).toBe('5.15');
  });
});
