import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

/**
 * PRD §10.3 / Section 11 Calculations
 */

/**
 * Sum of the person's allocation % active on that date
 * @param {Array<{ fromDate: string, toDate: string, percent: number }>} allocs
 * @param {string|Date} date
 * @returns {number}
 */
export function plannedAllocation(allocs = [], date) {
  if (!date || !allocs.length) return 0;
  const target = dayjs(date);

  return allocs.reduce((sum, a) => {
    if (a.status === 'RELEASED') return sum;
    const from = dayjs(a.fromDate || a.from_date);
    const to = dayjs(a.toDate || a.to_date);
    if (target.isSameOrAfter(from, 'day') && target.isSameOrBefore(to, 'day')) {
      return sum + Number(a.percent || 0);
    }
    return sum;
  }, 0);
}

/**
 * availableHoursWeek = weeklyHours − leave hours (half day = half a day = 4h of 8h day)
 */
export function availableHoursWeek(weeklyHours = 40, approvedLeaveHours = 0) {
  return Math.max(0, Number(weeklyHours) - Number(approvedLeaveHours));
}

/**
 * actualUtilisation = hoursLogged ÷ availableHours
 * Returns decimal ratio (0 to 1, or can be > 1 if overtime)
 */
export function actualUtilisation(hoursLogged = 0, availableHours = 40) {
  if (!availableHours || availableHours <= 0) return 0;
  return Number((Number(hoursLogged) / Number(availableHours)).toFixed(2));
}

/**
 * temporarilyFreePercent = Allocation % of projects where all the person's open tasks are 'blocked'
 * @param {Array<{ projectId: string, percent: number }>} personAllocs
 * @param {Record<string, Array<{ status: string }>>} openTasksByProject - map of projectId -> tasks
 */
export function temporarilyFreePercent(personAllocs = [], openTasksByProject = {}) {
  let freePercent = 0;

  for (const alloc of personAllocs) {
    if (alloc.status === 'RELEASED') continue;
    const pId = alloc.projectId || alloc.project_id;
    const tasks = openTasksByProject[pId] || [];
    // Only counts if there are open tasks and ALL open tasks on this project are 'blocked'
    if (tasks.length > 0 && tasks.every((t) => t.status === 'blocked')) {
      freePercent += Number(alloc.percent || 0);
    }
  }

  return freePercent;
}

/**
 * freeCapacity2Weeks = availableHours − remaining estimated hours of open tasks
 */
export function freeCapacity2Weeks(availableHours = 80, remainingEstimatedHours = 0) {
  return Math.max(0, Number(availableHours) - Number(remainingEstimatedHours));
}

/**
 * projectWorkPercent = Hours on Done tasks ÷ total estimated hours (clamped 0-100)
 * @param {Array<{ status: string, estimateHrs?: number, estimate_hrs?: number }>} tasks
 */
export function projectWorkPercent(tasks = []) {
  if (!tasks.length) return 0;
  let totalEst = 0;
  let doneEst = 0;

  for (const t of tasks) {
    const est = Number(t.estimateHrs || t.estimate_hrs || 0);
    totalEst += est;
    if (t.status === 'done' || t.status === 'completed') {
      doneEst += est;
    }
  }

  if (totalEst <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((doneEst / totalEst) * 100)));
}

/**
 * projectTimePercent = Days elapsed ÷ days between start and due, clamp 0–100
 */
export function projectTimePercent(start, due, today = dayjs().format('YYYY-MM-DD')) {
  if (!start || !due) return 0;
  const startDate = dayjs(start);
  const dueDate = dayjs(due);
  const targetDate = dayjs(today);

  const totalDays = dueDate.diff(startDate, 'day');
  if (totalDays <= 0) return 100;

  const elapsedDays = targetDate.diff(startDate, 'day');
  if (elapsedDays <= 0) return 0;

  const pct = Math.round((elapsedDays / totalDays) * 100);
  return Math.min(100, Math.max(0, pct));
}

/**
 * projectHealth:
 * diff = time% − work%
 * diff ≤ 8  → 'on_track'
 * 9–20     → 'at_risk'
 * > 20     → 'delayed'
 */
export function projectHealth(timePct = 0, workPct = 0, thresholds = { onTrack: 8, atRisk: 20 }) {
  const diff = Number(timePct) - Number(workPct);
  if (diff <= thresholds.onTrack) return 'on_track';
  if (diff <= thresholds.atRisk) return 'at_risk';
  return 'delayed';
}

/**
 * deliveryScore = Tasks done by due date ÷ tasks done
 */
export function deliveryScore(tasks = []) {
  const doneTasks = tasks.filter((t) => t.status === 'done');
  if (!doneTasks.length) return 1;

  const onTimeTasks = doneTasks.filter((t) => {
    if (!t.dueDate && !t.due_date) return true;
    const due = dayjs(t.dueDate || t.due_date);
    const completedAt = dayjs(t.completedAt || t.completed_at || t.updatedAt || t.updated_at);
    return completedAt.isSameOrBefore(due, 'day');
  });

  return Number((onTimeTasks.length / doneTasks.length).toFixed(2));
}

/**
 * matchScore = 0.6 × skill + 0.4 × free (rounded)
 */
export function matchScore(skillMatchPct = 0, freePctOnStart = 0) {
  const score = 0.6 * Number(skillMatchPct) + 0.4 * Number(freePctOnStart);
  return Math.round(score);
}

/**
 * timesheetCompliance = daysLoggedOnTime / workingDays
 */
export function timesheetCompliance(daysLoggedOnTime = 0, workingDays = 5) {
  if (!workingDays || workingDays <= 0) return 1;
  return Number(Math.min(1, Math.max(0, daysLoggedOnTime / workingDays)).toFixed(2));
}

/**
 * Workload % = remaining estimated hours of open tasks ÷ available hours
 */
export function workloadPercent(remainingEstimatedHours = 0, availableHours = 40) {
  if (!availableHours || availableHours <= 0) return 0;
  return Math.round((Number(remainingEstimatedHours) / Number(availableHours)) * 100);
}

/**
 * Actual utilisation % = approved timesheet hours ÷ available hours
 */
export function actualUtilisationPercent(approvedTimesheetHours = 0, availableHours = 40) {
  if (!availableHours || availableHours <= 0) return 0;
  return Math.round((Number(approvedTimesheetHours) / Number(availableHours)) * 100);
}

/**
 * Task completion % = estimated hours of done tasks ÷ total estimated hours of assigned tasks
 */
export function taskCompletionPercent(estimatedHoursDone = 0, totalEstimatedHours = 0) {
  if (!totalEstimatedHours || totalEstimatedHours <= 0) return 0;
  return Math.round((Number(estimatedHoursDone) / Number(totalEstimatedHours)) * 100);
}

/**
 * Flag anyone whose workload or actual utilisation is above 100%
 */
export function isOverallocated(workloadPct = 0, actualUtilisationPct = 0) {
  return Number(workloadPct) > 100 || Number(actualUtilisationPct) > 100;
}

/**
 * Feature 7: Employee availability across projects
 * Planned hours = available hours × allocation %
 */
export function plannedHours(availableHours = 40, allocationPercent = 100) {
  if (!availableHours || availableHours <= 0) return 0;
  return Number(((Number(availableHours) * Number(allocationPercent)) / 100).toFixed(1));
}

/**
 * Feature 7: Utilisation on that project = approved hours on that project ÷ planned hours
 */
export function projectUtilisationPercent(approvedHours = 0, plannedHoursVal = 0) {
  if (!plannedHoursVal || Number(plannedHoursVal) <= 0) return 0;
  return Math.round((Number(approvedHours) / Number(plannedHoursVal)) * 100);
}

/**
 * Feature 7: Total allocation % across all active projects for an employee
 */
export function totalAllocationPercent(allocations = []) {
  if (!allocations || !allocations.length) return 0;
  return allocations.reduce((sum, a) => {
    if (a.status === 'RELEASED') return sum;
    return sum + Number(a.percent || 0);
  }, 0);
}

/**
 * Feature 7: Free capacity % = 100% − total allocation %
 */
export function freeCapacityPercent(totalAllocPercent = 0) {
  return Math.max(0, 100 - Number(totalAllocPercent));
}

// ─────────────────────────────────────────────────────────────────────────────
// Skill Match Check Before Project Allocation (Document 1)
// ─────────────────────────────────────────────────────────────────────────────

export const SKILL_LEVEL_SCALE = {
  none: 0,
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  expert: 4,
};

const SKILL_ALIASES = {
  react: ['reactjs', 'react.js', 'react js'],
  'node.js': ['nodejs', 'node js', 'node'],
  'spring boot': ['springboot', 'spring-boot'],
  postgresql: ['postgres', 'psql', 'postgre sql'],
  'control-m': ['controlm', 'control m'],
  javascript: ['js', 'ecmascript', 'es6'],
  typescript: ['ts'],
  'ai/ml': ['aiml', 'ai ml', 'machine learning', 'ml'],
  aws: ['amazon web services'],
  'qa testing': ['qa', 'quality assurance', 'testing'],
  'c++': ['cpp'],
  'ui/ux design': ['ui/ux', 'ui ux', 'ux design', 'ui design'],
};

const ALIAS_LOOKUP = (() => {
  const map = new Map();
  for (const [canonical, variants] of Object.entries(SKILL_ALIASES)) {
    map.set(canonical, canonical);
    for (const v of variants) map.set(v, canonical);
  }
  return map;
})();

export function normalizeSkillName(name) {
  if (!name) return '';
  const key = String(name).trim().toLowerCase().replace(/[\s._-]+/g, ' ').trim();
  if (ALIAS_LOOKUP.has(key)) return ALIAS_LOOKUP.get(key);
  const compact = key.replace(/\s+/g, '');
  for (const [aliasKey, canonical] of ALIAS_LOOKUP.entries()) {
    if (aliasKey.replace(/\s+/g, '') === compact) return canonical;
  }
  return key;
}

export function normalizeSkillLevel(level) {
  if (level === null || level === undefined || level === '') return 0;
  if (typeof level === 'number' && !Number.isNaN(level)) return Math.max(0, Math.min(4, level));
  const str = String(level).trim().toLowerCase();
  if (str in SKILL_LEVEL_SCALE) return SKILL_LEVEL_SCALE[str];
  const num = Number(str);
  return Number.isNaN(num) ? 0 : Math.max(0, Math.min(4, num));
}

function round1(val) {
  return Math.round((Number(val) + Number.EPSILON) * 10) / 10;
}

function round2(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

export function calculateSkillMatchScore(projectRequirements = [], resourceSkills = []) {
  const byId = new Map();
  const byName = new Map();

  for (const s of resourceSkills || []) {
    const lvl = normalizeSkillLevel(s.level);
    if (s.skillId || s.skill_id) {
      const k = String(s.skillId || s.skill_id);
      byId.set(k, Math.max(byId.get(k) ?? 0, lvl));
    }
    const norm = normalizeSkillName(s.name || s.skillName);
    if (norm) byName.set(norm, Math.max(byName.get(norm) ?? 0, lvl));
  }

  const primary = [];
  const secondary = [];

  for (const req of projectRequirements || []) {
    const category = String(req.category || 'primary').toLowerCase() === 'secondary' ? 'secondary' : 'primary';
    const requiredLevel = normalizeSkillLevel(req.requiredLevel ?? req.required_level ?? 2);
    const reqId = req.skillId || req.skill_id;
    const norm = normalizeSkillName(req.name || req.skillName);

    let actualLevel = 0;
    if (reqId && byId.has(String(reqId))) actualLevel = byId.get(String(reqId));
    else if (norm && byName.has(norm)) actualLevel = byName.get(norm);

    const ratio = requiredLevel <= 0 ? 1 : Math.min(actualLevel / requiredLevel, 1);
    const entry = {
      name: req.name || req.skillName,
      category,
      requiredLevel,
      actualLevel,
      matchPercent: round1(ratio * 100),
      _ratio: ratio,
    };

    if (category === 'secondary') secondary.push(entry);
    else primary.push(entry);
  }

  const hasPrimary = primary.length > 0;
  const hasSecondary = secondary.length > 0;

  const primaryRaw = hasPrimary ? (primary.reduce((s, x) => s + x._ratio, 0) / primary.length) * 100 : 100;
  const secondaryRaw = hasSecondary ? (secondary.reduce((s, x) => s + x._ratio, 0) / secondary.length) * 100 : null;
  const overallRaw = hasSecondary ? 0.8 * primaryRaw + 0.2 * secondaryRaw : primaryRaw;

  const eps = 1e-9;
  let decision = 'eligible';
  let decisionLabel = 'Eligible';
  if (primaryRaw < 80 - eps) {
    decision = 'not_eligible';
    decisionLabel = 'Not eligible';
  } else if (hasSecondary && secondaryRaw < 50 - eps) {
    decision = 'conditional';
    decisionLabel = 'Conditional';
  }

  return {
    primaryMatch: round1(primaryRaw),
    secondaryMatch: hasSecondary ? round1(secondaryRaw) : null,
    overallScore: round1(overallRaw),
    decision,
    decisionLabel,
    skillBreakdown: [...primary, ...secondary].map(({ _ratio, ...rest }) => rest),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Resource Percentage Allocation Across Multiple Projects (Document 2)
// ─────────────────────────────────────────────────────────────────────────────

function toUtcDay(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).trim());
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function isoDay(d) {
  return d ? d.toISOString().slice(0, 10) : null;
}

export function countWorkingDays(startDate, endDate, holidays = []) {
  const start = toUtcDay(startDate);
  const end = toUtcDay(endDate);
  if (!start || !end || start.getTime() > end.getTime()) return 0;

  const holidaySet = new Set(
    (holidays || []).map((h) => isoDay(toUtcDay(typeof h === 'string' ? h : h?.date || h?.holiday_date))).filter(Boolean)
  );

  let count = 0;
  let cursor = start;
  while (cursor.getTime() <= end.getTime()) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidaySet.has(isoDay(cursor))) {
      count += 1;
    }
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1));
  }
  return count;
}

export function calculateTaskLoad(task, holidays = [], hoursPerDay = 8) {
  const startDate = task.startDate || task.start_date;
  const endDate = task.endDate || task.end_date || task.dueDate || task.due_date;
  const estimatedHours = Number(task.estimatedHours ?? task.estimateHrs ?? task.estimate_hrs ?? 0);
  const workingDays = countWorkingDays(startDate, endDate, holidays);
  const dailyLoadRaw = workingDays > 0 ? estimatedHours / workingDays : 0;
  const taskPercentRaw = hoursPerDay > 0 ? (dailyLoadRaw / hoursPerDay) * 100 : 0;

  return {
    id: task.id || null,
    projectName: task.projectName || task.project_name || task.title || 'Task',
    startDate: isoDay(toUtcDay(startDate)),
    endDate: isoDay(toUtcDay(endDate)),
    estimatedHours: round2(estimatedHours),
    workingDays,
    dailyLoadHours: round2(dailyLoadRaw),
    taskPercent: round2(taskPercentRaw),
    hasSchedulingConflict: dailyLoadRaw > hoursPerDay + 1e-9 || (estimatedHours > 0 && workingDays === 0),
    _rawDailyLoad: dailyLoadRaw,
  };
}

export function calculatePeriodAllocation({
  tasks = [],
  allocations = [],
  periodStart,
  periodEnd,
  holidays = [],
  leaveHours = 0,
  hoursPerDay = 8,
  actualHoursLogged = null,
} = {}) {
  const ps = toUtcDay(periodStart);
  const pe = toUtcDay(periodEnd);
  const periodWorkingDays = ps && pe ? countWorkingDays(ps, pe, holidays) : 0;
  const capacityHours = Math.max(0, periodWorkingDays * hoursPerDay - Math.max(0, Number(leaveHours || 0)));

  let totalHoursRaw = 0;
  const taskBreakdowns = [];
  const deadlineConflicts = [];

  for (const t of tasks || []) {
    const load = calculateTaskLoad(t, holidays, hoursPerDay);
    const si = toUtcDay(load.startDate);
    const ei = toUtcDay(load.endDate);
    let overlapDays = 0;
    if (si && ei && ps && pe) {
      const oStart = si.getTime() >= ps.getTime() ? si : ps;
      const oEnd = ei.getTime() <= pe.getTime() ? ei : pe;
      if (oStart.getTime() <= oEnd.getTime()) {
        overlapDays = countWorkingDays(oStart, oEnd, holidays);
      }
    }
    const hrsInP = load._rawDailyLoad * overlapDays;
    totalHoursRaw += hrsInP;
    if (load.hasSchedulingConflict) {
      deadlineConflicts.push({ taskId: load.id, projectName: load.projectName });
    }
    const { _rawDailyLoad, ...clean } = load;
    taskBreakdowns.push({ ...clean, overlapDays, hoursInPeriod: round2(hrsInP) });
  }

  if ((!tasks || tasks.length === 0) && allocations && allocations.length > 0 && ps && pe) {
    for (const a of allocations) {
      if (a.status === 'RELEASED') continue;
      const ai = toUtcDay(a.fromDate || a.from_date);
      const ae = toUtcDay(a.toDate || a.to_date);
      if (!ai || !ae) continue;
      const oStart = ai.getTime() >= ps.getTime() ? ai : ps;
      const oEnd = ae.getTime() <= pe.getTime() ? ae : pe;
      const overlapDays = oStart.getTime() <= oEnd.getTime() ? countWorkingDays(oStart, oEnd, holidays) : 0;
      totalHoursRaw += ((hoursPerDay * Number(a.percent || 0)) / 100) * overlapDays;
    }
  }

  const totalPercentRaw = capacityHours > 0 ? (totalHoursRaw / capacityHours) * 100 : (totalHoursRaw > 0 ? 100 : 0);
  const freeHoursRaw = Math.max(0, capacityHours - totalHoursRaw);
  const freePercentRaw = Math.max(0, 100 - totalPercentRaw);

  let status = 'under_allocated';
  let warning = false;
  if (totalPercentRaw > 100 + 1e-9) {
    status = 'over_allocated';
    warning = true;
  } else if (Math.abs(totalPercentRaw - 100) <= 1e-9) {
    status = 'fully_allocated';
  }

  const out = {
    periodStart: isoDay(ps),
    periodEnd: isoDay(pe),
    periodWorkingDays,
    leaveHours: round2(Number(leaveHours || 0)),
    capacityHours: round2(capacityHours),
    totalHours: round2(totalHoursRaw),
    totalPercent: round2(totalPercentRaw),
    freeHours: round2(freeHoursRaw),
    freePercent: round2(freePercentRaw),
    status,
    warning,
    tasks: taskBreakdowns,
    deadlineConflicts,
  };

  if (actualHoursLogged !== null && actualHoursLogged !== undefined) {
    out.actualHoursLogged = round2(Number(actualHoursLogged));
    out.actualAllocationPercent = capacityHours > 0 ? round2((Number(actualHoursLogged) / capacityHours) * 100) : 0;
  }
  return out;
}



