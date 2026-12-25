const pool = require('../config/db');
const {
  calculateMultiWeekAllocation,
  calculatePeriodAllocation,
  countWorkingDays,
} = require('../services/allocationCalculatorService');
const { SKILL_LEVEL_LABELS } = require('../services/skillMatchService');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchHolidaysFromDb() {
  try {
    const res = await pool.query('SELECT holiday_date FROM holidays');
    return res.rows.map((r) => r.holiday_date);
  } catch (err) {
    if (err.code === '42P01') return [];
    throw err;
  }
}

function getMondayOfWeek(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  utc.setUTCDate(utc.getUTCDate() + diff);
  return utc;
}

function formatMonthLabel(date) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

const getEmployees = async (req, res) => {
  const { skill, minFree, onBench, type } = req.query;

  try {
    const conditions = ['u.is_active = TRUE'];
    const params = [];

    if (type) {
      params.push(type);
      conditions.push(`e.type = $${params.length}`);
    }

    const empRes = await pool.query(
      `SELECT e.id, e.user_id, u.name, u.email, u.role, e.type, e.designation,
              COALESCE(e.weekly_hours, 40) AS weekly_hours, e.joined_on, e.intern_end
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.name ASC`,
      params
    );

    const employees = empRes.rows;
    if (employees.length === 0) return res.status(200).json([]);

    const empIds = employees.map((e) => e.id);
    const [skillsRes, allocsRes] = await Promise.all([
      pool.query(
        `SELECT es.employee_id, es.skill_id, s.name, s.category, es.level, es.years
         FROM employee_skills es
         JOIN skills s ON s.id = es.skill_id
         WHERE es.employee_id = ANY($1::uuid[])
         ORDER BY es.level DESC, s.name ASC`,
        [empIds]
      ),
      pool.query(
        `SELECT a.*, p.name AS project_name
         FROM allocations a
         JOIN projects p ON p.id = a.project_id
         WHERE a.employee_id = ANY($1::uuid[])`,
        [empIds]
      ),
    ]);

    const skillsByEmp = new Map();
    for (const s of skillsRes.rows) {
      const k = String(s.employee_id);
      if (!skillsByEmp.has(k)) skillsByEmp.set(k, []);
      skillsByEmp.get(k).push({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        level: Number(s.level || 0),
        levelLabel: SKILL_LEVEL_LABELS[Number(s.level || 0)] || String(s.level),
        years: Number(s.years || 0),
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const allocsByEmp = new Map();
    for (const a of allocsRes.rows) {
      const k = String(a.employee_id);
      if (!allocsByEmp.has(k)) allocsByEmp.set(k, []);
      allocsByEmp.get(k).push(a);
    }

    let list = employees.map((emp) => {
      const k = String(emp.id);
      const empSkills = skillsByEmp.get(k) || [];
      const empAllocs = allocsByEmp.get(k) || [];

      const activeAllocs = empAllocs.filter((a) => {
        if (a.status === 'RELEASED') return false;
        const from = String(a.from_date).slice(0, 10);
        const to = String(a.to_date).slice(0, 10);
        return today >= from && today <= to;
      });

      const allocatedPct = activeAllocs.reduce((sum, a) => sum + Number(a.percent || 0), 0);
      const freePct = Math.max(0, 100 - allocatedPct);
      const availability =
        allocatedPct > 100
          ? 'over_allocated'
          : freePct >= 100
          ? 'available'
          : freePct > 0
          ? 'partially_available'
          : 'fully_allocated';

      return {
        ...emp,
        has_skills_form: empSkills.length > 0,
        skills: empSkills,
        allocated_pct: allocatedPct,
        free_pct: freePct,
        availability,
        current_projects: [...new Set(activeAllocs.map((a) => a.project_name))],
      };
    });

    if (skill) {
      const q = String(skill).trim().toLowerCase();
      list = list.filter((e) =>
        e.skills.some((s) => String(s.name || '').toLowerCase().includes(q))
      );
    }
    if (minFree !== undefined && minFree !== '') {
      const minVal = Number(minFree);
      list = list.filter((e) => e.free_pct >= minVal);
    }
    if (onBench === 'true' || onBench === true) {
      list = list.filter((e) => e.free_pct >= 40);
    }

    return res.status(200).json(list);
  } catch (error) {
    console.error('Error fetching employees:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getEmployeeById = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid employee ID format' });
  }

  try {
    const empRes = await pool.query(
      `SELECT e.id, e.user_id, u.name, u.email, u.role, e.type, e.designation,
              COALESCE(e.weekly_hours, 40) AS weekly_hours, e.joined_on, e.intern_end
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE e.id = $1`,
      [id]
    );
    if (empRes.rows.length === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }
    const emp = empRes.rows[0];

    const [skillsRes, allocsRes, tasksRes] = await Promise.all([
      pool.query(
        `SELECT es.skill_id, s.name, s.category, es.level, es.years
         FROM employee_skills es
         JOIN skills s ON s.id = es.skill_id
         WHERE es.employee_id = $1
         ORDER BY es.level DESC, s.name ASC`,
        [id]
      ),
      pool.query(
        `SELECT a.*, p.name AS project_name
         FROM allocations a
         JOIN projects p ON p.id = a.project_id
         WHERE a.employee_id = $1
         ORDER BY a.from_date ASC`,
        [id]
      ),
      pool.query(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         WHERE t.assignee_id = $1
         ORDER BY t.due_date ASC`,
        [id]
      ),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const activeAllocs = allocsRes.rows.filter((a) => {
      if (a.status === 'RELEASED') return false;
      const from = String(a.from_date).slice(0, 10);
      const to = String(a.to_date).slice(0, 10);
      return today >= from && today <= to;
    });

    const allocatedPct = activeAllocs.reduce((sum, a) => sum + Number(a.percent || 0), 0);
    const freePct = Math.max(0, 100 - allocatedPct);

    return res.status(200).json({
      ...emp,
      has_skills_form: skillsRes.rows.length > 0,
      skills: skillsRes.rows.map((s) => ({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        level: Number(s.level || 0),
        levelLabel: SKILL_LEVEL_LABELS[Number(s.level || 0)] || String(s.level),
        years: Number(s.years || 0),
      })),
      allocations: allocsRes.rows,
      tasks: tasksRes.rows,
      allocated_pct: allocatedPct,
      free_pct: freePct,
      current_projects: [...new Set(activeAllocs.map((a) => a.project_name))],
    });
  } catch (error) {
    console.error('Error fetching employee detail:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

/**
 * Returns week-by-week booked % matrix across all active employees.
 * Matches frontend `getEmployeeAvailability(weeks)` contract: { weekLabels, monthGroups, people }.
 */
const getAllEmployeesAvailability = async (req, res) => {
  const weeks = Math.max(1, Math.min(26, Number(req.query.weeks || 8)));
  const startMonday = getMondayOfWeek(req.query.startDate);

  try {
    const [empRes, allocsRes, tasksRes, leavesRes, holidays] = await Promise.all([
      pool.query(
        `SELECT e.id, u.name, e.designation, COALESCE(e.weekly_hours, 40) AS weekly_hours
         FROM employees e
         JOIN users u ON u.id = e.user_id
         WHERE u.is_active = TRUE
         ORDER BY u.name ASC`
      ),
      pool.query(
        `SELECT a.*, p.name AS project_name
         FROM allocations a
         JOIN projects p ON p.id = a.project_id`
      ),
      pool.query(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         WHERE t.assignee_id IS NOT NULL`
      ),
      pool.query(
        `SELECT * FROM leaves WHERE status IN ('applied', 'approved')`
      ),
      fetchHolidaysFromDb(),
    ]);

    const weekLabels = [];
    const monthCounts = new Map();
    const weekRanges = [];

    for (let w = 0; w < weeks; w += 1) {
      const ws = new Date(startMonday);
      ws.setUTCDate(ws.getUTCDate() + w * 7);
      const we = new Date(ws);
      we.setUTCDate(we.getUTCDate() + 6);
      weekRanges.push({ start: ws.toISOString().slice(0, 10), end: we.toISOString().slice(0, 10) });

      const monthLabel = formatMonthLabel(ws);
      monthCounts.set(monthLabel, (monthCounts.get(monthLabel) || 0) + 1);
      weekLabels.push(`W${(w % 4) + 1}`);
    }

    const monthGroups = Array.from(monthCounts.entries()).map(([label, span]) => ({ label, span }));

    const allocsByEmp = new Map();
    for (const a of allocsRes.rows) {
      const k = String(a.employee_id);
      if (!allocsByEmp.has(k)) allocsByEmp.set(k, []);
      allocsByEmp.get(k).push(a);
    }

    const tasksByEmp = new Map();
    for (const t of tasksRes.rows) {
      const k = String(t.assignee_id);
      if (!tasksByEmp.has(k)) tasksByEmp.set(k, []);
      tasksByEmp.get(k).push(t);
    }

    const leavesByEmp = new Map();
    for (const lv of leavesRes.rows) {
      const k = String(lv.employee_id);
      if (!leavesByEmp.has(k)) leavesByEmp.set(k, []);
      leavesByEmp.get(k).push(lv);
    }

    const people = empRes.rows.map((emp) => {
      const k = String(emp.id);
      const empAllocs = allocsByEmp.get(k) || [];
      const empTasks = tasksByEmp.get(k) || [];
      const empLeaves = leavesByEmp.get(k) || [];
      const hoursPerDay = Number(emp.weekly_hours || 40) / 5;

      const leaveHoursByWeek = {};
      let firstLeaveWeek = null;

      weekRanges.forEach((wr, idx) => {
        let lvHrs = 0;
        for (const lv of empLeaves) {
          const lStart = new Date(lv.from_date) > new Date(wr.start) ? lv.from_date : wr.start;
          const lEnd = new Date(lv.to_date) < new Date(wr.end) ? lv.to_date : wr.end;
          const days = countWorkingDays(lStart, lEnd, holidays);
          if (days > 0) {
            lvHrs += days * (lv.half_day ? 4 : 8);
            if (firstLeaveWeek === null) firstLeaveWeek = idx + 1;
          }
        }
        leaveHoursByWeek[idx] = lvHrs;
      });

      const weeklySummary = calculateMultiWeekAllocation({
        tasks: empTasks.length > 0 ? empTasks : [],
        allocations: empTasks.length > 0 ? [] : empAllocs,
        startDate: startMonday.toISOString().slice(0, 10),
        weeks,
        holidays,
        leaveHoursByWeek,
        hoursPerDay,
      });

      return {
        id: emp.id,
        name: emp.name,
        designation: emp.designation || 'Specialist',
        weeks: weeklySummary.map((w) => Math.round(w.totalPercent)),
        weeklyDetails: weeklySummary,
        leaveWeek: firstLeaveWeek,
      };
    });

    return res.status(200).json({
      weekLabels,
      monthGroups,
      people,
    });
  } catch (error) {
    console.error('Error computing all employees availability:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

/**
 * Returns detailed multi-project planned vs actual availability for one employee
 * using the Resource Percentage Allocation Across Multiple Projects specification.
 */
const getEmployeeAvailability = async (req, res) => {
  const { id } = req.params;
  if (id === 'all') {
    return getAllEmployeesAvailability(req, res);
  }
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid employee ID format' });
  }

  const weeks = Math.max(1, Math.min(26, Number(req.query.weeks || 4)));
  const startMonday = getMondayOfWeek(req.query.startDate || req.query.periodStart);
  const periodStart = req.query.periodStart || startMonday.toISOString().slice(0, 10);
  const defaultEnd = new Date(startMonday);
  defaultEnd.setUTCDate(defaultEnd.getUTCDate() + weeks * 7 - 1);
  const periodEnd = req.query.periodEnd || defaultEnd.toISOString().slice(0, 10);

  try {
    const empRes = await pool.query(
      `SELECT e.id, u.name, e.designation, COALESCE(e.weekly_hours, 40) AS weekly_hours
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE e.id = $1`,
      [id]
    );
    if (empRes.rows.length === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }
    const emp = empRes.rows[0];
    const hoursPerDay = Number(emp.weekly_hours || 40) / 5;

    const [tasksRes, allocsRes, leavesRes, timeEntriesRes, holidays] = await Promise.all([
      pool.query(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         WHERE t.assignee_id = $1`,
        [id]
      ),
      pool.query(
        `SELECT a.*, p.name AS project_name
         FROM allocations a
         JOIN projects p ON p.id = a.project_id
         WHERE a.employee_id = $1`,
        [id]
      ),
      pool.query(
        `SELECT * FROM leaves
         WHERE employee_id = $1 AND status IN ('applied', 'approved')`,
        [id]
      ),
      pool.query(
        `SELECT work_date, hours FROM time_entries
         WHERE employee_id = $1 AND work_date BETWEEN $2 AND $3`,
        [id, periodStart, periodEnd]
      ),
      fetchHolidaysFromDb(),
    ]);

    let periodLeaveHours = 0;
    for (const lv of leavesRes.rows) {
      const lStart = new Date(lv.from_date) > new Date(periodStart) ? lv.from_date : periodStart;
      const lEnd = new Date(lv.to_date) < new Date(periodEnd) ? lv.to_date : periodEnd;
      periodLeaveHours += countWorkingDays(lStart, lEnd, holidays) * (lv.half_day ? 4 : 8);
    }

    const totalActualHours = timeEntriesRes.rows.reduce((sum, te) => sum + Number(te.hours || 0), 0);

    const leaveHoursByWeek = {};
    const actualHoursByWeek = {};

    for (let w = 0; w < weeks; w += 1) {
      const ws = new Date(startMonday);
      ws.setUTCDate(ws.getUTCDate() + w * 7);
      const we = new Date(ws);
      we.setUTCDate(we.getUTCDate() + 6);
      const wsIso = ws.toISOString().slice(0, 10);
      const weIso = we.toISOString().slice(0, 10);

      let wLeave = 0;
      for (const lv of leavesRes.rows) {
        const lStart = new Date(lv.from_date) > ws ? lv.from_date : wsIso;
        const lEnd = new Date(lv.to_date) < we ? lv.to_date : weIso;
        wLeave += countWorkingDays(lStart, lEnd, holidays) * (lv.half_day ? 4 : 8);
      }
      leaveHoursByWeek[w] = wLeave;

      const wActual = timeEntriesRes.rows.reduce((sum, te) => {
        const d = String(te.work_date).slice(0, 10);
        return d >= wsIso && d <= weIso ? sum + Number(te.hours || 0) : sum;
      }, 0);
      actualHoursByWeek[w] = wActual;
    }

    const useTasks = tasksRes.rows.length > 0;
    const periodSummary = calculatePeriodAllocation({
      tasks: useTasks ? tasksRes.rows : [],
      allocations: useTasks ? [] : allocsRes.rows,
      periodStart,
      periodEnd,
      holidays,
      leaveHours: periodLeaveHours,
      hoursPerDay,
      actualHoursLogged: totalActualHours,
    });

    const weeklyBreakdown = calculateMultiWeekAllocation({
      tasks: useTasks ? tasksRes.rows : [],
      allocations: useTasks ? [] : allocsRes.rows,
      startDate: startMonday.toISOString().slice(0, 10),
      weeks,
      holidays,
      leaveHoursByWeek,
      actualHoursByWeek,
      hoursPerDay,
    });

    return res.status(200).json({
      employee: {
        id: emp.id,
        name: emp.name,
        designation: emp.designation,
        weeklyHours: Number(emp.weekly_hours || 40),
      },
      periodSummary,
      weeklyBreakdown,
    });
  } catch (error) {
    console.error('Error computing employee availability:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

module.exports = {
  getEmployees,
  getEmployeeById,
  getAllEmployeesAvailability,
  getEmployeeAvailability,
};
