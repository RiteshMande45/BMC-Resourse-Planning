import { axiosClient } from '../axiosClient';
import { ENDPOINTS } from '../endpoints';
import { mockDelay } from '../../mocks';
import { MOCK_EMPLOYEES } from '../../mocks/employees';
import { MOCK_ALLOCATIONS } from '../../mocks/allocations';
import { MOCK_LEAVES } from '../../mocks/leaves';
import { getManagedEmployees } from '../../utils/userStore';
import { calculatePeriodAllocation, countWorkingDays } from '../../utils/calculations';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

export function normalizeEmployee(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    userId: raw.user_id || raw.userId,
    name: raw.name,
    email: raw.email,
    type: raw.type,
    designation: raw.designation || 'Specialist',
    weeklyHours: Number(raw.weekly_hours || raw.weeklyHours || 40),
    internEnd: raw.intern_end || raw.internEnd,
    hasSkillsForm: raw.has_skills_form !== undefined ? raw.has_skills_form : raw.hasSkillsForm,
    skills: raw.skills || [],
    freePct: Number(raw.free_pct || raw.freePct || 0),
    availability: raw.availability || (raw.freePct >= 100 ? 'available' : raw.freePct > 0 ? 'partially_available' : 'fully_allocated'),
    currentProjects: raw.current_projects || ['BMC Control-M'],
  };
}

export async function getEmployees(filters = {}) {
  if (USE_MOCK) {
    let list = getManagedEmployees();

    if (filters.skill) {
      const q = filters.skill.toLowerCase();
      list = list.filter((e) =>
        (e.skills || []).some((s) => s.name?.toLowerCase().includes(q))
      );
    }
    if (filters.minFree) {
      list = list.filter((e) => Number(e.freePct || 0) >= Number(filters.minFree));
    }
    if (filters.onBench) {
      list = list.filter((e) => Number(e.freePct || 0) >= 40);
    }

    return mockDelay(list.map(normalizeEmployee));
  }

  const { data } = await axiosClient.get(ENDPOINTS.employees.list, { params: filters });
  const list = Array.isArray(data) ? data : data.employees || [];
  return list.map(normalizeEmployee);
}

export async function getEmployeeById(id) {
  if (USE_MOCK) {
    const found = getManagedEmployees().find((e) => e.id === id);
    return mockDelay(found ? normalizeEmployee(found) : null);
  }
  const { data } = await axiosClient.get(ENDPOINTS.employees.detail(id));
  return normalizeEmployee(data.employee || data);
}

/**
 * Returns week-by-week booked % for next 8 weeks (MG-8)
 */
export async function getEmployeeAvailability(weeks = 8) {
  if (USE_MOCK) {
    const weekLabels = ['W1', 'W2', 'W3', 'W4', 'W1', 'W2', 'W3', 'W4'].slice(0, weeks);
    const monthGroups = [
      { label: 'Nov 2026', span: Math.min(4, weeks) },
      ...(weeks > 4 ? [{ label: 'Dec 2026', span: weeks - 4 }] : []),
    ];

    const startMonday = new Date(Date.UTC(2026, 10, 2)); // 2026-11-02 (Mon)
    const featuredIds = ['emp-iyer', 'emp-desai', 'emp-rao', 'emp-nair', 'emp-joshi', 'emp-4', 'emp-8', 'emp-10'];
    const allEmps = getManagedEmployees();
    const targetEmps = featuredIds
      .map((id) => allEmps.find((e) => e.id === id))
      .filter(Boolean);

    const people = targetEmps.map((emp) => {
      const empAllocs = MOCK_ALLOCATIONS.filter(
        (a) => (a.employeeId || a.employee_id) === emp.id && a.status !== 'RELEASED'
      );
      const empLeaves = MOCK_LEAVES.filter(
        (lv) => lv.employeeId === emp.id && (lv.status === 'approved' || lv.status === 'applied')
      );

      let firstLeaveWeek = null;
      const weekPcts = [];

      for (let w = 0; w < weeks; w += 1) {
        const ws = new Date(startMonday);
        ws.setUTCDate(ws.getUTCDate() + w * 7);
        const we = new Date(ws);
        we.setUTCDate(we.getUTCDate() + 6);
        const wsIso = ws.toISOString().slice(0, 10);
        const weIso = we.toISOString().slice(0, 10);

        let leaveHours = 0;
        for (const lv of empLeaves) {
          const lStart = lv.fromDate > wsIso ? lv.fromDate : wsIso;
          const lEnd = lv.toDate < weIso ? lv.toDate : weIso;
          const days = countWorkingDays(lStart, lEnd);
          if (days > 0) {
            leaveHours += days * (lv.halfDay ? 4 : 8);
            if (firstLeaveWeek === null) firstLeaveWeek = w + 1;
          }
        }

        const summary = calculatePeriodAllocation({
          allocations: empAllocs,
          periodStart: wsIso,
          periodEnd: weIso,
          leaveHours,
          hoursPerDay: Number(emp.weeklyHours || 40) / 5,
        });

        weekPcts.push(Math.round(summary.totalPercent));
      }

      return {
        id: emp.id,
        name: emp.name,
        designation: emp.designation,
        weeks: weekPcts,
        leaveWeek: firstLeaveWeek,
      };
    });

    return mockDelay({ weekLabels, monthGroups, people });
  }

  const { data } = await axiosClient.get(ENDPOINTS.employees.availability('all'), { params: { weeks } });
  return data;
}

export async function getEmployeeAvailabilityDetail(employeeId, params = {}) {
  if (USE_MOCK) {
    const emp = getManagedEmployees().find((e) => e.id === employeeId);
    const empAllocs = MOCK_ALLOCATIONS.filter(
      (a) => (a.employeeId || a.employee_id) === employeeId && a.status !== 'RELEASED'
    );
    const periodSummary = calculatePeriodAllocation({
      allocations: empAllocs,
      periodStart: params.periodStart || '2026-11-02',
      periodEnd: params.periodEnd || '2026-11-08',
      leaveHours: Number(params.leaveHours || 0),
      hoursPerDay: Number(emp?.weeklyHours || 40) / 5,
    });
    return mockDelay({ employee: emp, periodSummary });
  }
  const { data } = await axiosClient.get(ENDPOINTS.employees.availability(employeeId), { params });
  return data;
}

