import { axiosClient } from '../axiosClient';
import { ENDPOINTS } from '../endpoints';
import { mockDelay } from '../../mocks';
import { MOCK_EMPLOYEES } from '../../mocks/employees';
import { MOCK_LEAVES, MOCK_LEAVE_SUMMARY } from '../../mocks/leaves';
import { MOCK_TASKS } from '../../mocks/tasks';
import { CERTIFICATE_STATUS, LEAVE_STATUS } from '../../constants/statuses';
import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

const LEAVES_STORAGE_KEY = 'bmc_leaves_v1';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

let inMemoryCertificates = [
  {
    id: 'cert-1',
    employeeId: 'emp-iyer',
    employeeName: 'S. Iyer',
    skillName: 'Control-M',
    title: 'BMC Certified Associate: Control-M 20.x Administrator',
    status: CERTIFICATE_STATUS.SELF_REPORTED,
    fileUrl: '#',
    submittedAt: '2026-10-25',
  },
  {
    id: 'cert-2',
    employeeId: 'emp-rao',
    employeeName: 'A. Rao',
    skillName: 'AWS',
    title: 'AWS Certified Solutions Architect – Associate',
    status: CERTIFICATE_STATUS.SELF_REPORTED,
    fileUrl: '#',
    submittedAt: '2026-10-28',
  },
  {
    id: 'cert-3',
    employeeId: 'emp-desai',
    employeeName: 'K. Desai',
    skillName: 'PostgreSQL',
    title: 'PostgreSQL Professional Certification',
    status: CERTIFICATE_STATUS.VERIFIED,
    fileUrl: '#',
    submittedAt: '2026-10-15',
    verifiedAt: '2026-10-18',
  },
];

export async function getSkillsFormsStatus() {
  if (USE_MOCK) {
    const missing = MOCK_EMPLOYEES.filter((e) => !e.hasSkillsForm).map((e) => ({
      ...e,
      lastReminded: null,
    }));
    return mockDelay({
      total: MOCK_EMPLOYEES.length,
      filled: MOCK_EMPLOYEES.length - missing.length,
      missingCount: missing.length,
      missingList: missing,
    });
  }

  const { data } = await axiosClient.get(ENDPOINTS.skills.list);
  return data;
}

export async function sendSkillsFormReminder(employeeIds = []) {
  if (USE_MOCK) {
    return mockDelay({ success: true, count: employeeIds.length }, 300);
  }
  const { data } = await axiosClient.post('/skills/reminder', { employeeIds });
  return data;
}

export async function getCertificates() {
  if (USE_MOCK) {
    return mockDelay([...inMemoryCertificates]);
  }
  const { data } = await axiosClient.get(ENDPOINTS.certificates.list);
  return data;
}

export async function submitCertificate({
  employeeId = 'emp-4',
  employeeName = 'Test Employee',
  skillName = 'Python',
  title,
  fileName = '',
  fileUrl = '#',
  mimeType = '',
}) {
  if (!title || !title.trim()) {
    throw new Error('Certificate title is required.');
  }
  const newCert = {
    id: `cert-${Date.now()}`,
    employeeId,
    employeeName,
    skillName,
    title: title.trim(),
    fileName: fileName || `${title.trim()}.pdf`,
    fileUrl: fileUrl || '#',
    mimeType,
    status: CERTIFICATE_STATUS.SELF_REPORTED,
    submittedAt: new Date().toISOString().slice(0, 10),
  };
  if (USE_MOCK) {
    inMemoryCertificates = [newCert, ...inMemoryCertificates];
    return mockDelay(newCert, 200);
  }
  const { data } = await axiosClient.post(ENDPOINTS.certificates.list, newCert);
  return data;
}

export async function verifyCertificate(id) {
  if (USE_MOCK) {
    const c = inMemoryCertificates.find((x) => x.id === id);
    if (c) {
      c.status = CERTIFICATE_STATUS.VERIFIED;
      c.verifiedAt = new Date().toISOString();
    }
    return mockDelay(c);
  }
  const { data } = await axiosClient.post(ENDPOINTS.certificates.verify(id));
  return data;
}

export async function rejectCertificate(id, reason) {
  if (!reason || reason.trim().length < 5) {
    throw new Error('A reason is required to reject a certificate.');
  }
  if (USE_MOCK) {
    const c = inMemoryCertificates.find((x) => x.id === id);
    if (c) {
      c.status = CERTIFICATE_STATUS.REJECTED;
      c.rejectionReason = reason;
    }
    return mockDelay(c);
  }
  const { data } = await axiosClient.post(ENDPOINTS.certificates.reject(id), { reason });
  return data;
}

function readStoredLeaves() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(LEAVES_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [...MOCK_LEAVES];
}

function writeStoredLeaves(leaves) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LEAVES_STORAGE_KEY, JSON.stringify(leaves));
    }
  } catch {
    // ignore storage errors
  }
}

export async function getLeaves() {
  if (USE_MOCK) {
    const leaves = readStoredLeaves();
    const approvedDaysEmp4 = leaves
      .filter((l) => l.employeeId === 'emp-4' && l.status === LEAVE_STATUS.APPROVED)
      .reduce((sum, l) => sum + Number(l.days || 0), 0);
    const balance = Math.max(0, 16 - approvedDaysEmp4);
    return mockDelay({
      leaves,
      summary: {
        ...MOCK_LEAVE_SUMMARY,
        balance,
      },
    });
  }
  const { data } = await axiosClient.get(ENDPOINTS.leaves.list);
  return data;
}

export async function applyLeave({
  employeeId = 'emp-4',
  employeeName = 'Test Employee',
  type = 'Casual Leave',
  fromDate,
  toDate,
  halfDay = false,
  reason = '',
}) {
  if (!fromDate || !toDate) {
    throw new Error('Start date and end date are required.');
  }
  const start = dayjs(fromDate);
  const end = dayjs(toDate);
  if (!start.isValid() || !end.isValid() || end.isBefore(start, 'day')) {
    throw new Error('End date must be on or after the start date.');
  }

  const days = halfDay ? 0.5 : end.diff(start, 'day') + 1;

  // Detect schedule clash against committed project task due dates
  const clashingTask = (MOCK_TASKS || []).find((t) => {
    if ((t.assigneeId || t.assignee_id) !== employeeId) return false;
    if (!t.dueDate || t.status === 'done') return false;
    const due = dayjs(t.dueDate);
    return due.isSameOrAfter(start, 'day') && due.isSameOrBefore(end, 'day');
  });

  const newLeave = {
    id: `lev-${Date.now()}`,
    employeeId,
    employeeName,
    type,
    fromDate,
    toDate,
    days,
    halfDay: Boolean(halfDay),
    reason: reason.trim() || `${type} request`,
    status: LEAVE_STATUS.APPLIED,
    syncedAt: 'Submitted in App (Pending HR)',
    clashTaskTitle: clashingTask?.title || null,
    clashTaskDue: clashingTask?.dueDate || null,
  };

  if (USE_MOCK) {
    const current = readStoredLeaves();
    writeStoredLeaves([newLeave, ...current]);
    return mockDelay(newLeave, 200);
  }
  const { data } = await axiosClient.post(ENDPOINTS.leaves.list, newLeave);
  return data;
}

export async function approveLeave(id) {
  if (USE_MOCK) {
    const current = readStoredLeaves();
    const updated = current.map((l) =>
      l.id === id
        ? {
            ...l,
            status: LEAVE_STATUS.PENDING_OWNER,
            hrApprovedAt: new Date().toISOString().slice(0, 10),
            syncedAt: 'HR Approved · Pending Owner Approval',
          }
        : l
    );
    writeStoredLeaves(updated);
    return mockDelay(updated.find((l) => l.id === id), 200);
  }
  const { data } = await axiosClient.post(`${ENDPOINTS.leaves.list}/${id}/approve`);
  return data;
}

export async function ownerApproveLeave(id) {
  if (USE_MOCK) {
    const current = readStoredLeaves();
    const updated = current.map((l) =>
      l.id === id
        ? {
            ...l,
            status: LEAVE_STATUS.APPROVED,
            approvedAt: new Date().toISOString().slice(0, 10),
            syncedAt: 'Owner Approved & Synced',
          }
        : l
    );
    writeStoredLeaves(updated);
    return mockDelay(updated.find((l) => l.id === id), 200);
  }
  const { data } = await axiosClient.post(`${ENDPOINTS.leaves.list}/${id}/owner-approve`);
  return data;
}

export async function ownerRejectLeave(id, reason) {
  if (!reason || reason.trim().length < 5) {
    throw new Error('Please provide a rejection reason (at least 5 characters).');
  }
  if (USE_MOCK) {
    const current = readStoredLeaves();
    const updated = current.map((l) =>
      l.id === id
        ? {
            ...l,
            status: LEAVE_STATUS.REJECTED,
            rejectionReason: reason.trim(),
            syncedAt: 'Rejected by Owner',
          }
        : l
    );
    writeStoredLeaves(updated);
    return mockDelay(updated.find((l) => l.id === id), 200);
  }
  const { data } = await axiosClient.post(`${ENDPOINTS.leaves.list}/${id}/owner-reject`, { reason });
  return data;
}

export async function rejectLeave(id, reason) {
  if (!reason || reason.trim().length < 5) {
    throw new Error('Please provide a rejection reason (at least 5 characters).');
  }
  if (USE_MOCK) {
    const current = readStoredLeaves();
    const updated = current.map((l) =>
      l.id === id
        ? { ...l, status: LEAVE_STATUS.REJECTED, rejectionReason: reason.trim() }
        : l
    );
    writeStoredLeaves(updated);
    return mockDelay(updated.find((l) => l.id === id), 200);
  }
  const { data } = await axiosClient.post(`${ENDPOINTS.leaves.list}/${id}/reject`, { reason });
  return data;
}

export async function cancelLeave(id) {
  if (USE_MOCK) {
    const current = readStoredLeaves();
    const updated = current.map((l) =>
      l.id === id && l.status === LEAVE_STATUS.APPLIED
        ? { ...l, status: LEAVE_STATUS.CANCELLED }
        : l
    );
    writeStoredLeaves(updated);
    return mockDelay(updated.find((l) => l.id === id), 200);
  }
  const { data } = await axiosClient.post(`${ENDPOINTS.leaves.list}/${id}/cancel`);
  return data;
}

export async function getInterns() {
  if (USE_MOCK) {
    const interns = MOCK_EMPLOYEES.filter(
      (e) => e.type === 'intern' || e.type === 'intern_unpaid'
    ).map((i) => ({
      ...i,
      mentor: 'Durgadas Barhate',
      team: 'BMC Control-M',
      allocationPercent: i.type === 'intern_unpaid' ? 50 : 80,
    }));
    return mockDelay(interns);
  }
  const { data } = await axiosClient.get(ENDPOINTS.employees.list, { params: { type: 'intern' } });
  return data;
}

