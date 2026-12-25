require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const { pool } = require('../../config/db');

const SKILLS = [
  { name: 'Java', category: 'Backend', aliases: ['Core Java'] },
  { name: 'Spring Boot', category: 'Backend', aliases: ['SpringBoot', 'Spring-Boot'] },
  { name: 'SQL', category: 'Database', aliases: ['Structured Query Language'] },
  { name: 'React', category: 'Frontend', aliases: ['ReactJS', 'React.js'] },
  { name: 'AWS', category: 'DevOps', aliases: ['Amazon Web Services'] },
  { name: 'Control-M', category: 'Systems', aliases: ['ControlM', 'Control M'] },
  { name: 'Python', category: 'Backend', aliases: ['Py'] },
  { name: 'PostgreSQL', category: 'Database', aliases: ['Postgres', 'psql'] },
  { name: 'Node.js', category: 'Backend', aliases: ['NodeJS', 'Node'] },
  { name: 'QA Testing', category: 'QA', aliases: ['QA', 'Quality Assurance'] },
];

const EMPLOYEES = [
  {
    name: 'Durgadas Barhate',
    email: 'manager@test.com',
    role: 'manager',
    designation: 'Project Manager',
    skills: [
      { name: 'Control-M', level: 3, years: 6 },
      { name: 'Python', level: 2, years: 4 },
    ],
  },
  {
    name: 'Test Employee',
    email: 'employee@test.com',
    role: 'employee',
    designation: 'Developer',
    skills: [
      { name: 'Python', level: 2, years: 3 },
      { name: 'React', level: 2, years: 2.5 },
      { name: 'PostgreSQL', level: 2, years: 2 },
    ],
  },
  {
    name: 'S. Iyer',
    email: 's.iyer@elliot.com',
    role: 'employee',
    designation: 'Senior Developer',
    skills: [
      { name: 'Java', level: 3, years: 5 },
      { name: 'Spring Boot', level: 2, years: 3 },
      { name: 'SQL', level: 2, years: 4 },
      { name: 'React', level: 1, years: 1.5 },
      { name: 'AWS', level: 2, years: 2 },
      { name: 'Control-M', level: 2, years: 3 },
      { name: 'Python', level: 3, years: 5 },
    ],
  },
  {
    name: 'K. Desai',
    email: 'k.desai@elliot.com',
    role: 'employee',
    designation: 'Backend Developer',
    skills: [
      { name: 'Java', level: 3, years: 4 },
      { name: 'Spring Boot', level: 3, years: 4 },
      { name: 'SQL', level: 1, years: 2 },
      { name: 'Python', level: 2, years: 3 },
      { name: 'PostgreSQL', level: 3, years: 4 },
    ],
  },
  {
    name: 'A. Rao',
    email: 'a.rao@elliot.com',
    role: 'employee',
    designation: 'Full-Stack Developer',
    skills: [
      { name: 'Java', level: 2, years: 2 },
      { name: 'Spring Boot', level: 1, years: 1 },
      { name: 'SQL', level: 2, years: 3 },
      { name: 'React', level: 2, years: 3 },
      { name: 'AWS', level: 2, years: 2 },
      { name: 'Control-M', level: 3, years: 5 },
      { name: 'Python', level: 3, years: 4 },
    ],
  },
  {
    name: 'P. Nair',
    email: 'p.nair@elliot.com',
    role: 'employee',
    designation: 'QA Engineer',
    skills: [
      { name: 'QA Testing', level: 3, years: 5 },
      { name: 'SQL', level: 2, years: 3 },
      { name: 'Python', level: 2, years: 2 },
    ],
  },
  {
    name: 'R. Joshi',
    email: 'r.joshi@elliot.com',
    role: 'employee',
    designation: 'Developer',
    skills: [
      { name: 'Node.js', level: 2, years: 3 },
      { name: 'Python', level: 2, years: 2 },
    ],
  },
];

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Skills
    const skillIds = {};
    for (const sk of SKILLS) {
      const res = await client.query(
        `INSERT INTO skills (name, category, aliases)
         VALUES ($1, $2, $3)
         ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, aliases = EXCLUDED.aliases
         RETURNING id`,
        [sk.name, sk.category, sk.aliases]
      );
      skillIds[sk.name] = res.rows[0].id;
    }

    // 2. Users + Employees + Employee Skills
    const empIds = {};
    for (const emp of EMPLOYEES) {
      const uRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role, is_active)
         VALUES ($1, $2, 'SEEDED_USER', $3, TRUE)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, is_active = TRUE
         RETURNING id`,
        [emp.name, emp.email, emp.role]
      );
      const userId = uRes.rows[0].id;

      let eRes = await client.query('SELECT id FROM employees WHERE user_id = $1 LIMIT 1', [userId]);
      if (eRes.rows.length === 0) {
        eRes = await client.query(
          `INSERT INTO employees (user_id, type, designation, weekly_hours)
           VALUES ($1, 'employee', $2, 40)
           RETURNING id`,
          [userId, emp.designation]
        );
      }
      const employeeId = eRes.rows[0].id;
      empIds[emp.email] = employeeId;

      for (const sk of emp.skills) {
        await client.query(
          `INSERT INTO employee_skills (employee_id, skill_id, level, years)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (employee_id, skill_id)
           DO UPDATE SET level = EXCLUDED.level, years = EXCLUDED.years`,
          [employeeId, skillIds[sk.name], sk.level, sk.years]
        );
      }
    }

    // 3. Client
    let cRes = await client.query(`SELECT id FROM clients WHERE name = 'BMC Software' LIMIT 1`);
    if (cRes.rows.length === 0) {
      cRes = await client.query(
        `INSERT INTO clients (name, contact_name, contact_email)
         VALUES ('BMC Software', 'BMC Lead', 'contact@bmc.com')
         RETURNING id`
      );
    }
    const clientId = cRes.rows[0].id;

    // 4. Projects + Project Skills (Primary & Secondary)
    const projectsSeed = [
      {
        name: 'Enterprise Java Platform',
        domain: 'Enterprise Backend',
        description: 'Worked-example project with Primary (Java, Spring Boot, SQL) and Secondary (React, AWS) skills.',
        start_date: '2026-11-01',
        due_date: '2027-03-31',
        status: 'active',
        skills: [
          { name: 'Java', category: 'primary', requiredLevel: 3 },
          { name: 'Spring Boot', category: 'primary', requiredLevel: 3 },
          { name: 'SQL', category: 'primary', requiredLevel: 2 },
          { name: 'React', category: 'secondary', requiredLevel: 2 },
          { name: 'AWS', category: 'secondary', requiredLevel: 2 },
        ],
      },
      {
        name: 'BMC Control-M',
        domain: 'Workload Automation',
        description: 'Workload automation and migration platform for enterprise clients.',
        start_date: '2026-04-01',
        due_date: '2027-03-31',
        status: 'active',
        skills: [
          { name: 'Control-M', category: 'primary', requiredLevel: 3 },
          { name: 'Python', category: 'primary', requiredLevel: 3 },
          { name: 'PostgreSQL', category: 'primary', requiredLevel: 2 },
          { name: 'React', category: 'secondary', requiredLevel: 2 },
          { name: 'AWS', category: 'secondary', requiredLevel: 2 },
        ],
      },
    ];

    const projIds = {};
    for (const p of projectsSeed) {
      let pRes = await client.query('SELECT id FROM projects WHERE name = $1 LIMIT 1', [p.name]);
      if (pRes.rows.length === 0) {
        pRes = await client.query(
          `INSERT INTO projects (client_id, name, domain, description, start_date, due_date, status, manager_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [clientId, p.name, p.domain, p.description, p.start_date, p.due_date, p.status, empIds['manager@test.com']]
        );
      }
      const projectId = pRes.rows[0].id;
      projIds[p.name] = projectId;

      for (const ps of p.skills) {
        await client.query(
          `INSERT INTO project_skills (project_id, skill_id, category, required_level)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (project_id, skill_id)
           DO UPDATE SET category = EXCLUDED.category, required_level = EXCLUDED.required_level`,
          [projectId, skillIds[ps.name], ps.category, ps.requiredLevel]
        );
      }
    }

    // 5. Allocations (only insert if none exist yet for clean idempotency)
    const allocCount = await client.query('SELECT COUNT(*)::int AS cnt FROM allocations');
    if (allocCount.rows[0].cnt === 0) {
      await client.query(
        `INSERT INTO allocations (employee_id, project_id, role, percent, from_date, to_date, kind, status)
         VALUES
           ($1, $3, 'Developer', 60, '2026-04-01', '2027-03-31', 'planned', 'ACTIVE'),
           ($2, $4, 'Developer', 40, '2026-11-01', '2027-03-31', 'planned', 'ACTIVE')`,
        [empIds['employee@test.com'], empIds['a.rao@elliot.com'], projIds['BMC Control-M'], projIds['Enterprise Java Platform']]
      );
    }

    // 6. Tasks & Leaves & Holidays
    const taskCount = await client.query('SELECT COUNT(*)::int AS cnt FROM tasks');
    if (taskCount.rows[0].cnt === 0) {
      await client.query(
        `INSERT INTO tasks (project_id, title, assignee_id, estimate_hrs, start_date, due_date, status)
         VALUES
           ($1, 'Project A: Long-term integration', $2, 8, '2026-11-02', '2026-12-01', 'in_progress'),
           ($3, 'Project B: Sprint API delivery', $2, 8, '2026-11-02', '2026-11-06', 'in_progress'),
           ($3, 'Project C: Schema migration', $2, 20, '2026-11-02', '2026-11-13', 'todo')`,
        [projIds['BMC Control-M'], empIds['s.iyer@elliot.com'], projIds['Enterprise Java Platform']]
      );
    }

    await client.query(
      `INSERT INTO holidays (holiday_date, name)
       VALUES ('2026-12-25', 'Christmas Day')
       ON CONFLICT (holiday_date) DO NOTHING`
    );

    await client.query('COMMIT');
    console.log('✓ Resource planning database seeded successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
