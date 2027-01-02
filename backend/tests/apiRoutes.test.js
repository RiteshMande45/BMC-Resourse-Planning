const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const pool = require('../src/config/db');
const app = require('../src/app');

const IDS = {
  proj1: '11111111-1111-4111-8111-111111111111',
  proj2: '22222222-2222-4222-8222-222222222222',
  emp1: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  emp2: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  alloc1: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  sklJava: 'ddddddd1-dddd-4ddd-8ddd-ddddddddddd1',
  sklSpring: 'ddddddd2-dddd-4ddd-8ddd-ddddddddddd2',
  sklReact: 'ddddddd3-dddd-4ddd-8ddd-ddddddddddd3',
};

function dispatchApp(method, path, body = null, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = path;
    req.headers = { host: 'localhost', ...(options.headers || {}) };

    let payload = '';
    if (options.rawBody !== undefined) {
      payload = options.rawBody;
      if (!req.headers['content-length']) {
        req.headers['content-length'] = String(Buffer.byteLength(payload));
      }
    } else if (body !== null && body !== undefined) {
      payload = JSON.stringify(body);
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(Buffer.byteLength(payload));
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const result = origEnd(chunk, encoding, cb);
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null });
      } catch {
        resolve({ status: res.statusCode, data: raw });
      }
      return result;
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });

    if (payload) {
      req.push(payload);
    }
    req.push(null);
  });
}

describe('Projects, Allocations, Availability, and Resource-Matching APIs', () => {
  let originalQuery;
  let originalConnect;

  before(() => {
    originalQuery = pool.query;
    originalConnect = pool.connect;

    const mockQueryHandler = async (sql, params = []) => {
      const q = String(sql).replace(/\s+/g, ' ').trim();

      if (q.startsWith('BEGIN') || q.startsWith('COMMIT') || q.startsWith('ROLLBACK')) {
        return { rows: [] };
      }

      if (q.includes('FROM projects p') && q.includes('WHERE p.id = $1')) {
        return {
          rows: [
            {
              id: IDS.proj1,
              name: 'BMC Control-M',
              client_name: 'BMC Software',
              manager_name: 'Durgadas Barhate',
              status: 'active',
              start_date: '2026-11-01',
              due_date: '2026-12-31',
            },
          ],
        };
      }
      if (q.includes('FROM projects p')) {
        return {
          rows: [
            {
              id: IDS.proj1,
              name: 'BMC Control-M',
              client_name: 'BMC Software',
              manager_name: 'Durgadas Barhate',
              status: 'active',
              start_date: '2026-11-01',
              due_date: '2026-12-31',
            },
          ],
        };
      }
      if (q.startsWith('SELECT * FROM projects WHERE id = $1')) {
        return {
          rows: [
            {
              id: IDS.proj1,
              name: 'BMC Control-M',
              start_date: '2026-11-01',
              due_date: '2026-12-31',
            },
          ],
        };
      }
      if (q.startsWith('INSERT INTO projects')) {
        return {
          rows: [{ id: IDS.proj2, name: params[1], status: params[7] || 'new' }],
        };
      }
      if (q.startsWith('UPDATE projects')) {
        if (q.includes('client_sign_off')) {
          return {
            rows: [
              {
                id: params[3],
                name: 'BMC Control-M',
                client_sign_off: params[0],
                signed_off_at: '2026-12-23T12:00:00Z',
                sign_off_notes: params[2],
              },
            ],
          };
        }
        if (q.includes('postpone_reason')) {
          return {
            rows: [
              {
                id: params[2],
                name: 'BMC Control-M',
                start_date: '2026-11-01',
                due_date: params[0],
                postpone_reason: params[1],
                postponed_at: '2026-12-23T12:00:00Z',
              },
            ],
          };
        }
        if (q.includes('closure_checklist')) {
          return {
            rows: [
              {
                id: params[1],
                name: 'BMC Control-M',
                status: 'completed',
                closure_checklist: JSON.parse(params[0]),
                closed_at: '2026-12-23T12:00:00Z',
              },
            ],
          };
        }
      }

      if (q.includes('FROM project_skills ps')) {
        return {
          rows: [
            { project_id: IDS.proj1, skill_id: IDS.sklJava, name: 'Java', category: 'primary', required_level: 3, aliases: [] },
            { project_id: IDS.proj1, skill_id: IDS.sklSpring, name: 'Spring Boot', category: 'primary', required_level: 3, aliases: [] },
            { project_id: IDS.proj1, skill_id: IDS.sklReact, name: 'React', category: 'secondary', required_level: 2, aliases: [] },
          ],
        };
      }
      if (q.includes('FROM skills')) {
        return {
          rows: [
            { id: IDS.sklJava, name: 'Java', category: 'Backend', aliases: [] },
            { id: IDS.sklSpring, name: 'Spring Boot', category: 'Backend', aliases: ['SpringBoot'] },
            { id: IDS.sklReact, name: 'React', category: 'Frontend', aliases: ['ReactJS'] },
          ],
        };
      }
      if (q.startsWith('DELETE FROM project_skills') || q.startsWith('INSERT INTO project_skills')) {
        return { rows: [] };
      }

      if (q.includes('FROM employees e') && q.includes('WHERE e.id = $1')) {
        return {
          rows: [
            { id: IDS.emp1, user_id: 'u1', name: 'S. Iyer', email: 'iyer@test.com', type: 'employee', designation: 'Developer', weekly_hours: 40 },
          ],
        };
      }
      if (q.includes('FROM employees e')) {
        return {
          rows: [
            { id: IDS.emp1, user_id: 'u1', name: 'S. Iyer', email: 'iyer@test.com', type: 'employee', designation: 'Developer', weekly_hours: 40 },
            { id: IDS.emp2, user_id: 'u2', name: 'R. Joshi', email: 'joshi@test.com', type: 'employee', designation: 'Developer', weekly_hours: 40 },
          ],
        };
      }
      if (q.includes('FROM employee_skills es')) {
        if (params[0] === IDS.emp1) {
          return {
            rows: [
              { employee_id: IDS.emp1, skill_id: IDS.sklJava, name: 'Java', level: 3, years: 5 },
              { employee_id: IDS.emp1, skill_id: IDS.sklSpring, name: 'Spring Boot', level: 3, years: 4 },
              { employee_id: IDS.emp1, skill_id: IDS.sklReact, name: 'React', level: 2, years: 2 },
            ],
          };
        }
        return {
          rows: [
            { employee_id: IDS.emp1, skill_id: IDS.sklJava, name: 'Java', level: 3, years: 5 },
            { employee_id: IDS.emp1, skill_id: IDS.sklSpring, name: 'Spring Boot', level: 3, years: 4 },
            { employee_id: IDS.emp1, skill_id: IDS.sklReact, name: 'React', level: 2, years: 2 },
            { employee_id: IDS.emp2, skill_id: IDS.sklJava, name: 'Java', level: 1, years: 1 },
          ],
        };
      }

      if (q.startsWith('SELECT * FROM allocations WHERE employee_id = $1')) {
        return {
          rows: [
            { id: IDS.alloc1, employee_id: IDS.emp1, project_id: IDS.proj1, percent: 60, from_date: '2026-11-01', to_date: '2026-11-30', status: 'ACTIVE' },
          ],
        };
      }
      if (q.startsWith('SELECT * FROM allocations WHERE id = $1')) {
        return {
          rows: [
            { id: IDS.alloc1, employee_id: IDS.emp1, project_id: IDS.proj1, role: 'Dev', percent: 60, from_date: '2026-11-01', to_date: '2026-11-30', kind: 'planned', status: 'ACTIVE' },
          ],
        };
      }
      if (q.includes('FROM allocations')) {
        return {
          rows: [
            { id: IDS.alloc1, employee_id: IDS.emp1, employee_name: 'S. Iyer', project_id: IDS.proj1, project_name: 'BMC Control-M', percent: 60, from_date: '2026-11-01', to_date: '2026-11-30', status: 'ACTIVE' },
          ],
        };
      }
      if (q.startsWith('INSERT INTO allocations')) {
        return {
          rows: [
            {
              id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
              employee_id: params[0],
              project_id: params[1],
              role: params[2],
              percent: params[3],
              from_date: params[4],
              to_date: params[5],
              kind: params[6],
            },
          ],
        };
      }
      if (q.startsWith('UPDATE allocations') && q.includes("SET status = 'RELEASED'")) {
        return {
          rows: [{ id: IDS.alloc1, employee_id: IDS.emp1, project_id: params[0], status: 'RELEASED' }],
        };
      }
      if (q.startsWith('UPDATE allocations')) {
        return {
          rows: [{ id: IDS.alloc1, percent: params[1], from_date: params[2], to_date: params[3], status: params[5] }],
        };
      }

      if (q.includes('FROM tasks')) {
        return {
          rows: [
            { id: 't1', project_id: IDS.proj1, assignee_id: IDS.emp1, title: 'Build API', estimate_hrs: 8, start_date: '2026-11-02', due_date: '2026-11-06', status: 'done' },
          ],
        };
      }
      if (q.includes('FROM leaves')) return { rows: [] };
      if (q.includes('FROM time_entries')) return { rows: [{ total_hours: 8 }] };
      if (q.includes('FROM holidays')) return { rows: [] };
      if (q.includes('FROM documents')) return { rows: [] };
      if (q.startsWith('INSERT INTO documents')) {
        return { rows: [{ id: 'doc-1', type: params[1], file_url: params[2], uploaded_at: '2026-12-23T00:00:00Z' }] };
      }

      return { rows: [] };
    };

    pool.query = mockQueryHandler;
    pool.connect = async () => ({
      query: mockQueryHandler,
      release: () => {},
    });
  });

  after(() => {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  });

  it('GET /health returns healthy status', async () => {
    const res = await dispatchApp('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'healthy');
  });

  it('GET /api/projects and GET /api/projects/:id/matches return enriched project & ranked matches', async () => {
    const projRes = await dispatchApp('GET', '/api/projects');
    assert.equal(projRes.status, 200);
    assert.equal(projRes.data.length, 1);
    assert.deepEqual(projRes.data[0].technologies, ['Java', 'Spring Boot', 'React']);

    const matchRes = await dispatchApp('GET', `/api/projects/${IDS.proj1}/matches?requestedPercent=40`);
    assert.equal(matchRes.status, 200);
    assert.equal(matchRes.data[0].name, 'S. Iyer');
    assert.equal(matchRes.data[0].decision, 'eligible');
    assert.equal(matchRes.data[0].canAllocate, true);
    assert.equal(matchRes.data[1].name, 'R. Joshi');
    assert.equal(matchRes.data[1].decision, 'not_eligible');
  });

  it('POST /api/projects/match-preview evaluates custom skill requirements', async () => {
    const res = await dispatchApp('POST', '/api/projects/match-preview', {
      requirements: [
        { name: 'Java', category: 'primary', requiredLevel: 3 },
        { name: 'ReactJS', category: 'secondary', requiredLevel: 2 },
      ],
      requestedPercent: 25,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.matches[0].name, 'S. Iyer');
    assert.equal(res.data.matches[0].overallScore, 100);
  });

  it('POST /api/allocations enforces 100% rule and returns skillMatch metadata', async () => {
    const tooMuch = await dispatchApp('POST', '/api/allocations', {
      employee_id: IDS.emp1,
      project_id: IDS.proj1,
      percent: 50,
      from_date: '2026-11-10',
      to_date: '2026-11-20',
    });
    assert.equal(tooMuch.status, 400);
    assert.equal(tooMuch.data.code, 'ALLOCATION_EXCEEDS_100');
    assert.equal(tooMuch.data.total, 110);

    const ok = await dispatchApp('POST', '/api/allocations', {
      employee_id: IDS.emp1,
      project_id: IDS.proj1,
      percent: 40,
      from_date: '2026-11-10',
      to_date: '2026-11-20',
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.skillMatch.decision, 'eligible');
  });

  it('POST /api/allocations/calculate computes multi-project percentage allocation', async () => {
    const res = await dispatchApp('POST', '/api/allocations/calculate', {
      tasks: [
        { projectName: 'Project A', startDate: '2026-11-02', endDate: '2026-12-01', estimatedHours: 8 },
        { projectName: 'Project B', startDate: '2026-11-02', endDate: '2026-11-06', estimatedHours: 8 },
      ],
      periodStart: '2026-11-02',
      periodEnd: '2026-11-08',
      weeks: 2,
      startDate: '2026-11-02',
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.periodSummary.totalHours, 9.82);
    assert.equal(res.data.periodSummary.totalPercent, 24.55);
    assert.equal(res.data.weeklyBreakdown.length, 2);
  });

  it('GET /api/employees, /api/employees/all/availability, and /api/employees/:id/availability return availability', async () => {
    const listRes = await dispatchApp('GET', '/api/employees?skill=Java');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.length, 2);

    const matrixRes = await dispatchApp('GET', '/api/employees/all/availability?weeks=4&startDate=2026-11-02');
    assert.equal(matrixRes.status, 200);
    assert.equal(matrixRes.data.weekLabels.length, 4);
    assert.equal(matrixRes.data.people.length, 2);

    const detailRes = await dispatchApp('GET', `/api/employees/${IDS.emp1}/availability?weeks=2&startDate=2026-11-02`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.employee.name, 'S. Iyer');
    assert.equal(detailRes.data.weeklyBreakdown.length, 2);
  });

  it('POST /api/projects/:id/signoff records client sign-off', async () => {
    const res = await dispatchApp('POST', `/api/projects/${IDS.proj1}/signoff`, {
      clientSignOff: true,
      notes: 'Signed off by BMC client stakeholder',
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.clientSignOff, true);
    assert.equal(res.data.projectId, IDS.proj1);
  });

  it('POST /api/projects/:id/postpone validates reason/dates and postpones project due date', async () => {
    const badReason = await dispatchApp('POST', `/api/projects/${IDS.proj1}/postpone`, {
      newDueDate: '2027-01-15',
      reason: 'abc',
    });
    assert.equal(badReason.status, 400);

    const beforeStart = await dispatchApp('POST', `/api/projects/${IDS.proj1}/postpone`, {
      newDueDate: '2026-10-01',
      reason: 'Move before start date should fail',
    });
    assert.equal(beforeStart.status, 400);

    const ok = await dispatchApp('POST', `/api/projects/${IDS.proj1}/postpone`, {
      newDueDate: '2027-01-31',
      reason: 'Extended UAT requested by client team',
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.success, true);
    assert.equal(ok.data.newDueDate, '2027-01-31');
    assert.equal(ok.data.reason, 'Extended UAT requested by client team');
  });

  it('POST /api/projects/:id/close saves checklist, completes project, and releases active allocations', async () => {
    const checklist = [
      { key: 'deliverables', label: 'Verify all sprint deliverables', checked: true },
      { key: 'timesheets', label: 'Confirm remaining timesheets approved', checked: true },
    ];
    const res = await dispatchApp('POST', `/api/projects/${IDS.proj1}/close`, {
      checklist,
      releaseAllocations: true,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.status, 'completed');
    assert.equal(res.data.releasedCount, 1);
    assert.equal(res.data.releasedAllocations[0].status, 'RELEASED');
    assert.deepEqual(res.data.checklist, checklist);
  });

  it('POST /api/projects/:id/documents accepts multipart/form-data uploads', async () => {
    const boundary = '----BmcTestBoundary12345';
    const rawMultipart = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="type"',
      '',
      'SOW',
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="bmc_sow_v2.pdf"',
      'Content-Type: application/pdf',
      '',
      '%PDF-1.4 dummy content',
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const res = await dispatchApp('POST', `/api/projects/${IDS.proj1}/documents`, null, {
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      rawBody: rawMultipart,
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.type, 'SOW');
    assert.equal(res.data.name, 'bmc_sow_v2.pdf');
    assert.equal(res.data.url, 'bmc_sow_v2.pdf');
  });
});
