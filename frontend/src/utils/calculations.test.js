import { describe, it, expect } from 'vitest';
import {
  plannedAllocation,
  availableHoursWeek,
  actualUtilisation,
  temporarilyFreePercent,
  freeCapacity2Weeks,
  projectWorkPercent,
  projectTimePercent,
  projectHealth,
  deliveryScore,
  matchScore,
  timesheetCompliance,
  workloadPercent,
  actualUtilisationPercent,
  taskCompletionPercent,
  isOverallocated,
  plannedHours,
  projectUtilisationPercent,
  totalAllocationPercent,
  freeCapacityPercent,
  calculateSkillMatchScore,
  normalizeSkillName,
  countWorkingDays,
  calculateTaskLoad,
  calculatePeriodAllocation,
} from './calculations';

describe('PRD Calculations (src/utils/calculations.js)', () => {
  it('matchScore calculates 0.6 * skill + 0.4 * free correctly', () => {
    // S. Iyer: 80% skill + 100% free → 88
    expect(matchScore(80, 100)).toBe(88);
    // K. Desai: 70% skill + 100% free → 82
    expect(matchScore(70, 100)).toBe(82);
    // A. Rao: 90% skill + 60% free → 78
    expect(matchScore(90, 60)).toBe(78);
    // P. Nair: 100% skill + 40% free → 76
    expect(matchScore(100, 40)).toBe(76);
    // R. Joshi: 60% skill + 20% free → 44
    expect(matchScore(60, 20)).toBe(44);
  });

  it('projectHealth computes on_track, at_risk, delayed properly', () => {
    // On track: diff <= 8 (e.g. time 58%, work 62% -> diff -4 -> on_track)
    expect(projectHealth(58, 62)).toBe('on_track');
    // BMC ITSM: time 55%, work 40% -> diff 15 -> At risk (9-20)
    expect(projectHealth(55, 40)).toBe('at_risk');
    // ElliotAI: time 48%, work 22% -> diff 26 -> Delayed (> 20)
    expect(projectHealth(48, 22)).toBe('delayed');
  });

  it('plannedAllocation sums active allocations on given date', () => {
    const allocs = [
      { fromDate: '2026-04-01', toDate: '2026-06-30', percent: 60 },
      { fromDate: '2026-05-01', toDate: '2026-08-31', percent: 40 },
    ];
    // In April: only first is active (60%)
    expect(plannedAllocation(allocs, '2026-04-15')).toBe(60);
    // In May: both are active (60 + 40 = 100%)
    expect(plannedAllocation(allocs, '2026-05-15')).toBe(100);
    // In July: only second is active (40%)
    expect(plannedAllocation(allocs, '2026-07-15')).toBe(40);
    // In September: none active
    expect(plannedAllocation(allocs, '2026-09-01')).toBe(0);
  });

  it('availableHoursWeek subtracts leave hours', () => {
    expect(availableHoursWeek(40, 8)).toBe(32);
    expect(availableHoursWeek(40, 4)).toBe(36); // half day
    expect(availableHoursWeek(40, 48)).toBe(0); // clamp at 0
  });

  it('actualUtilisation divides logged hours by available hours', () => {
    expect(actualUtilisation(30, 40)).toBe(0.75);
    expect(actualUtilisation(40, 40)).toBe(1.0);
    expect(actualUtilisation(0, 40)).toBe(0);
  });

  it('temporarilyFreePercent calculates free percent from blocked tasks', () => {
    const allocs = [
      { projectId: 'p1', percent: 50 },
      { projectId: 'p2', percent: 50 },
    ];
    const tasks = {
      p1: [{ status: 'blocked' }, { status: 'blocked' }],
      p2: [{ status: 'in_progress' }, { status: 'blocked' }],
    };
    expect(temporarilyFreePercent(allocs, tasks)).toBe(50);
  });

  it('freeCapacity2Weeks subtracts estimated task hours from available hours', () => {
    expect(freeCapacity2Weeks(80, 50)).toBe(30);
    expect(freeCapacity2Weeks(80, 90)).toBe(0);
  });

  it('projectWorkPercent computes hours on done tasks', () => {
    const tasks = [
      { status: 'done', estimateHrs: 20 },
      { status: 'in_progress', estimateHrs: 10 },
      { status: 'todo', estimateHrs: 10 },
    ];
    // 20 out of 40 = 50%
    expect(projectWorkPercent(tasks)).toBe(50);
  });

  it('projectTimePercent computes elapsed days clamp 0-100', () => {
    // 10 days total, 5 days passed = 50%
    expect(projectTimePercent('2026-04-01', '2026-04-11', '2026-04-06')).toBe(50);
  });

  it('deliveryScore calculates on-time completion ratio', () => {
    const tasks = [
      { status: 'done', dueDate: '2026-04-10', completedAt: '2026-04-09' },
      { status: 'done', dueDate: '2026-04-10', completedAt: '2026-04-15' },
    ];
    expect(deliveryScore(tasks)).toBe(0.5);
  });

  it('timesheetCompliance calculates days logged ratio', () => {
    expect(timesheetCompliance(4, 5)).toBe(0.8);
  });

  it('workloadPercent calculates remaining estimated open hours divided by available hours', () => {
    expect(workloadPercent(30, 40)).toBe(75);
    expect(workloadPercent(50, 40)).toBe(125);
    expect(workloadPercent(20, 0)).toBe(0);
  });

  it('actualUtilisationPercent calculates approved timesheet hours divided by available hours', () => {
    expect(actualUtilisationPercent(32, 40)).toBe(80);
    expect(actualUtilisationPercent(44, 40)).toBe(110);
    expect(actualUtilisationPercent(10, 0)).toBe(0);
  });

  it('taskCompletionPercent calculates estimated hours of done tasks over total', () => {
    expect(taskCompletionPercent(30, 60)).toBe(50);
    expect(taskCompletionPercent(40, 40)).toBe(100);
    expect(taskCompletionPercent(0, 0)).toBe(0);
  });

  it('isOverallocated flags anyone above 100%', () => {
    expect(isOverallocated(105, 80)).toBe(true);
    expect(isOverallocated(80, 110)).toBe(true);
    expect(isOverallocated(95, 100)).toBe(false);
  });

  it('plannedHours calculates availableHours * allocation %', () => {
    // 40 hours available * 50% = 20 hours
    expect(plannedHours(40, 50)).toBe(20);
    // 32 hours available * 60% = 19.2 hours
    expect(plannedHours(32, 60)).toBe(19.2);
    // 0 available hours
    expect(plannedHours(0, 50)).toBe(0);
  });

  it('projectUtilisationPercent calculates approvedHours / plannedHours * 100', () => {
    // 20 approved hours / 20 planned hours = 100%
    expect(projectUtilisationPercent(20, 20)).toBe(100);
    // 15 approved hours / 20 planned hours = 75%
    expect(projectUtilisationPercent(15, 20)).toBe(75);
    // 25 approved hours / 20 planned hours = 125% (over-utilised)
    expect(projectUtilisationPercent(25, 20)).toBe(125);
    // 0 planned hours
    expect(projectUtilisationPercent(10, 0)).toBe(0);
  });

  it('totalAllocationPercent sums active allocation percentages', () => {
    const allocs = [
      { projectId: 'p1', percent: 60, status: 'ACTIVE' },
      { projectId: 'p2', percent: 40, status: 'ACTIVE' },
      { projectId: 'p3', percent: 20, status: 'RELEASED' }, // should not be counted
    ];
    expect(totalAllocationPercent(allocs)).toBe(100);
  });

  it('freeCapacityPercent calculates 100 - totalAllocation clamped at 0', () => {
    expect(freeCapacityPercent(60)).toBe(40);
    expect(freeCapacityPercent(100)).toBe(0);
    expect(freeCapacityPercent(120)).toBe(0);
  });

  it('calculateSkillMatchScore matches Document 1 worked example (R1, R2, R3) and aliases', () => {
    const reqs = [
      { name: 'Java', category: 'primary', requiredLevel: 3 },
      { name: 'Spring Boot', category: 'primary', requiredLevel: 3 },
      { name: 'SQL', category: 'primary', requiredLevel: 2 },
      { name: 'React', category: 'secondary', requiredLevel: 2 },
      { name: 'AWS', category: 'secondary', requiredLevel: 2 },
    ];
    const r1 = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 3 },
      { name: 'SpringBoot', level: 2 },
      { name: 'SQL', level: 2 },
      { name: 'ReactJS', level: 1 },
      { name: 'AWS', level: 2 },
    ]);
    expect(normalizeSkillName('ReactJS')).toBe('react');
    expect(r1.primaryMatch).toBe(88.9);
    expect(r1.secondaryMatch).toBe(75);
    expect(r1.overallScore).toBe(86.1);
    expect(r1.decision).toBe('eligible');

    const r2 = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 3 },
      { name: 'Spring Boot', level: 3 },
      { name: 'SQL', level: 1 },
    ]);
    expect(r2.decision).toBe('conditional');

    const r3 = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 2 },
      { name: 'Spring Boot', level: 1 },
      { name: 'SQL', level: 2 },
      { name: 'React', level: 2 },
      { name: 'AWS', level: 2 },
    ]);
    expect(r3.decision).toBe('not_eligible');
  });

  it('calculatePeriodAllocation matches Document 2 multi-project worked example and leave deduction', () => {
    expect(countWorkingDays('2026-11-02', '2026-12-01')).toBe(22);
    const loadA = calculateTaskLoad({ startDate: '2026-11-02', endDate: '2026-12-01', estimatedHours: 8 });
    expect(loadA.taskPercent).toBe(4.55);

    const week1 = calculatePeriodAllocation({
      tasks: [
        { projectName: 'A', startDate: '2026-11-02', endDate: '2026-12-01', estimatedHours: 8 },
        { projectName: 'B', startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 },
        { projectName: 'C', startDate: '2026-11-02', endDate: '2026-11-13', estimatedHours: 20 },
      ],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-08',
    });
    expect(week1.totalHours).toBe(19.82);
    expect(week1.totalPercent).toBe(49.55);
    expect(week1.freeHours).toBe(20.18);
    expect(week1.status).toBe('under_allocated');

    const leaveWeek = calculatePeriodAllocation({
      tasks: [{ projectName: 'B', startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 }],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-06',
      leaveHours: 8,
    });
    expect(leaveWeek.capacityHours).toBe(32);
    expect(leaveWeek.totalPercent).toBe(25);
  });
});

