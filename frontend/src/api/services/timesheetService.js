import dayjs from 'dayjs';
import { axiosClient } from '../axiosClient';
import { ENDPOINTS } from '../endpoints';
import { mockDelay } from '../../mocks';
import { MOCK_TIMESHEET_WEEKS, MOCK_TIME_ENTRIES } from '../../mocks/timesheets';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

let inMemoryWeeks = [...MOCK_TIMESHEET_WEEKS];
let inMemoryEntries = [...MOCK_TIME_ENTRIES];

function getWeekMonday(dateStr) {
  const d = dayjs(dateStr || new Date());
  const day = d.day(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  return d.add(diffToMon, 'day').format('YYYY-MM-DD');
}

export function normalizeTimesheetWeek(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    employeeId: raw.employee_id || raw.employeeId,
    employeeName: raw.employee_name || raw.employeeName,
    weekStart: raw.week_start || raw.weekStart,
    hoursLogged: Number(raw.hours_logged || raw.hoursLogged || 0),
    weeklyCapacity: Number(raw.weekly_capacity || raw.weeklyCapacity || 40),
    status: raw.status || 'draft',
    isOverCapacity: Boolean(raw.is_over_capacity || raw.isOverCapacity),
    returnNote: raw.return_note || raw.returnNote || null,
  };
}

export async function getTimesheetWeeks(filters = {}) {
  if (USE_MOCK) {
    let list = inMemoryWeeks;
    if (filters.employeeId) {
      list = list.filter((w) => w.employeeId === filters.employeeId);
    }
    if (filters.status) {
      list = list.filter((w) => w.status === filters.status);
    }
    return mockDelay(list.map(normalizeTimesheetWeek));
  }

  const { data } = await axiosClient.get(ENDPOINTS.timesheets.approve('all'));
  const list = Array.isArray(data) ? data : data.weeks || [];
  return list.map(normalizeTimesheetWeek);
}

export async function getTimeEntries(filters = {}) {
  if (USE_MOCK) {
    let list = inMemoryEntries;
    if (filters.employeeId) {
      list = list.filter((e) => e.employeeId === filters.employeeId);
    }
    return mockDelay(list);
  }

  const { data } = await axiosClient.get(ENDPOINTS.timeEntries.create, { params: filters });
  return data;
}

export async function createTimeEntry(entry) {
  // Client business rules check
  if (!entry.note || entry.note.trim().length < 10) {
    throw new Error('Timesheet note must be at least 10 characters long.');
  }
  const parsedHours = Number(entry.hours);
  if (!parsedHours || parsedHours <= 0 || parsedHours > 24) {
    throw new Error('Logged hours must be greater than 0 and up to 24 hours.');
  }

  if (USE_MOCK) {
    const workDate = entry.workDate || dayjs().format('YYYY-MM-DD');
    const employeeId = entry.employeeId || 'emp-4';
    const employeeName = entry.employeeName || 'Test Employee';
    const newEntry = {
      id: `te-${Date.now()}`,
      taskId: entry.taskId,
      taskTitle: entry.taskTitle || 'Task',
      employeeId,
      employeeName,
      workDate,
      hours: parsedHours,
      note: entry.note,
      reasonOverEstimate: entry.reasonOverEstimate || null,
      source: entry.source || 'app',
    };
    inMemoryEntries.unshift(newEntry);

    // Roll work entry into the matching employee + week record for Manager Timesheet Approvals
    const wkStart = getWeekMonday(workDate);
    let week = inMemoryWeeks.find(
      (w) => w.weekStart === wkStart && w.employeeId === employeeId
    );
    if (week) {
      week.hoursLogged = Number((Number(week.hoursLogged || 0) + parsedHours).toFixed(4));
      week.isOverCapacity = week.hoursLogged > Number(week.weeklyCapacity || 40) * 1.1;
    } else {
      week = {
        id: `tsw-${Date.now()}`,
        employeeId,
        employeeName,
        weekStart: wkStart,
        hoursLogged: parsedHours,
        weeklyCapacity: 40,
        status: 'submitted',
        isOverCapacity: parsedHours > 44,
      };
      inMemoryWeeks.unshift(week);
    }

    return mockDelay(newEntry, 200);
  }

  const { data } = await axiosClient.post(ENDPOINTS.timeEntries.create, entry);
  return data;
}

export async function submitWeek(weekStart, employeeId = 'emp-4', hoursLogged = null, employeeName = 'Test Employee') {
  if (USE_MOCK) {
    let week = inMemoryWeeks.find((w) => w.weekStart === weekStart && w.employeeId === employeeId);
    if (week) {
      week.status = 'submitted';
      if (hoursLogged !== null && hoursLogged !== undefined) {
        week.hoursLogged = Number(hoursLogged);
        week.isOverCapacity = week.hoursLogged > Number(week.weeklyCapacity || 40) * 1.1;
      }
    } else {
      const hrs = hoursLogged !== null && hoursLogged !== undefined ? Number(hoursLogged) : 40;
      week = {
        id: `tsw-${Date.now()}`,
        employeeId,
        employeeName,
        weekStart,
        hoursLogged: hrs,
        weeklyCapacity: 40,
        status: 'submitted',
        isOverCapacity: hrs > 44,
      };
      inMemoryWeeks.push(week);
    }
    return mockDelay(normalizeTimesheetWeek(week), 350);
  }

  const { data } = await axiosClient.post(ENDPOINTS.timesheets.submit(weekStart), {
    hoursLogged,
  });
  return normalizeTimesheetWeek(data);
}

export async function approveTimesheet(weekId) {
  if (USE_MOCK) {
    const week = inMemoryWeeks.find((w) => w.id === weekId);
    if (week) {
      week.status = 'approved';
    }
    return mockDelay({ success: true, week: normalizeTimesheetWeek(week) });
  }

  const { data } = await axiosClient.post(ENDPOINTS.timesheets.approve(weekId));
  return data;
}

export async function returnTimesheet(weekId, note) {
  if (!note || note.trim().length < 5) {
    throw new Error('A return reason note is required to return a timesheet.');
  }

  if (USE_MOCK) {
    const week = inMemoryWeeks.find((w) => w.id === weekId);
    if (week) {
      week.status = 'returned';
      week.returnNote = note;
    }
    return mockDelay({ success: true, week: normalizeTimesheetWeek(week) });
  }

  const { data } = await axiosClient.post(ENDPOINTS.timesheets.return(weekId), { note });
  return data;
}

