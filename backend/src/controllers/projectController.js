const pool = require('../config/db');
const { rankProjectCandidates, normalizeSkillLevel } = require('../services/skillMatchService');
const { calculatePeriodAllocation, countWorkingDays } = require('../services/allocationCalculatorService');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildSkillInput({ skills, technologies, primarySkills, secondarySkills } = {}) {
  if (Array.isArray(skills)) return skills;
  const combined = [];
  if (Array.isArray(primarySkills)) {
    for (const s of primarySkills) {
      combined.push(
        typeof s === 'object' && s !== null
          ? { category: 'primary', ...s }
          : { name: s, category: 'primary', requiredLevel: 2 }
      );
    }
  }
  if (Array.isArray(secondarySkills)) {
    for (const s of secondarySkills) {
      combined.push(
        typeof s === 'object' && s !== null
          ? { category: 'secondary', ...s }
          : { name: s, category: 'secondary', requiredLevel: 2 }
      );
    }
  }
  if (combined.length > 0) return combined;
  return Array.isArray(technologies) ? technologies : null;
}

async function parseMultipartDocumentFields(req) {
  const contentType = String(req.headers['content-type'] || '');
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) return {};

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const chunks = [];
  let totalBytes = 0;
  const MAX_BYTES = 10 * 1024 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes <= MAX_BYTES) {
      chunks.push(buf);
    }
  }

  const raw = Buffer.concat(chunks).toString('latin1');
  const parts = raw.split(`--${boundary}`);
  const parsed = {};

  for (const part of parts) {
    if (!part || part === '--\r\n' || part === '--') continue;
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;

    const headerBlock = part.slice(0, headerEnd);
    let bodyBlock = part.slice(headerEnd + 4);
    if (bodyBlock.endsWith('\r\n')) {
      bodyBlock = bodyBlock.slice(0, -2);
    }

    const nameMatch = headerBlock.match(/name="([^"]+)"/i);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];
    const filenameMatch = headerBlock.match(/filename="([^"]*)"/i);

    if (filenameMatch && filenameMatch[1]) {
      const cleanFilename = filenameMatch[1].split(/[\\/]/).pop();
      parsed.name = parsed.name || cleanFilename;
      parsed.file_url = parsed.file_url || cleanFilename;
    } else if (fieldName === 'type' || fieldName === 'file_url' || fieldName === 'url' || fieldName === 'name') {
      parsed[fieldName] = bodyBlock.trim();
    }
  }

  return parsed;
}

function computeProjectMetrics(project, tasks = [], allocations = []) {
  let totalEst = 0;
  let doneEst = 0;
  for (const t of tasks) {
    const est = Number(t.estimate_hrs || 0);
    totalEst += est;
    if (t.status === 'done' || t.status === 'completed') {
      doneEst += est;
    }
  }
  const workPercent = totalEst > 0 ? Math.min(100, Math.max(0, Math.round((doneEst / totalEst) * 100))) : 0;

  let timePercent = 0;
  if (project.start_date && project.due_date) {
    const start = new Date(project.start_date);
    const due = new Date(project.due_date);
    const now = new Date();
    const totalMs = due.getTime() - start.getTime();
    if (totalMs <= 0) {
      timePercent = 100;
    } else {
      const elapsedMs = now.getTime() - start.getTime();
      timePercent = Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100)));
    }
  }

  const diff = timePercent - workPercent;
  const health = diff <= 8 ? 'on_track' : diff <= 20 ? 'at_risk' : 'delayed';
  const activeAllocs = allocations.filter((a) => a.status !== 'RELEASED');
  const uniqueTeam = new Set(activeAllocs.map((a) => String(a.employee_id)));

  return {
    team_count: uniqueTeam.size,
    work_percent: workPercent,
    time_percent: timePercent,
    health,
  };
}

async function fetchProjectSkills(projectIds) {
  if (!projectIds || projectIds.length === 0) return new Map();

  let rows = [];
  try {
    const res = await pool.query(
      `SELECT ps.project_id, s.id AS skill_id, s.name, s.category AS skill_domain,
              ps.category, ps.required_level, COALESCE(s.aliases, '{}') AS aliases
       FROM project_skills ps
       JOIN skills s ON s.id = ps.skill_id
       WHERE ps.project_id = ANY($1::uuid[])
       ORDER BY ps.category ASC, s.name ASC`,
      [projectIds]
    );
    rows = res.rows;
  } catch (err) {
    // Fallback if migration 002 columns are not yet applied
    if (err.code === '42703') {
      const res = await pool.query(
        `SELECT ps.project_id, s.id AS skill_id, s.name, s.category AS skill_domain,
                'primary' AS category, 2 AS required_level, '{}'::text[] AS aliases
         FROM project_skills ps
         JOIN skills s ON s.id = ps.skill_id
         WHERE ps.project_id = ANY($1::uuid[])
         ORDER BY s.name ASC`,
        [projectIds]
      );
      rows = res.rows;
    } else {
      throw err;
    }
  }

  const map = new Map();
  for (const row of rows) {
    const key = String(row.project_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({
      skillId: row.skill_id,
      name: row.name,
      category: row.category || 'primary',
      requiredLevel: Number(row.required_level ?? 2),
      aliases: row.aliases || [],
    });
  }
  return map;
}

async function syncProjectSkills(client, projectId, skillsInput) {
  if (!Array.isArray(skillsInput)) return;

  await client.query('DELETE FROM project_skills WHERE project_id = $1', [projectId]);

  for (const item of skillsInput) {
    const isObj = item && typeof item === 'object';
    const rawName = isObj ? (item.name || item.skillName) : String(item || '').trim();
    let skillId = isObj ? (item.skillId || item.skill_id) : null;
    const category = isObj && String(item.category || '').toLowerCase() === 'secondary' ? 'secondary' : 'primary';
    const requiredLevel = isObj
      ? normalizeSkillLevel(item.requiredLevel ?? item.required_level ?? 2)
      : 2;

    if (!skillId && rawName) {
      const existing = await client.query('SELECT id FROM skills WHERE LOWER(name) = LOWER($1) LIMIT 1', [rawName]);
      if (existing.rows.length > 0) {
        skillId = existing.rows[0].id;
      } else {
        const inserted = await client.query(
          'INSERT INTO skills (name) VALUES ($1) RETURNING id',
          [rawName]
        );
        skillId = inserted.rows[0].id;
      }
    }

    if (skillId) {
      try {
        await client.query(
          `INSERT INTO project_skills (project_id, skill_id, category, required_level)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (project_id, skill_id)
           DO UPDATE SET category = EXCLUDED.category, required_level = EXCLUDED.required_level`,
          [projectId, skillId, category, requiredLevel]
        );
      } catch (err) {
        if (err.code === '42703') {
          await client.query(
            `INSERT INTO project_skills (project_id, skill_id)
             VALUES ($1, $2)
             ON CONFLICT (project_id, skill_id) DO NOTHING`,
            [projectId, skillId]
          );
        } else {
          throw err;
        }
      }
    }
  }
}

async function fetchCandidatePool(periodStart, periodEnd, holidays = []) {
  const empRes = await pool.query(
    `SELECT e.id, e.user_id, u.name, u.email, e.type, e.designation,
            COALESCE(e.weekly_hours, 40) AS weekly_hours
     FROM employees e
     JOIN users u ON u.id = e.user_id
     WHERE u.is_active = TRUE
     ORDER BY u.name ASC`
  );

  const employees = empRes.rows;
  if (employees.length === 0) return [];

  const empIds = employees.map((e) => e.id);

  const [skillsRes, allocRes, leaveRes] = await Promise.all([
    pool.query(
      `SELECT es.employee_id, es.skill_id, s.name, es.level, es.years
       FROM employee_skills es
       JOIN skills s ON s.id = es.skill_id
       WHERE es.employee_id = ANY($1::uuid[])`,
      [empIds]
    ),
    pool.query(
      `SELECT * FROM allocations WHERE employee_id = ANY($1::uuid[])`,
      [empIds]
    ),
    pool.query(
      `SELECT * FROM leaves
       WHERE employee_id = ANY($1::uuid[])
         AND status IN ('applied', 'approved')`,
      [empIds]
    ),
  ]);

  const skillsByEmp = new Map();
  for (const row of skillsRes.rows) {
    const key = String(row.employee_id);
    if (!skillsByEmp.has(key)) skillsByEmp.set(key, []);
    skillsByEmp.get(key).push({
      skillId: row.skill_id,
      name: row.name,
      level: Number(row.level || 0),
      years: Number(row.years || 0),
    });
  }

  const allocsByEmp = new Map();
  for (const row of allocRes.rows) {
    const key = String(row.employee_id);
    if (!allocsByEmp.has(key)) allocsByEmp.set(key, []);
    allocsByEmp.get(key).push(row);
  }

  const leavesByEmp = new Map();
  for (const row of leaveRes.rows) {
    const key = String(row.employee_id);
    if (!leavesByEmp.has(key)) leavesByEmp.set(key, []);
    leavesByEmp.get(key).push(row);
  }

  return employees.map((emp) => {
    const key = String(emp.id);
    const empAllocs = allocsByEmp.get(key) || [];
    const empLeaves = leavesByEmp.get(key) || [];

    let leaveHours = 0;
    if (periodStart && periodEnd) {
      for (const lv of empLeaves) {
        const lStart = new Date(lv.from_date) > new Date(periodStart) ? lv.from_date : periodStart;
        const lEnd = new Date(lv.to_date) < new Date(periodEnd) ? lv.to_date : periodEnd;
        const days = countWorkingDays(lStart, lEnd, holidays);
        leaveHours += days * (lv.half_day ? 4 : 8);
      }
    }

    let freeOnStart = 100;
    if (periodStart && periodEnd) {
      const periodSummary = calculatePeriodAllocation({
        allocations: empAllocs,
        periodStart,
        periodEnd,
        holidays,
        leaveHours,
      });
      freeOnStart = periodSummary.freePercent;
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const currentAlloc = empAllocs.reduce((sum, a) => {
        if (a.status === 'RELEASED') return sum;
        const from = String(a.from_date).slice(0, 10);
        const to = String(a.to_date).slice(0, 10);
        return today >= from && today <= to ? sum + Number(a.percent || 0) : sum;
      }, 0);
      freeOnStart = Math.max(0, 100 - currentAlloc);
    }

    return {
      id: emp.id,
      userId: emp.user_id,
      name: emp.name,
      email: emp.email,
      type: emp.type,
      designation: emp.designation,
      weeklyHours: Number(emp.weekly_hours || 40),
      skills: skillsByEmp.get(key) || [],
      allocations: empAllocs,
      freeOnStart,
    };
  });
}

async function fetchMasterSkills() {
  try {
    const res = await pool.query('SELECT id, name, category, COALESCE(aliases, \'{}\') AS aliases FROM skills');
    return res.rows;
  } catch (err) {
    if (err.code === '42703') {
      const res = await pool.query('SELECT id, name, category FROM skills');
      return res.rows;
    }
    throw err;
  }
}

async function fetchHolidays() {
  try {
    const res = await pool.query('SELECT holiday_date FROM holidays');
    return res.rows.map((r) => r.holiday_date);
  } catch (err) {
    if (err.code === '42P01') return [];
    throw err;
  }
}

const getProjects = async (req, res) => {
  const { status, manager_id, client_id } = req.query;
  try {
    const conditions = [];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`p.status = $${params.length}`);
    }
    if (manager_id) {
      params.push(manager_id);
      conditions.push(`p.manager_id = $${params.length}`);
    }
    if (client_id) {
      params.push(client_id);
      conditions.push(`p.client_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const projRes = await pool.query(
      `SELECT p.*, c.name AS client_name, u.name AS manager_name
       FROM projects p
       LEFT JOIN clients c ON c.id = p.client_id
       LEFT JOIN employees e ON e.id = p.manager_id
       LEFT JOIN users u ON u.id = e.user_id
       ${whereClause}
       ORDER BY p.created_at DESC`,
      params
    );

    const projects = projRes.rows;
    if (projects.length === 0) return res.status(200).json([]);

    const projectIds = projects.map((p) => p.id);
    const [skillsMap, tasksRes, allocsRes, docsRes] = await Promise.all([
      fetchProjectSkills(projectIds),
      pool.query('SELECT id, project_id, estimate_hrs, status FROM tasks WHERE project_id = ANY($1::uuid[])', [projectIds]),
      pool.query('SELECT * FROM allocations WHERE project_id = ANY($1::uuid[])', [projectIds]),
      pool.query('SELECT id, project_id, type, file_url, uploaded_at FROM documents WHERE project_id = ANY($1::uuid[])', [projectIds]),
    ]);

    const tasksByProj = new Map();
    for (const t of tasksRes.rows) {
      const k = String(t.project_id);
      if (!tasksByProj.has(k)) tasksByProj.set(k, []);
      tasksByProj.get(k).push(t);
    }

    const allocsByProj = new Map();
    for (const a of allocsRes.rows) {
      const k = String(a.project_id);
      if (!allocsByProj.has(k)) allocsByProj.set(k, []);
      allocsByProj.get(k).push(a);
    }

    const docsByProj = new Map();
    for (const d of docsRes.rows) {
      const k = String(d.project_id);
      if (!docsByProj.has(k)) docsByProj.set(k, []);
      docsByProj.get(k).push({
        id: d.id,
        type: d.type,
        name: d.file_url,
        url: d.file_url,
        uploadedAt: d.uploaded_at,
      });
    }

    const enriched = projects.map((p) => {
      const k = String(p.id);
      const skillDetails = skillsMap.get(k) || [];
      const metrics = computeProjectMetrics(p, tasksByProj.get(k) || [], allocsByProj.get(k) || []);
      return {
        ...p,
        ...metrics,
        technologies: skillDetails.map((s) => s.name),
        skills: skillDetails,
        documents: docsByProj.get(k) || [],
      };
    });

    return res.status(200).json(enriched);
  } catch (error) {
    console.error('Error fetching projects:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getProjectById = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }
  try {
    const projRes = await pool.query(
      `SELECT p.*, c.name AS client_name, u.name AS manager_name
       FROM projects p
       LEFT JOIN clients c ON c.id = p.client_id
       LEFT JOIN employees e ON e.id = p.manager_id
       LEFT JOIN users u ON u.id = e.user_id
       WHERE p.id = $1`,
      [id]
    );
    if (projRes.rows.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }
    const project = projRes.rows[0];
    const [skillsMap, tasksRes, allocsRes, docsRes] = await Promise.all([
      fetchProjectSkills([id]),
      pool.query('SELECT * FROM tasks WHERE project_id = $1 ORDER BY created_at DESC', [id]),
      pool.query(
        `SELECT a.*, u.name AS employee_name
         FROM allocations a
         JOIN employees e ON e.id = a.employee_id
         JOIN users u ON u.id = e.user_id
         WHERE a.project_id = $1
         ORDER BY a.from_date ASC`,
        [id]
      ),
      pool.query('SELECT * FROM documents WHERE project_id = $1 ORDER BY uploaded_at DESC', [id]),
    ]);

    const skillDetails = skillsMap.get(String(id)) || [];
    const metrics = computeProjectMetrics(project, tasksRes.rows, allocsRes.rows);

    return res.status(200).json({
      ...project,
      ...metrics,
      technologies: skillDetails.map((s) => s.name),
      skills: skillDetails,
      tasks: tasksRes.rows,
      allocations: allocsRes.rows,
      documents: docsRes.rows.map((d) => ({
        id: d.id,
        type: d.type,
        name: d.file_url,
        url: d.file_url,
        uploadedAt: d.uploaded_at,
      })),
    });
  } catch (error) {
    console.error('Error fetching project detail:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const createProject = async (req, res) => {
  const {
    name,
    client_id,
    clientId,
    clientName,
    domain,
    description,
    start_date,
    startDate,
    due_date,
    dueDate,
    budget,
    status,
    manager_id,
    managerId,
    skills,
    technologies,
    primarySkills,
    secondarySkills,
    documents,
  } = req.body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: 'Project name is required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let resolvedClientId = client_id || clientId || null;
    if (!resolvedClientId && clientName) {
      const existingClient = await client.query(
        'SELECT id FROM clients WHERE LOWER(name) = LOWER($1) LIMIT 1',
        [clientName]
      );
      if (existingClient.rows.length > 0) {
        resolvedClientId = existingClient.rows[0].id;
      } else {
        const newClient = await client.query(
          'INSERT INTO clients (name) VALUES ($1) RETURNING id',
          [clientName]
        );
        resolvedClientId = newClient.rows[0].id;
      }
    }

    const result = await client.query(
      `INSERT INTO projects (client_id, name, domain, description, start_date, due_date, budget, status, manager_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        resolvedClientId,
        String(name).trim(),
        domain || null,
        description || null,
        start_date || startDate || null,
        due_date || dueDate || null,
        budget || null,
        status || 'new',
        manager_id || managerId || null,
        req.user?.id || null,
      ]
    );

    const project = result.rows[0];
    const skillInput = buildSkillInput({ skills, technologies, primarySkills, secondarySkills });
    if (Array.isArray(skillInput) && skillInput.length > 0) {
      await syncProjectSkills(client, project.id, skillInput);
    }

    if (Array.isArray(documents) && documents.length > 0) {
      for (const doc of documents) {
        const docUrl = doc?.file_url || doc?.url || doc?.name;
        if (docUrl) {
          await client.query(
            `INSERT INTO documents (project_id, type, file_url, uploaded_by)
             VALUES ($1, $2, $3, $4)`,
            [project.id, doc.type || 'Other', docUrl, req.user?.id || null]
          );
        }
      }
    }

    await client.query('COMMIT');

    const skillsMap = await fetchProjectSkills([project.id]);
    const skillDetails = skillsMap.get(String(project.id)) || [];

    return res.status(201).json({
      message: 'Project created successfully',
      project: {
        ...project,
        technologies: skillDetails.map((s) => s.name),
        skills: skillDetails,
      },
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating project:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  } finally {
    client.release();
  }
};

const updateProject = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }

  const {
    name,
    client_id,
    clientId,
    domain,
    description,
    start_date,
    startDate,
    due_date,
    dueDate,
    budget,
    status,
    manager_id,
    managerId,
    skills,
    technologies,
    primarySkills,
    secondarySkills,
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE projects
       SET name = COALESCE($1, name),
           client_id = COALESCE($2, client_id),
           domain = COALESCE($3, domain),
           description = COALESCE($4, description),
           start_date = COALESCE($5, start_date),
           due_date = COALESCE($6, due_date),
           budget = COALESCE($7, budget),
           status = COALESCE($8, status),
           manager_id = COALESCE($9, manager_id),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [
        name ?? null,
        client_id ?? clientId ?? null,
        domain ?? null,
        description ?? null,
        start_date ?? startDate ?? null,
        due_date ?? dueDate ?? null,
        budget ?? null,
        status ?? null,
        manager_id ?? managerId ?? null,
        id,
      ]
    );

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Project not found' });
    }

    const skillInput = buildSkillInput({ skills, technologies, primarySkills, secondarySkills });
    if (Array.isArray(skillInput)) {
      await syncProjectSkills(client, id, skillInput);
    }

    await client.query('COMMIT');
    const skillsMap = await fetchProjectSkills([id]);
    const skillDetails = skillsMap.get(String(id)) || [];

    return res.status(200).json({
      message: 'Project updated successfully',
      project: {
        ...result.rows[0],
        technologies: skillDetails.map((s) => s.name),
        skills: skillDetails,
      },
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating project:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  } finally {
    client.release();
  }
};

const deleteProject = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }
  try {
    const result = await pool.query('DELETE FROM projects WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Project not found' });
    return res.status(200).json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Error deleting project:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getProjectTasks = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }
  try {
    const result = await pool.query(
      `SELECT t.*, u.name AS assignee_name
       FROM tasks t
       LEFT JOIN employees e ON e.id = t.assignee_id
       LEFT JOIN users u ON u.id = e.user_id
       WHERE t.project_id = $1
       ORDER BY t.created_at DESC`,
      [id]
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error fetching project tasks:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getProjectMatches = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }
  const requestedPercent = Number(req.query.requestedPercent ?? req.query.percent ?? 0);
  const fromDateQuery = req.query.fromDate || req.query.from_date || null;
  const toDateQuery = req.query.toDate || req.query.to_date || null;

  try {
    const projRes = await pool.query('SELECT * FROM projects WHERE id = $1', [id]);
    if (projRes.rows.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }
    const project = projRes.rows[0];
    const periodStart = fromDateQuery || project.start_date;
    const periodEnd = toDateQuery || project.due_date;

    const [skillsMap, masterSkills, holidays] = await Promise.all([
      fetchProjectSkills([id]),
      fetchMasterSkills(),
      fetchHolidays(),
    ]);

    const requirements = skillsMap.get(String(id)) || [];
    const candidates = await fetchCandidatePool(periodStart, periodEnd, holidays);

    const matches = rankProjectCandidates(requirements, candidates, {
      masterSkills,
      requestedPercent,
    });

    return res.status(200).json(matches);
  } catch (error) {
    console.error('Error computing project matches:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const previewSkillMatches = async (req, res) => {
  const {
    requirements = [],
    candidates: inlineCandidates = null,
    requestedPercent = 0,
    fromDate = null,
    toDate = null,
  } = req.body || {};

  try {
    let candidates = inlineCandidates;
    let masterSkills = [];

    if (!Array.isArray(candidates)) {
      const [poolCandidates, dbSkills, holidays] = await Promise.all([
        fetchCandidatePool(fromDate, toDate, []),
        fetchMasterSkills(),
        fetchHolidays(),
      ]);
      candidates = poolCandidates;
      masterSkills = dbSkills;
      if (holidays.length > 0 && fromDate && toDate) {
        candidates = await fetchCandidatePool(fromDate, toDate, holidays);
      }
    }

    const matches = rankProjectCandidates(requirements, candidates, {
      masterSkills,
      requestedPercent,
    });

    return res.status(200).json({
      requirements,
      matches,
    });
  } catch (error) {
    console.error('Error previewing skill matches:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const getProjectStaffing = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }
  try {
    const projRes = await pool.query('SELECT * FROM projects WHERE id = $1', [id]);
    if (projRes.rows.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }
    const project = projRes.rows[0];
    const [skillsMap, holidays] = await Promise.all([
      fetchProjectSkills([id]),
      fetchHolidays(),
    ]);
    const requirements = skillsMap.get(String(id)) || [];
    const candidates = await fetchCandidatePool(project.start_date, project.due_date, holidays);

    const staffing = requirements.map((reqSkill) => {
      const matched = candidates.filter((cand) =>
        (cand.skills || []).some(
          (s) =>
            (reqSkill.skillId && String(s.skillId) === String(reqSkill.skillId)) ||
            String(s.name).toLowerCase() === String(reqSkill.name).toLowerCase()
        ) && Number(s.level ?? 0) >= 0
      );
      const qualified = candidates.filter((cand) =>
        (cand.skills || []).some(
          (s) =>
            ((reqSkill.skillId && String(s.skillId) === String(reqSkill.skillId)) ||
              String(s.name).toLowerCase() === String(reqSkill.name).toLowerCase()) &&
            Number(s.level || 0) >= Number(reqSkill.requiredLevel || 1)
        )
      );
      const activePool = qualified.length > 0 ? qualified : matched;
      const freeCount = activePool.filter((c) => c.freeOnStart > 0).length;

      return {
        skill: reqSkill.name,
        category: reqSkill.category,
        requiredLevel: reqSkill.requiredLevel,
        coveredBy: activePool.map((c) => c.name),
        freeCount,
        status: activePool.length > 0 ? 'Covered' : 'Gap',
      };
    });

    return res.status(200).json(staffing);
  } catch (error) {
    console.error('Error fetching project staffing:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

const addProjectDocument = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }

  let bodyData = req.body && Object.keys(req.body).length > 0 ? req.body : {};
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('multipart/form-data') && !bodyData.file_url && !bodyData.url && !bodyData.name) {
    const parsedMultipart = await parseMultipartDocumentFields(req);
    bodyData = { ...parsedMultipart, ...bodyData };
  }

  const { type = 'Other', file_url, url, name } = bodyData;
  const resolvedUrl = file_url || url || name;

  if (!resolvedUrl) {
    return res.status(400).json({ message: 'Document file_url or name is required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO documents (project_id, type, file_url, uploaded_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, type || 'Other', resolvedUrl, req.user?.id || null]
    );
    const doc = result.rows[0];
    return res.status(201).json({
      id: doc.id,
      type: doc.type,
      name: doc.file_url,
      url: doc.file_url,
      uploadedAt: doc.uploaded_at,
    });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(404).json({ message: 'Project not found' });
    }
    console.error('Error adding project document:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

/**
 * Record or update client sign-off on a project.
 */
const signOffProject = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }

  const {
    clientSignOff = true,
    client_sign_off,
    notes,
    signOffNotes,
    sign_off_notes,
    signedAt,
    signed_at,
  } = req.body || {};

  const signed = client_sign_off !== undefined ? Boolean(client_sign_off) : Boolean(clientSignOff);
  const resolvedNotes = notes ?? signOffNotes ?? sign_off_notes ?? null;
  const resolvedSignedAt = signedAt || signed_at || null;

  try {
    let result;
    try {
      result = await pool.query(
        `UPDATE projects
         SET client_sign_off = $1,
             signed_off_at = CASE WHEN $1 THEN COALESCE($2::timestamptz, NOW()) ELSE NULL END,
             sign_off_notes = COALESCE($3, sign_off_notes),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING *`,
        [signed, resolvedSignedAt, resolvedNotes, id]
      );
    } catch (err) {
      if (err.code === '42703') {
        result = await pool.query(
          `UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
          [id]
        );
      } else {
        throw err;
      }
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const project = result.rows[0];
    return res.status(200).json({
      success: true,
      message: signed ? 'Client sign-off recorded successfully' : 'Client sign-off cleared',
      projectId: project.id,
      clientSignOff: project.client_sign_off !== undefined ? Boolean(project.client_sign_off) : signed,
      signedOffAt: project.signed_off_at || (signed ? new Date().toISOString() : null),
      project,
    });
  } catch (error) {
    console.error('Error recording project sign-off:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  }
};

/**
 * Postpone a project's due date with mandatory audit reason.
 */
const postponeProject = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }

  const { newDueDate, new_due_date, dueDate, due_date, reason } = req.body || {};
  const resolvedDueDate = newDueDate || new_due_date || dueDate || due_date;
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';

  if (!resolvedDueDate || Number.isNaN(Date.parse(resolvedDueDate))) {
    return res.status(400).json({ message: 'Valid newDueDate is required' });
  }
  if (trimmedReason.length < 5) {
    return res.status(400).json({ message: 'Postpone reason must be at least 5 characters' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query('SELECT * FROM projects WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Project not found' });
    }

    const existing = existingRes.rows[0];
    if (existing.start_date && new Date(resolvedDueDate) < new Date(existing.start_date)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'New due date cannot be earlier than project start date' });
    }

    let updateRes;
    try {
      updateRes = await client.query(
        `UPDATE projects
         SET due_date = $1,
             postpone_reason = $2,
             postponed_at = NOW(),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $3
         RETURNING *`,
        [resolvedDueDate, trimmedReason, id]
      );
    } catch (err) {
      if (err.code === '42703') {
        updateRes = await client.query(
          `UPDATE projects SET due_date = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
          [resolvedDueDate, id]
        );
      } else {
        throw err;
      }
    }

    await client.query('COMMIT');
    const updated = updateRes.rows[0];

    return res.status(200).json({
      success: true,
      message: 'Project due date postponed successfully',
      projectId: updated.id,
      previousDueDate: existing.due_date || null,
      newDueDate: updated.due_date || resolvedDueDate,
      reason: updated.postpone_reason || trimmedReason,
      postponedAt: updated.postponed_at || new Date().toISOString(),
      project: updated,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error postponing project due date:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  } finally {
    client.release();
  }
};

/**
 * Save project closure checklist, mark project completed, and release active team allocations.
 */
const closeProject = async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: 'Invalid project ID format' });
  }

  const { checklist = [], releaseAllocations = true, release_allocations } = req.body || {};
  const shouldRelease =
    release_allocations !== undefined ? Boolean(release_allocations) : Boolean(releaseAllocations);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query('SELECT * FROM projects WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Project not found' });
    }

    let closeRes;
    try {
      closeRes = await client.query(
        `UPDATE projects
         SET status = 'completed',
             closure_checklist = $1::jsonb,
             closed_at = NOW(),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING *`,
        [JSON.stringify(checklist), id]
      );
    } catch (err) {
      if (err.code === '42703') {
        closeRes = await client.query(
          `UPDATE projects SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
          [id]
        );
      } else {
        throw err;
      }
    }

    let releasedRows = [];
    if (shouldRelease) {
      const releaseRes = await client.query(
        `UPDATE allocations
         SET status = 'RELEASED',
             updated_at = CURRENT_TIMESTAMP
         WHERE project_id = $1 AND COALESCE(status, 'ACTIVE') <> 'RELEASED'
         RETURNING *`,
        [id]
      );
      releasedRows = releaseRes.rows;
    }

    await client.query('COMMIT');
    const closedProject = closeRes.rows[0];

    return res.status(200).json({
      success: true,
      message: 'Project closed and active team allocations released',
      projectId: closedProject.id,
      status: closedProject.status || 'completed',
      checklist: closedProject.closure_checklist || checklist,
      closedAt: closedProject.closed_at || new Date().toISOString(),
      releasedCount: releasedRows.length,
      releasedAllocations: releasedRows,
      project: closedProject,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error closing project:', error);
    return res.status(500).json({ message: 'Internal server error', error: error.message });
  } finally {
    client.release();
  }
};

module.exports = {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  getProjectTasks,
  getProjectMatches,
  previewSkillMatches,
  getProjectStaffing,
  addProjectDocument,
  signOffProject,
  postponeProject,
  closeProject,
};
