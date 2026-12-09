import { MOCK_AUDIT_LOG } from '../mocks/reports';
import { MOCK_PROJECTS } from '../mocks/projects';
import { MOCK_ALLOCATIONS } from '../mocks/allocations';
import { MOCK_TASKS } from '../mocks/tasks';

const PLANS_STORAGE_KEY = 'bmc_yearly_plans_v1';
const AUDIT_STORAGE_KEY = 'bmc_audit_events_v1';

export const YEARLY_PLAN_STATUS = {
  DRAFT: 'draft',
  SUBMITTED_TO_MANAGER: 'submitted_to_manager',
  RETURNED_BY_MANAGER: 'returned_by_manager',
  PUSHED_TO_OWNER: 'pushed_to_owner',
  RETURNED_BY_OWNER: 'returned_by_owner',
  READY_FOR_APPRAISAL: 'ready_for_appraisal',
};

const SEED_YEARLY_PLANS = [
  {
    id: 'yp-emp-iyer-2026',
    employeeId: 'emp-iyer',
    employeeName: 'S. Iyer',
    designation: 'Developer',
    year: '2026-2027',
    projectCount: 2,
    projectNames: ['BMC Control-M', 'Elliot Corel'],
    tasksCompleted: 6,
    totalTasks: 7,
    utilisationPct: 86,
    loggedHoursYtd: 1420,
    selfSummary:
      'Delivered Control-M workload automation rules ahead of SLA and mentored 2 junior engineers on Python test suites.',
    goals: [
      {
        id: 'g-iyer-1',
        title: 'Automate Control-M batch policy alerts & SLA monitoring',
        category: 'Project Delivery',
        targetDate: '2026-10-31',
        progressPct: 100,
        completed: true,
      },
      {
        id: 'g-iyer-2',
        title: 'Achieve Level 3 Python & Pytest reliability benchmark',
        category: 'Technical Growth',
        targetDate: '2026-12-15',
        progressPct: 100,
        completed: true,
      },
      {
        id: 'g-iyer-3',
        title: 'Zero critical P1 defects across Corel handoff',
        category: 'Quality',
        targetDate: '2027-01-31',
        progressPct: 90,
        completed: true,
      },
    ],
    managerChecklist: {
      goalsVerified: true,
      projectDeliveryVerified: true,
      timesheetComplianceVerified: true,
    },
    managerRating: 5,
    managerName: 'Durgadas Barhate',
    managerNote: 'All 2 assigned projects verified with strong delivery & 100% timesheet compliance. Recommended for appraisal.',
    ownerNote: '',
    status: YEARLY_PLAN_STATUS.PUSHED_TO_OWNER,
    submittedAt: '2026-11-24T10:00:00Z',
    updatedAt: '2026-11-28T14:30:00Z',
  },
  {
    id: 'yp-emp-nair-2026',
    employeeId: 'emp-nair',
    employeeName: 'P. Nair',
    designation: 'QA',
    year: '2026-2027',
    projectCount: 1,
    projectNames: ['BMC Control-M'],
    tasksCompleted: 4,
    totalTasks: 5,
    utilisationPct: 82,
    loggedHoursYtd: 1290,
    selfSummary:
      'Built Playwright & Python regression suite for BMC Control-M releases, cutting QA cycle duration by 35%.',
    goals: [
      {
        id: 'g-nair-1',
        title: 'Regression suite coverage above 85% for Control-M',
        category: 'Quality',
        targetDate: '2026-11-30',
        progressPct: 100,
        completed: true,
      },
      {
        id: 'g-nair-2',
        title: 'Automation Testing Level 3 certification',
        category: 'Upskilling',
        targetDate: '2026-12-20',
        progressPct: 100,
        completed: true,
      },
    ],
    managerChecklist: {
      goalsVerified: true,
      projectDeliveryVerified: true,
      timesheetComplianceVerified: true,
    },
    managerRating: 4,
    managerName: 'Durgadas Barhate',
    managerNote: 'Consistent QA ownership on BMC Control-M. Verified ready for Owner appraisal review.',
    ownerNote: 'Approved for Q1 appraisal cycle based on verified QA regression gains.',
    status: YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL,
    submittedAt: '2026-11-18T09:15:00Z',
    updatedAt: '2026-11-26T16:10:00Z',
  },
  {
    id: 'yp-emp-4-2026',
    employeeId: 'emp-4',
    employeeName: 'Test Employee',
    designation: 'Developer',
    year: '2026-2027',
    projectCount: 2,
    projectNames: ['BMC Control-M', 'ElliotAI'],
    tasksCompleted: 3,
    totalTasks: 5,
    utilisationPct: 92,
    loggedHoursYtd: 1360,
    selfSummary:
      'Contributed full-stack allocation matrix UI and API test coverage across BMC Control-M and ElliotAI.',
    goals: [
      {
        id: 'g-4-1',
        title: 'Deliver Resource Allocation UI & REST validation',
        category: 'Project Delivery',
        targetDate: '2026-12-15',
        progressPct: 100,
        completed: true,
      },
      {
        id: 'g-4-2',
        title: 'Complete PostgreSQL schema audit & query tuning',
        category: 'Technical Growth',
        targetDate: '2027-01-20',
        progressPct: 80,
        completed: false,
      },
      {
        id: 'g-4-3',
        title: 'Publish API integration test suite (90%+ pass)',
        category: 'Quality',
        targetDate: '2026-12-30',
        progressPct: 75,
        completed: false,
      },
    ],
    managerChecklist: {
      goalsVerified: false,
      projectDeliveryVerified: false,
      timesheetComplianceVerified: false,
    },
    managerRating: 4,
    managerName: 'Durgadas Barhate',
    managerNote: '',
    ownerNote: '',
    status: YEARLY_PLAN_STATUS.DRAFT,
    submittedAt: null,
    updatedAt: '2026-11-29T11:00:00Z',
  },
];

function safeRead(key, fallback) {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage failures
  }
  return fallback;
}

function safeWrite(key, data) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(data));
    }
  } catch {
    // ignore storage failures
  }
}

export function getAllAuditEvents() {
  const dynamicEvents = safeRead(AUDIT_STORAGE_KEY, []);
  return [...dynamicEvents, ...MOCK_AUDIT_LOG];
}

export function appendAuditEvent({ user, table, action, record, before = null, after = null }) {
  const current = safeRead(AUDIT_STORAGE_KEY, []);
  const now = new Date();
  const stamp = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
  const entry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    when: stamp,
    user: user || 'System',
    table,
    action,
    record,
    before,
    after,
  };
  const updated = [entry, ...current];
  safeWrite(AUDIT_STORAGE_KEY, updated);
  return entry;
}

export function computeEmployeeDeliveryMetrics(
  employeeId = 'emp-4',
  allocations = MOCK_ALLOCATIONS,
  tasks = MOCK_TASKS,
  projects = MOCK_PROJECTS
) {
  const empAllocs = (allocations || []).filter(
    (a) => (a.employeeId || a.employee_id) === employeeId
  );
  const projectMap = new Map();
  empAllocs.forEach((a) => {
    const pName =
      a.projectName ||
      projects.find((p) => p.id === (a.projectId || a.project_id))?.name ||
      a.projectId;
    if (pName) projectMap.set(pName, true);
  });

  const empTasks = (tasks || []).filter(
    (t) => (t.assigneeId || t.assignee_id) === employeeId
  );
  empTasks.forEach((t) => {
    if (t.projectName) projectMap.set(t.projectName, true);
  });

  const completedTasks = empTasks.filter(
    (t) => t.status === 'done' || t.status === 'completed'
  ).length;
  const projectNames = Array.from(projectMap.keys());

  return {
    projectCount: projectNames.length,
    projectNames,
    tasksCompleted: completedTasks,
    totalTasks: empTasks.length,
  };
}

export function getYearlyPlans() {
  return safeRead(PLANS_STORAGE_KEY, SEED_YEARLY_PLANS);
}

export function getYearlyPlanForEmployee(employeeId = 'emp-4') {
  const plans = getYearlyPlans();
  return plans.find((p) => p.employeeId === employeeId) || null;
}

export function saveEmployeeYearlyPlan(planData, actorName = 'Employee') {
  const plans = getYearlyPlans();
  const existingIdx = plans.findIndex((p) => p.id === planData.id || p.employeeId === planData.employeeId);
  const previous = existingIdx >= 0 ? plans[existingIdx] : null;
  const nowIso = new Date().toISOString();

  const updatedRecord = {
    ...(previous || {}),
    ...planData,
    id: planData.id || previous?.id || `yp-${planData.employeeId}-${Date.now()}`,
    updatedAt: nowIso,
    submittedAt:
      planData.status === YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER
        ? nowIso
        : previous?.submittedAt || null,
  };

  const nextPlans =
    existingIdx >= 0
      ? plans.map((p, idx) => (idx === existingIdx ? updatedRecord : p))
      : [updatedRecord, ...plans];

  safeWrite(PLANS_STORAGE_KEY, nextPlans);

  if (planData.status === YEARLY_PLAN_STATUS.SUBMITTED_TO_MANAGER) {
    appendAuditEvent({
      user: actorName || updatedRecord.employeeName,
      table: 'yearly_plans',
      action: previous ? 'UPDATE' : 'INSERT',
      record: updatedRecord.id,
      before: previous ? { status: previous.status, projectCount: previous.projectCount } : null,
      after: {
        status: updatedRecord.status,
        employeeName: updatedRecord.employeeName,
        projectCount: updatedRecord.projectCount,
        goalsCount: (updatedRecord.goals || []).length,
      },
    });
  }

  return updatedRecord;
}

export function managerReviewYearlyPlan(
  planId,
  { approveAndPush, managerChecklist, managerRating, managerNote, managerName = 'Durgadas Barhate' }
) {
  const plans = getYearlyPlans();
  const target = plans.find((p) => p.id === planId);
  if (!target) throw new Error('Yearly plan not found.');

  const nextStatus = approveAndPush
    ? YEARLY_PLAN_STATUS.PUSHED_TO_OWNER
    : YEARLY_PLAN_STATUS.RETURNED_BY_MANAGER;

  if (approveAndPush) {
    const allChecked =
      managerChecklist?.goalsVerified &&
      managerChecklist?.projectDeliveryVerified &&
      managerChecklist?.timesheetComplianceVerified;
    if (!allChecked) {
      throw new Error('Complete all Manager verification checkboxes before pushing to Owner.');
    }
  } else if (!managerNote || !managerNote.trim()) {
    throw new Error('Provide a revision note when returning a plan to the employee.');
  }

  const updatedRecord = {
    ...target,
    managerChecklist: managerChecklist || target.managerChecklist,
    managerRating: Number(managerRating || target.managerRating || 4),
    managerNote: managerNote?.trim() || target.managerNote,
    managerName,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };

  safeWrite(
    PLANS_STORAGE_KEY,
    plans.map((p) => (p.id === planId ? updatedRecord : p))
  );

  appendAuditEvent({
    user: managerName,
    table: 'yearly_plans',
    action: 'UPDATE',
    record: planId,
    before: { status: target.status, projectCount: target.projectCount },
    after: {
      status: nextStatus,
      employeeName: target.employeeName,
      projectCount: target.projectCount,
      managerRating: updatedRecord.managerRating,
      managerNote: updatedRecord.managerNote,
    },
  });

  return updatedRecord;
}

export function ownerReviewYearlyPlan(
  planId,
  { readyForAppraisal, ownerNote = '', ownerName = 'Owner' }
) {
  const plans = getYearlyPlans();
  const target = plans.find((p) => p.id === planId);
  if (!target) throw new Error('Yearly plan not found.');

  if (!readyForAppraisal && !ownerNote.trim()) {
    throw new Error('Please enter a note explaining what needs further review.');
  }

  const nextStatus = readyForAppraisal
    ? YEARLY_PLAN_STATUS.READY_FOR_APPRAISAL
    : YEARLY_PLAN_STATUS.RETURNED_BY_OWNER;

  const updatedRecord = {
    ...target,
    status: nextStatus,
    ownerNote: ownerNote.trim() || 'Reviewed project count and yearly goals — Ready for Appraisal.',
    updatedAt: new Date().toISOString(),
  };

  safeWrite(
    PLANS_STORAGE_KEY,
    plans.map((p) => (p.id === planId ? updatedRecord : p))
  );

  appendAuditEvent({
    user: ownerName,
    table: 'yearly_plans',
    action: 'UPDATE',
    record: planId,
    before: { status: target.status, projectCount: target.projectCount },
    after: {
      status: nextStatus,
      employeeName: target.employeeName,
      projectCount: target.projectCount,
      ownerNote: updatedRecord.ownerNote,
      appraisalReady: readyForAppraisal,
    },
  });

  return updatedRecord;
}
