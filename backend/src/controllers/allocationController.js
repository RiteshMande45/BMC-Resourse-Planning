const pool = require('../config/db');
const {
  calculatePeriodAllocation,
  calculateMultiWeekAllocation,
  checkAllocationRule,
  countWorkingDays,
} = require('../services/allocationCalculatorService');
const { calculateSkillMatchScore } = require('../services/skillMatchService');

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

async function evaluateEmployeeProjectSkills(employeeId, projectId) {
  let reqRes;
  try {
    reqRes = await pool.query(
      `SELECT ps.skill_id, s.name, ps.category, ps.required_level
       FROM project_skills ps
       JOIN skills s ON s.id = ps.skill_id
       WHERE ps.project_id = $1`,
      [projectId]
    );
  } catch (err) {
    if (err.code === '42703') {
      reqRes = await pool.query(
        `SELECT ps.skill_id, s.name, 'primary' AS category, 2 AS required_level
         FROM project_skills ps
         JOIN skills s ON s.id = ps.skill_id
         WHERE ps.project_id = $1`,
        [projectId]
      );
    } else {
      throw err;
    }
  }

  if (reqRes.rows.length === 0) return null;

  const empSkillsRes = await pool.query(
    `SELECT es.skill_id, s.name, es.level
     FROM employee_skills es
     JOIN skills s ON s.id = es.skill_id
     WHERE es.employee_id = $1`,
    [employeeId]
  );

  return calculateSkillMatchScore(
    reqRes.rows.map((r) => ({
      skillId: r.skill_id,
      name: r.name,
      category: r.category,
      requiredLevel: Number(r.required_level ?? 2),
    })),
    empSkillsRes.rows.map((s) => ({
      skillId: s.skill_id,
      name: s.name,
      level: Number(s.level ?? 0),
    }))
  );
}

const getAllocations = async (req, res) => {
  const projectId = req.query.project_id || req.query.projectId;
  const employeeId = req.query.employee_id || req.query.employeeId;
  const { from_date, to_date, status } = req.query;

  try {
    const conditions = [];
    const params = [];

    if (projectId) {
      params.push(projectId);
      conditions.push(`a.project_id = $${params.length}`);
    }
    if (employeeId) {
      params.push(employeeId);
      conditions.push(`a.employee_id = $${params.length}`);
    }
    if (from_date) {
      params.push(from_date);
      conditions.push(`a.to_date >= $${params.length}`);
    }
    if (to_date) {
      params.push(to_date);
      conditions.push(`a.from_date <= $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`COALESCE(a.status, 'ACTIVE') = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT a.*,
             u.name AS employee_name,
             p.name AS project_name,
             mu.name AS manager_name
      FROM allocations a
      JOIN employees e ON e.id = a.employee_id
      JOIN users u ON u.id = e.user_id
      JOIN projects p ON p.id = a.project_id
      LEFT JOIN employees me ON me.id = p.manager_id
      LEFT JOIN users mu ON mu.id = me.user_id
      ${whereClause}
      ORDER BY a.from_date ASC, a.created_at DESC
    `;

    const result = await pool.query(query, params);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error fetching allocations:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getAllocationById = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid allocation ID format' });
  }
  try {
    const result = await pool.query(
      `SELECT a.*, u.name AS employee_name, p.name AS project_name
       FROM allocations a
       JOIN employees e ON e.id = a.employee_id
       JOIN users u ON u.id = e.user_id
       JOIN projects p ON p.id = a.project_id
       WHERE a.id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Allocation not found' });
    }
    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching allocation:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const createAllocation = async (req, res) => {
  const body = req.body || {};
  const employeeId = body.employee_id || body.employeeId;
  const projectId = body.project_id || body.projectId;
  const role = body.role || 'Contributor';
  const percent = Number(body.percent ?? body.allocation_percentage ?? 100);
  const fromDate = body.from_date || body.fromDate;
  const toDate = body.to_date || body.toDate;
  const kind = body.kind || 'planned';
  const enforceSkillMatch = Boolean(body.enforceSkillMatch);

  if (!employeeId || !projectId || !fromDate || !toDate) {
    return res.status(400).json({
      message: 'employee_id, project_id, from_date, and to_date are required',
    });
  }

  try {
    const [empRes, existingRes] = await Promise.all([
      pool.query(
        `SELECT e.id, u.name FROM employees e JOIN users u ON u.id = e.user_id WHERE e.id = $1`,
        [employeeId]
      ),
      pool.query('SELECT * FROM allocations WHERE employee_id = $1', [employeeId]),
    ]);

    if (empRes.rows.length === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const employeeName = empRes.rows[0].name;
    const ruleCheck = checkAllocationRule(existingRes.rows, {
      fromDate,
      toDate,
      percent,
      employeeName,
    });

    if (!ruleCheck.valid) {
      return res.status(400).json({
        code: 'ALLOCATION_EXCEEDS_100',
        message: ruleCheck.message,
        date: ruleCheck.date,
        current: ruleCheck.current,
        total: ruleCheck.total,
      });
    }

    const skillMatch = await evaluateEmployeeProjectSkills(employeeId, projectId);
    if (enforceSkillMatch && skillMatch && skillMatch.decision === 'not_eligible') {
      return res.status(400).json({
        code: 'SKILL_MATCH_FAILED',
        message: `${employeeName} does not meet the minimum 80% primary skill match (${skillMatch.primaryMatch}%).`,
        skillMatch,
      });
    }

    const result = await pool.query(
      `INSERT INTO allocations (employee_id, project_id, role, percent, from_date, to_date, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [employeeId, projectId, role, percent, fromDate, toDate, kind]
    );

    return res.status(201).json({
      message: 'Resource allocated successfully',
      allocation: result.rows[0],
      skillMatch,
    });
  } catch (error) {
    console.error('Error creating allocation:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const updateAllocation = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid allocation ID format' });
  }

  const body = req.body || {};
  try {
    const existingAllocRes = await pool.query('SELECT * FROM allocations WHERE id = $1', [id]);
    if (existingAllocRes.rows.length === 0) {
      return res.status(404).json({ message: 'Allocation not found' });
    }
    const current = existingAllocRes.rows[0];

    const nextPercent = body.percent !== undefined ? Number(body.percent) : Number(current.percent);
    const nextFromDate = body.from_date || body.fromDate || current.from_date;
    const nextToDate = body.to_date || body.toDate || current.to_date;
    const nextRole = body.role !== undefined ? body.role : current.role;
    const nextKind = body.kind !== undefined ? body.kind : current.kind;
    const nextStatus = body.status !== undefined ? body.status : (current.status || 'ACTIVE');

    if (nextStatus !== 'RELEASED') {
      const [empRes, allEmpAllocs] = await Promise.all([
        pool.query(
          `SELECT e.id, u.name FROM employees e JOIN users u ON u.id = e.user_id WHERE e.id = $1`,
          [current.employee_id]
        ),
        pool.query('SELECT * FROM allocations WHERE employee_id = $1', [current.employee_id]),
      ]);

      const ruleCheck = checkAllocationRule(
        allEmpAllocs.rows,
        {
          fromDate: nextFromDate,
          toDate: nextToDate,
          percent: nextPercent,
          employeeName: empRes.rows[0]?.name || 'This employee',
        },
        id
      );

      if (!ruleCheck.valid) {
        return res.status(400).json({
          code: 'ALLOCATION_EXCEEDS_100',
          message: ruleCheck.message,
          date: ruleCheck.date,
          current: ruleCheck.current,
          total: ruleCheck.total,
        });
      }
    }

    let updated;
    try {
      const result = await pool.query(
        `UPDATE allocations
         SET role = $1,
             percent = $2,
             from_date = $3,
             to_date = $4,
             kind = $5,
             status = $6,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $7
         RETURNING *`,
        [nextRole, nextPercent, nextFromDate, nextToDate, nextKind, nextStatus, id]
      );
      updated = result.rows[0];
    } catch (err) {
      if (err.code === '42703') {
        const result = await pool.query(
          `UPDATE allocations
           SET role = $1,
               percent = $2,
               from_date = $3,
               to_date = $4,
               kind = $5,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $6
           RETURNING *`,
          [nextRole, nextPercent, nextFromDate, nextToDate, nextKind, id]
        );
        updated = result.rows[0];
      } else {
        throw err;
      }
    }

    return res.status(200).json({
      message: 'Allocation updated successfully',
      allocation: updated,
    });
  } catch (error) {
    console.error('Error updating allocation:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const deleteAllocation = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid allocation ID format' });
  }
  try {
    const result = await pool.query('DELETE FROM allocations WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Allocation not found' });
    return res.status(200).json({ message: 'Resource allocation removed successfully' });
  } catch (error) {
    console.error('Error deleting allocation:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

/**
 * Calculates multi-project resource percentage allocation, capacity, free hours,
 * over-allocation warnings, and deadline conflicts for a reporting period or multi-week horizon.
 */
const calculateResourceAllocation = async (req, res) => {
  const body = req.body || {};
  const employeeId = body.employee_id || body.employeeId || null;
  let tasks = body.tasks;
  let allocations = body.allocations;
  let holidays = body.holidays;
  let leaveHours = body.leaveHours;
  let actualHoursLogged = body.actualHoursLogged ?? null;

  const periodStart = body.periodStart || body.period_start || body.startDate || body.start_date;
  const periodEnd = body.periodEnd || body.period_end;
  const hoursPerDay = Number(body.hoursPerDay || 8);
  const weeks = body.weeks ? Number(body.weeks) : null;

  try {
    if (!Array.isArray(holidays)) {
      holidays = await fetchHolidaysFromDb();
    }

    if (employeeId && (!Array.isArray(tasks) && !Array.isArray(allocations))) {
      const [tasksRes, allocsRes, leavesRes, timeRes] = await Promise.all([
        pool.query(
          `SELECT t.*, p.name AS project_name
           FROM tasks t
           JOIN projects p ON p.id = t.project_id
           WHERE t.assignee_id = $1`,
          [employeeId]
        ),
        pool.query(
          `SELECT a.*, p.name AS project_name
           FROM allocations a
           JOIN projects p ON p.id = a.project_id
           WHERE a.employee_id = $1`,
          [employeeId]
        ),
        pool.query(
          `SELECT * FROM leaves
           WHERE employee_id = $1 AND status IN ('applied', 'approved')`,
          [employeeId]
        ),
        periodStart && periodEnd
          ? pool.query(
              `SELECT COALESCE(SUM(hours), 0) AS total_hours
               FROM time_entries
               WHERE employee_id = $1 AND work_date BETWEEN $2 AND $3`,
              [employeeId, periodStart, periodEnd]
            )
          : Promise.resolve({ rows: [{ total_hours: 0 }] }),
      ]);

      tasks = tasksRes.rows;
      allocations = allocsRes.rows;

      if (leaveHours === undefined && periodStart && periodEnd) {
        let computedLeaveHours = 0;
        for (const lv of leavesRes.rows) {
          const lStart = new Date(lv.from_date) > new Date(periodStart) ? lv.from_date : periodStart;
          const lEnd = new Date(lv.to_date) < new Date(periodEnd) ? lv.to_date : periodEnd;
          computedLeaveHours += countWorkingDays(lStart, lEnd, holidays) * (lv.half_day ? 4 : 8);
        }
        leaveHours = computedLeaveHours;
      }

      if (actualHoursLogged === null && periodStart && periodEnd) {
        actualHoursLogged = Number(timeRes.rows[0]?.total_hours || 0);
      }
    }

    const periodSummary = periodStart && periodEnd
      ? calculatePeriodAllocation({
          tasks: tasks || [],
          allocations: allocations || [],
          periodStart,
          periodEnd,
          holidays,
          leaveHours: Number(leaveHours || 0),
          hoursPerDay,
          actualHoursLogged,
        })
      : null;

    const weeklyBreakdown = weeks && (body.startDate || body.start_date || periodStart)
      ? calculateMultiWeekAllocation({
          tasks: tasks || [],
          allocations: allocations || [],
          startDate: body.startDate || body.start_date || periodStart,
          weeks,
          holidays,
          leaveHoursByWeek: body.leaveHoursByWeek || {},
          actualHoursByWeek: body.actualHoursByWeek || {},
          hoursPerDay,
        })
      : null;

    return res.status(200).json({
      periodSummary,
      weeklyBreakdown,
    });
  } catch (error) {
    console.error('Error calculating resource allocation:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

module.exports = {
  getAllocations,
  getAllocationById,
  createAllocation,
  updateAllocation,
  deleteAllocation,
  calculateResourceAllocation,
};
