import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

const DAY_COUNT = 7;

/**
 * Checks whether a YYYY-MM-DD date falls inside any approved leave window.
 */
function isDateOnApprovedLeave(dateStr, approvedLeaves = []) {
  const target = dayjs(dateStr);
  return approvedLeaves.some((leave) => {
    const status = String(leave?.status || '').toLowerCase();
    if (status && status !== 'approved') return false;
    const from = dayjs(leave.fromDate || leave.from_date);
    const to = dayjs(leave.toDate || leave.to_date);
    return (
      from.isValid() &&
      to.isValid() &&
      target.isSameOrAfter(from, 'day') &&
      target.isSameOrBefore(to, 'day')
    );
  });
}

/**
 * Computes effective allocation end date considering early release date.
 */
export function getEffectiveAllocationEnd(alloc) {
  const toDate = alloc?.toDate || alloc?.to_date;
  const releasedDate = alloc?.releasedDate || alloc?.released_date;
  if (releasedDate && toDate) {
    return dayjs(releasedDate).isBefore(dayjs(toDate), 'day') ? releasedDate : toDate;
  }
  return releasedDate || toDate || null;
}

/**
 * Automatically fills a 7-day (Mon–Sun) timesheet matrix for a given weekStart
 * based on each allocation's fromDate, toDate / releasedDate, allocation %,
 * matching employee tasks, and approved leaves.
 */
export function buildAutoFilledWeekRows({
  weekStart,
  allocations = [],
  tasks = [],
  leaves = [],
  dailyCapacityHours = 8,
}) {
  const start = dayjs(weekStart);
  if (!start.isValid()) return [];

  const activeAllocations = (allocations || []).filter((alloc) => {
    const pct = Number(alloc?.percent || 0);
    if (pct <= 0) return false;
    // Skip hard-released allocations only if they have no date window overlapping week
    const effEnd = getEffectiveAllocationEnd(alloc);
    if (alloc.status === 'RELEASED' && !effEnd) return false;
    return true;
  });

  return activeAllocations.map((alloc, idx) => {
    const projectId = alloc.projectId || alloc.project_id;
    const projectName = alloc.projectName || alloc.project_name || 'Assigned Project';
    const allocFrom = dayjs(alloc.fromDate || alloc.from_date);
    const effEndStr = getEffectiveAllocationEnd(alloc);
    const allocEnd = effEndStr ? dayjs(effEndStr) : null;
    const pct = Number(alloc.percent || 0);
    const dailyPlanned = Number(((dailyCapacityHours * pct) / 100).toFixed(1));

    // Pick first open/active task on this project if available
    const projectTasks = (tasks || []).filter(
      (t) =>
        (projectId && (t.projectId === projectId || t.project_id === projectId)) ||
        t.projectName === projectName
    );
    const primaryTask =
      projectTasks.find((t) => t.status === 'in_progress') ||
      projectTasks[0] ||
      null;

    const hours = Array.from({ length: DAY_COUNT }, (_, dayIdx) => {
      // Weekend (Sat=5, Sun=6) defaults to 0
      if (dayIdx >= 5) return 0;

      const currentDay = start.add(dayIdx, 'day');
      const currentStr = currentDay.format('YYYY-MM-DD');

      if (allocFrom.isValid() && currentDay.isBefore(allocFrom, 'day')) {
        return 0;
      }
      if (allocEnd && allocEnd.isValid() && currentDay.isAfter(allocEnd, 'day')) {
        return 0;
      }
      if (isDateOnApprovedLeave(currentStr, leaves)) {
        return 0;
      }

      return dailyPlanned;
    });

    return {
      id: `auto-${alloc.id || idx}`,
      projectId,
      project: projectName,
      task: primaryTask?.title || `${alloc.role || 'Project'} Delivery (${pct}%)`,
      allocationPercent: pct,
      fromDate: alloc.fromDate || alloc.from_date || null,
      effectiveEndDate: effEndStr,
      isReleased: Boolean(alloc.releasedDate || alloc.released_date || alloc.status === 'RELEASED'),
      autoFilled: true,
      hours,
    };
  });
}

/**
 * Formats decimal hours into clock-wise HH.MM string (e.g., 4.8 -> "4.48", 2.5 -> "2.30", 2.25 -> "2.15").
 */
export function formatClockHours(decimalHours = 0, { zeroAsZero = false } = {}) {
  const totalMinutes = Math.max(0, Math.round(Number(decimalHours || 0) * 60));
  if (zeroAsZero && totalMinutes === 0) return '0';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}.${String(mins).padStart(2, '0')}`;
}

/**
 * Parses a clock-wise HH.MM (or HH:MM) string into clamped decimal hours (0–24).
 * E.g. "2.30" -> 2.5, "2.15" -> 2.25, "4.48" -> 4.8.
 */
export function parseClockHoursToDecimal(rawValue) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) return 0;
  const str = String(rawValue).trim();
  if (!str) return 0;

  const normalized = str.replace(':', '.');
  if (!/^\d*\.?\d*$/.test(normalized)) return null;

  const [hrsRaw = '0', minsRaw] = normalized.split('.');
  const hrs = hrsRaw === '' ? 0 : parseInt(hrsRaw, 10);
  if (Number.isNaN(hrs)) return null;

  let mins = 0;
  if (minsRaw !== undefined && minsRaw !== '') {
    const padded = minsRaw.length === 1 ? `${minsRaw}0` : minsRaw.slice(0, 2);
    mins = parseInt(padded, 10);
    if (Number.isNaN(mins)) return null;
  }

  const totalMinutes = Math.min(24 * 60, Math.max(0, hrs * 60 + mins));
  return Number((totalMinutes / 60).toFixed(4));
}
