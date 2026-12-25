const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  countWorkingDays,
  calculateTaskLoad,
  calculatePeriodAllocation,
  calculateMultiWeekAllocation,
  checkAllocationRule,
} = require('../src/services/allocationCalculatorService');

describe('Resource Percentage Allocation Across Multiple Projects', () => {
  // Worked Example from Section 4 (22 working days month: Nov 2 – Dec 1, 2026 = 22 Mon-Fri days)
  // Week 1: 2026-11-02..2026-11-06 (5 working days)
  // Week 2: 2026-11-09..2026-11-13 (5 working days)
  // Weeks 1-2: 2026-11-02..2026-11-13 (10 working days)
  const monthTasks = [
    { id: 'tA', projectName: 'Project A', startDate: '2026-11-02', endDate: '2026-12-01', estimatedHours: 8 },
    { id: 'tB', projectName: 'Project B', startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 },
    { id: 'tC', projectName: 'Project C', startDate: '2026-11-02', endDate: '2026-11-13', estimatedHours: 20 },
  ];

  it('computes daily load and task % accurately (Section 4.1)', () => {
    assert.equal(countWorkingDays('2026-11-02', '2026-12-01'), 22);
    assert.equal(countWorkingDays('2026-11-02', '2026-11-06'), 5);
    assert.equal(countWorkingDays('2026-11-02', '2026-11-13'), 10);

    const loadA = calculateTaskLoad(monthTasks[0]);
    assert.equal(loadA.workingDays, 22);
    assert.equal(loadA.dailyLoadHours, 0.36);
    assert.equal(loadA.taskPercent, 4.55);

    const loadB = calculateTaskLoad(monthTasks[1]);
    assert.equal(loadB.workingDays, 5);
    assert.equal(loadB.dailyLoadHours, 1.6);
    assert.equal(loadB.taskPercent, 20);

    const loadC = calculateTaskLoad(monthTasks[2]);
    assert.equal(loadC.workingDays, 10);
    assert.equal(loadC.dailyLoadHours, 2);
    assert.equal(loadC.taskPercent, 25);
  });

  it('computes weekly multi-project allocation accurately (Section 4.2)', () => {
    const weeks = calculateMultiWeekAllocation({
      tasks: monthTasks,
      startDate: '2026-11-02',
      weeks: 4,
    });

    // Week 1: 1.818 + 8 + 10 = 19.82h -> 49.55%, free 20.18h
    assert.equal(weeks[0].totalHours, 19.82);
    assert.equal(weeks[0].totalPercent, 49.55);
    assert.equal(weeks[0].freeHours, 20.18);
    assert.equal(weeks[0].status, 'under_allocated');

    // Week 2: 1.818 + 10 = 11.82h -> 29.55%
    assert.equal(weeks[1].totalHours, 11.82);
    assert.equal(weeks[1].totalPercent, 29.55);

    // Week 3 & Week 4: 1.82h -> 4.55%
    assert.equal(weeks[2].totalHours, 1.82);
    assert.equal(weeks[2].totalPercent, 4.55);
    assert.equal(weeks[3].totalHours, 1.82);
    assert.equal(weeks[3].totalPercent, 4.55);
  });

  it('computes two-project case (A + B only, Section 4.3)', () => {
    const abTasks = [monthTasks[0], monthTasks[1]];

    const week1 = calculatePeriodAllocation({
      tasks: abTasks,
      periodStart: '2026-11-02',
      periodEnd: '2026-11-08',
    });
    assert.equal(week1.totalHours, 9.82);
    assert.equal(week1.totalPercent, 24.55);
    assert.equal(week1.freeHours, 30.18);

    const wholeMonth = calculatePeriodAllocation({
      tasks: abTasks,
      periodStart: '2026-11-02',
      periodEnd: '2026-12-01',
    });
    assert.equal(wholeMonth.capacityHours, 176);
    assert.equal(wholeMonth.totalHours, 16);
    assert.equal(wholeMonth.totalPercent, 9.09);
  });

  // Section 6 Boundary Cases & Section 7
  it('handles 40h full week (100%, no warning) and 48h week (120%, warning)', () => {
    const fullWeek = calculatePeriodAllocation({
      tasks: [{ startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 40 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
    });
    assert.equal(fullWeek.totalPercent, 100);
    assert.equal(fullWeek.status, 'fully_allocated');
    assert.equal(fullWeek.warning, false);

    const overWeek = calculatePeriodAllocation({
      tasks: [{ startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 48 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
    });
    assert.equal(overWeek.totalPercent, 120);
    assert.equal(overWeek.status, 'over_allocated');
    assert.equal(overWeek.warning, true);
    assert.ok(overWeek.deadlineConflicts.length > 0);
  });

  it('deducts leave hours and holiday dates from period capacity (Section 6)', () => {
    // 1 day leave (8h) in a 5-day week => capacity = 32h; 8h project => 25%
    const withLeave = calculatePeriodAllocation({
      tasks: [{ startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
      leaveHours: 8,
    });
    assert.equal(withLeave.capacityHours, 32);
    assert.equal(withLeave.totalPercent, 25);

    // 1 holiday in week => 4 working days = 32h capacity
    const withHoliday = calculatePeriodAllocation({
      tasks: [{ startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
      holidays: ['2026-11-04'],
    });
    assert.equal(withHoliday.periodWorkingDays, 4);
    assert.equal(withHoliday.capacityHours, 32);
    assert.equal(withHoliday.totalPercent, 25);
  });

  it('returns 0h and 0% when task does not overlap reporting period', () => {
    const noOverlap = calculatePeriodAllocation({
      tasks: [{ startDate: '2026-10-01', endDate: '2026-10-15', estimatedHours: 40 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
    });
    assert.equal(noOverlap.totalHours, 0);
    assert.equal(noOverlap.totalPercent, 0);
    assert.equal(noOverlap.tasks[0].overlapDays, 0);
  });

  it('computes actual vs planned allocation and flags tight-window deadline conflicts (Section 7)', () => {
    const res = calculatePeriodAllocation({
      tasks: [{ id: 'tight', projectName: 'Rush', startDate: '2026-11-02', endDate: '2026-11-02', estimatedHours: 12 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
      actualHoursLogged: 30,
    });
    assert.equal(res.actualHoursLogged, 30);
    assert.equal(res.actualAllocationPercent, 75);
    assert.equal(res.tasks[0].hasSchedulingConflict, true);
    assert.ok(res.deadlineConflicts.some((c) => c.taskId === 'tight'));
  });

  it('enforces the 100% allocation rule across overlapping dates and ignores released/self allocations', () => {
    const existing = [
      { id: 'a1', employeeName: 'S. Iyer', from_date: '2026-11-01', to_date: '2026-11-30', percent: 60, status: 'ACTIVE' },
      { id: 'a2', employeeName: 'S. Iyer', from_date: '2026-11-01', to_date: '2026-11-30', percent: 40, status: 'RELEASED' },
    ];

    const ok = checkAllocationRule(existing, { from_date: '2026-11-10', to_date: '2026-11-20', percent: 40 });
    assert.equal(ok.valid, true);

    const fail = checkAllocationRule(existing, { from_date: '2026-11-10', to_date: '2026-11-20', percent: 50 });
    assert.equal(fail.valid, false);
    assert.equal(fail.current, 60);
    assert.equal(fail.total, 110);

    // Updating a1 from 60% to 90% should exclude a1 itself
    const selfUpdate = checkAllocationRule(existing, { from_date: '2026-11-01', to_date: '2026-11-30', percent: 90 }, 'a1');
    assert.equal(selfUpdate.valid, true);
  });
});
