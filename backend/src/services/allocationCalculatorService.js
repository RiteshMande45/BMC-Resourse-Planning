/**
 * Resource Percentage Allocation Across Multiple Projects
 *
 * Implements working-day counting (NETWORKDAYS), even task hour spreading,
 * period overlap calculation, leave-adjusted capacity, over-allocation checks,
 * planned vs actual utilisation, deadline conflict detection, and the 100% rule.
 */

const DEFAULT_HOURS_PER_DAY = 8;
const DEFAULT_WORKING_DAYS_PER_WEEK = 5;

function toUtcDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const str = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(Date.UTC(year, month, day));
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

function formatIsoDate(utcDate) {
  if (!utcDate) return null;
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addUtcDays(utcDate, days) {
  return new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate() + days));
}

function maxDate(a, b) {
  return a.getTime() >= b.getTime() ? a : b;
}

function minDate(a, b) {
  return a.getTime() <= b.getTime() ? a : b;
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function normalizeHolidaySet(holidays = []) {
  const set = new Set();
  for (const h of holidays || []) {
    const raw = typeof h === 'string' ? h : (h?.holiday_date || h?.date || h?.holidayDate);
    const dt = toUtcDate(raw);
    if (dt) set.add(formatIsoDate(dt));
  }
  return set;
}

/**
 * Counts Monday–Friday working days inclusive between startDate and endDate,
 * excluding any listed holiday dates. Matches Excel NETWORKDAYS(start, end, Holidays)
 * with negative results clamped to 0.
 */
function countWorkingDays(startDate, endDate, holidays = []) {
  const start = toUtcDate(startDate);
  const end = toUtcDate(endDate);
  if (!start || !end || start.getTime() > end.getTime()) {
    return 0;
  }

  const holidaySet = holidays instanceof Set ? holidays : normalizeHolidaySet(holidays);
  let count = 0;
  let cursor = start;

  while (cursor.getTime() <= end.getTime()) {
    const dayOfWeek = cursor.getUTCDay(); // 0 = Sun, 6 = Sat
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      if (!holidaySet.has(formatIsoDate(cursor))) {
        count += 1;
      }
    }
    cursor = addUtcDays(cursor, 1);
  }

  return count;
}

/**
 * Calculates working days, daily load (Li = Hi / Di), and task % (Li / 8 * 100)
 * for a single task.
 */
function calculateTaskLoad(task, holidays = [], hoursPerDay = DEFAULT_HOURS_PER_DAY) {
  const startDate = task.startDate || task.start_date;
  const endDate = task.endDate || task.end_date || task.dueDate || task.due_date;
  const estimatedHours = Number(task.estimatedHours ?? task.estimate_hrs ?? task.estimateHrs ?? task.hours ?? 0);

  const workingDays = countWorkingDays(startDate, endDate, holidays);
  const dailyLoadRaw = workingDays > 0 ? estimatedHours / workingDays : 0;
  const taskPercentRaw = hoursPerDay > 0 ? (dailyLoadRaw / hoursPerDay) * 100 : 0;

  return {
    id: task.id || null,
    projectId: task.projectId || task.project_id || null,
    projectName: task.projectName || task.project_name || task.title || 'Task',
    startDate: formatIsoDate(toUtcDate(startDate)),
    endDate: formatIsoDate(toUtcDate(endDate)),
    estimatedHours: round2(estimatedHours),
    workingDays,
    dailyLoadHours: round2(dailyLoadRaw),
    taskPercent: round2(taskPercentRaw),
    hasSchedulingConflict: dailyLoadRaw > hoursPerDay + 1e-9 || (estimatedHours > 0 && workingDays === 0),
    _rawDailyLoad: dailyLoadRaw,
  };
}

/**
 * Calculates total allocation %, hours in reporting period P, free capacity,
 * status ('under_allocated' | 'fully_allocated' | 'over_allocated'),
 * actual vs planned utilisation, and deadline conflicts for a reporting period.
 */
function calculatePeriodAllocation({
  tasks = [],
  allocations = [],
  periodStart,
  periodEnd,
  holidays = [],
  leaveHours = 0,
  hoursPerDay = DEFAULT_HOURS_PER_DAY,
  actualHoursLogged = null,
} = {}) {
  const holidaySet = normalizeHolidaySet(holidays);
  const ps = toUtcDate(periodStart);
  const pe = toUtcDate(periodEnd);

  const periodWorkingDays = ps && pe ? countWorkingDays(ps, pe, holidaySet) : 0;
  const grossCapacityHours = periodWorkingDays * hoursPerDay;
  const normalizedLeaveHours = Math.max(0, Number(leaveHours || 0));
  const capacityHours = Math.max(0, grossCapacityHours - normalizedLeaveHours);

  const taskBreakdowns = [];
  const deadlineConflicts = [];
  let totalHoursRaw = 0;

  // 1. Task-based calculation (Document 2 Steps 1-5)
  for (const task of tasks || []) {
    const load = calculateTaskLoad(task, holidaySet, hoursPerDay);
    const si = toUtcDate(load.startDate);
    const ei = toUtcDate(load.endDate);

    let overlapDays = 0;
    if (si && ei && ps && pe) {
      const overlapStart = maxDate(si, ps);
      const overlapEnd = minDate(ei, pe);
      if (overlapStart.getTime() <= overlapEnd.getTime()) {
        overlapDays = countWorkingDays(overlapStart, overlapEnd, holidaySet);
      }
    }

    const hoursInPeriodRaw = load._rawDailyLoad * overlapDays;
    totalHoursRaw += hoursInPeriodRaw;

    if (load.hasSchedulingConflict) {
      deadlineConflicts.push({
        taskId: load.id,
        projectName: load.projectName,
        reason: load.workingDays === 0
          ? 'Task has estimated hours but zero working days in its date range.'
          : `Daily load (${load.dailyLoadHours}h/day) exceeds ${hoursPerDay}h/day within its deadline window.`,
      });
    }

    const { _rawDailyLoad, ...cleanLoad } = load;
    taskBreakdowns.push({
      ...cleanLoad,
      overlapDays,
      hoursInPeriod: round2(hoursInPeriodRaw),
    });
  }

  // 2. Percentage-based allocations fallback/supplement if tasks are not supplied
  const allocationBreakdowns = [];
  if ((!tasks || tasks.length === 0) && allocations && allocations.length > 0 && ps && pe) {
    for (const alloc of allocations) {
      if (alloc.status === 'RELEASED') continue;
      const ai = toUtcDate(alloc.fromDate || alloc.from_date);
      const ae = toUtcDate(alloc.toDate || alloc.to_date);
      const pct = Number(alloc.percent || 0);

      let overlapDays = 0;
      if (ai && ae) {
        const overlapStart = maxDate(ai, ps);
        const overlapEnd = minDate(ae, pe);
        if (overlapStart.getTime() <= overlapEnd.getTime()) {
          overlapDays = countWorkingDays(overlapStart, overlapEnd, holidaySet);
        }
      }

      const dailyLoadRaw = (hoursPerDay * pct) / 100;
      const hoursInPeriodRaw = dailyLoadRaw * overlapDays;
      totalHoursRaw += hoursInPeriodRaw;

      allocationBreakdowns.push({
        id: alloc.id || null,
        projectId: alloc.projectId || alloc.project_id || null,
        projectName: alloc.projectName || alloc.project_name || 'Allocation',
        percent: round2(pct),
        fromDate: formatIsoDate(ai),
        toDate: formatIsoDate(ae),
        overlapDays,
        hoursInPeriod: round2(hoursInPeriodRaw),
      });
    }
  }

  // Step 7: Total % = Sum(Li * Oi) / C * 100
  const totalPercentRaw = capacityHours > 0
    ? (totalHoursRaw / capacityHours) * 100
    : (totalHoursRaw > 0 ? 100 : 0);

  const freeHoursRaw = Math.max(0, capacityHours - totalHoursRaw);
  const freePercentRaw = Math.max(0, 100 - totalPercentRaw);

  // Step 8: Status
  let status;
  let warning = false;
  if (totalPercentRaw > 100 + 1e-9) {
    status = 'over_allocated';
    warning = true;
    deadlineConflicts.push({
      reason: `Total planned hours (${round2(totalHoursRaw)}h) exceed period capacity (${round2(capacityHours)}h).`,
    });
  } else if (Math.abs(totalPercentRaw - 100) <= 1e-9) {
    status = 'fully_allocated';
  } else {
    status = 'under_allocated';
  }

  const result = {
    periodStart: formatIsoDate(ps),
    periodEnd: formatIsoDate(pe),
    periodWorkingDays,
    grossCapacityHours: round2(grossCapacityHours),
    leaveHours: round2(normalizedLeaveHours),
    capacityHours: round2(capacityHours),
    totalHours: round2(totalHoursRaw),
    totalPercent: round2(totalPercentRaw),
    freeHours: round2(freeHoursRaw),
    freePercent: round2(freePercentRaw),
    status,
    warning,
    tasks: taskBreakdowns,
    allocations: allocationBreakdowns,
    deadlineConflicts,
  };

  if (actualHoursLogged !== null && actualHoursLogged !== undefined) {
    const actualHrs = Number(actualHoursLogged);
    const actualPct = capacityHours > 0 ? (actualHrs / capacityHours) * 100 : 0;
    result.actualHoursLogged = round2(actualHrs);
    result.actualAllocationPercent = round2(actualPct);
  }

  return result;
}

/**
 * Generates a multi-week allocation breakdown (Week 1..Week N).
 */
function calculateMultiWeekAllocation({
  tasks = [],
  allocations = [],
  startDate,
  weeks = 4,
  holidays = [],
  leaveHoursByWeek = {},
  actualHoursByWeek = {},
  hoursPerDay = DEFAULT_HOURS_PER_DAY,
} = {}) {
  const start = toUtcDate(startDate);
  if (!start) return [];

  const results = [];
  for (let w = 0; w < weeks; w += 1) {
    const weekStart = addUtcDays(start, w * 7);
    const weekEnd = addUtcDays(weekStart, 6);
    const weekKey = formatIsoDate(weekStart);
    const leaveHours = Number(leaveHoursByWeek[w] ?? leaveHoursByWeek[weekKey] ?? 0);
    const actualHours = actualHoursByWeek[w] ?? actualHoursByWeek[weekKey] ?? null;

    const summary = calculatePeriodAllocation({
      tasks,
      allocations,
      periodStart: weekStart,
      periodEnd: weekEnd,
      holidays,
      leaveHours,
      hoursPerDay,
      actualHoursLogged: actualHours,
    });

    results.push({
      weekIndex: w + 1,
      label: `Week ${w + 1}`,
      ...summary,
    });
  }

  return results;
}

/**
 * Enforces the 100% allocation rule across overlapping date boundaries.
 */
function checkAllocationRule(existingAllocations = [], proposed = {}, excludeAllocationId = null) {
  const proposedFrom = toUtcDate(proposed.fromDate || proposed.from_date);
  const proposedTo = toUtcDate(proposed.toDate || proposed.to_date);
  const addPercent = Number(proposed.percent || 0);
  const name = proposed.employeeName || proposed.employee_name || 'This employee';

  if (!proposedFrom || !proposedTo) {
    return { valid: false, message: 'Valid from_date and to_date are required.' };
  }
  if (proposedFrom.getTime() > proposedTo.getTime()) {
    return { valid: false, message: 'from_date must be on or before to_date.' };
  }
  if (addPercent < 1 || addPercent > 100) {
    return { valid: false, message: 'Allocation percent must be between 1 and 100.' };
  }

  const datesToCheck = new Set([formatIsoDate(proposedFrom), formatIsoDate(proposedTo)]);

  for (const alloc of existingAllocations || []) {
    if (excludeAllocationId && String(alloc.id) === String(excludeAllocationId)) continue;
    if (alloc.status === 'RELEASED') continue;

    const aFrom = toUtcDate(alloc.fromDate || alloc.from_date);
    const aTo = toUtcDate(alloc.toDate || alloc.to_date);
    if (!aFrom || !aTo) continue;

    if (aFrom.getTime() >= proposedFrom.getTime() && aFrom.getTime() <= proposedTo.getTime()) {
      datesToCheck.add(formatIsoDate(aFrom));
    }
    if (aTo.getTime() >= proposedFrom.getTime() && aTo.getTime() <= proposedTo.getTime()) {
      datesToCheck.add(formatIsoDate(aTo));
    }
  }

  const sortedDates = Array.from(datesToCheck).sort();
  for (const dateStr of sortedDates) {
    const day = toUtcDate(dateStr);
    let currentTotal = 0;

    for (const alloc of existingAllocations || []) {
      if (excludeAllocationId && String(alloc.id) === String(excludeAllocationId)) continue;
      if (alloc.status === 'RELEASED') continue;

      const aFrom = toUtcDate(alloc.fromDate || alloc.from_date);
      const aTo = toUtcDate(alloc.toDate || alloc.to_date);
      if (!aFrom || !aTo) continue;

      if (day.getTime() >= aFrom.getTime() && day.getTime() <= aTo.getTime()) {
        currentTotal += Number(alloc.percent || 0);
      }
    }

    const newTotal = currentTotal + addPercent;
    if (newTotal > 100) {
      return {
        valid: false,
        date: dateStr,
        current: currentTotal,
        total: newTotal,
        message: `${name} is at ${currentTotal}% on ${dateStr}; adding ${addPercent}% makes ${newTotal}% (exceeds 100%).`,
      };
    }
  }

  return { valid: true };
}

module.exports = {
  DEFAULT_HOURS_PER_DAY,
  DEFAULT_WORKING_DAYS_PER_WEEK,
  countWorkingDays,
  calculateTaskLoad,
  calculatePeriodAllocation,
  calculateMultiWeekAllocation,
  checkAllocationRule,
  round2,
};
