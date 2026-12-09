import { MOCK_USERS, MOCK_PASSWORD } from '../mocks/users';
import { MOCK_EMPLOYEES } from '../mocks/employees';
import { MOCK_SKILLS } from '../mocks/skills';
import { EMPLOYEE_TYPE } from '../constants/statuses';

const USERS_STORAGE_KEY = 'bmc_managed_users_v1';
const EMPLOYEES_STORAGE_KEY = 'bmc_managed_employees_v1';

// Extended keyword dictionary for resume skill detection
const EXTRA_SKILL_KEYWORDS = [
  { keyword: 'docker', canonical: 'DevOps' },
  { keyword: 'kubernetes', canonical: 'DevOps' },
  { keyword: 'ci/cd', canonical: 'DevOps' },
  { keyword: 'jenkins', canonical: 'DevOps' },
  { keyword: 'terraform', canonical: 'AWS' },
  { keyword: 'ec2', canonical: 'AWS' },
  { keyword: 's3', canonical: 'AWS' },
  { keyword: 'lambda', canonical: 'AWS' },
  { keyword: 'pytorch', canonical: 'Deep Learning' },
  { keyword: 'tensorflow', canonical: 'Deep Learning' },
  { keyword: 'neural network', canonical: 'Deep Learning' },
  { keyword: 'machine learning', canonical: 'AI/ML' },
  { keyword: 'llm', canonical: 'AI/ML' },
  { keyword: 'nlp', canonical: 'AI/ML' },
  { keyword: 'selenium', canonical: 'Automation Testing' },
  { keyword: 'playwright', canonical: 'Automation Testing' },
  { keyword: 'cypress', canonical: 'Automation Testing' },
  { keyword: 'figma', canonical: 'UI/UX Design' },
  { keyword: 'postgres', canonical: 'PostgreSQL' },
  { keyword: 'express', canonical: 'Node.js' },
  { keyword: 'fastapi', canonical: 'Python' },
  { keyword: 'django', canonical: 'Python' },
  { keyword: 'spring', canonical: 'Java' },
  { keyword: 'next.js', canonical: 'React' },
];

export function getManagedUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return MOCK_USERS.map((u) => ({ ...u }));
}

function saveManagedUsers(list) {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function getManagedEmployees() {
  let extras = [];
  try {
    const raw = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) extras = parsed;
    }
  } catch {
    // ignore
  }
  return [...MOCK_EMPLOYEES, ...extras];
}

function saveExtraEmployee(emp) {
  let extras = [];
  try {
    const raw = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) extras = parsed;
    }
  } catch {
    // ignore
  }
  const idx = extras.findIndex((e) => e.email?.toLowerCase() === emp.email?.toLowerCase());
  if (idx >= 0) {
    extras[idx] = { ...extras[idx], ...emp };
  } else {
    extras.unshift(emp);
  }
  try {
    localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(extras));
  } catch {
    // ignore
  }
}

export function findManagedUserByEmail(email) {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  const users = getManagedUsers();

  // Exact match first
  const exact = users.find((u) => u.email.toLowerCase() === normalized);
  if (exact) return exact;

  // @test.com <-> @bmc.com alias only for built-in @test.com demo users
  const [normPrefix, normDomain] = normalized.split('@');
  if (normDomain === 'bmc.com' || normDomain === 'test.com') {
    return (
      users.find((u) => {
        const [uPrefix, uDomain] = u.email.toLowerCase().split('@');
        return uDomain === 'test.com' && uPrefix === normPrefix;
      }) || null
    );
  }
  return null;
}

export function addRecruitedUser({
  name,
  email,
  password,
  role = 'employee',
  designation = 'Software Engineer',
  department = 'Engineering',
  weeklyHours = 40,
  skills = [],
  resumeName = '',
  resumeUrl = '',
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (!cleanName || !cleanEmail || !password) {
    throw new Error('Name, email, and initial password are required.');
  }

  const users = getManagedUsers();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error(`An account with email "${cleanEmail}" already exists.`);
  }

  const newUserId = `usr-${Date.now()}`;
  const newUser = {
    id: newUserId,
    name: cleanName,
    email: cleanEmail,
    password,
    role,
    designation,
    department,
    isActive: true,
    mustChangePassword: true,
    recruitedAt: new Date().toISOString().slice(0, 10),
    resumeName,
  };

  saveManagedUsers([newUser, ...users]);

  const skillObjects = (skills || []).map((s, idx) => {
    const label = typeof s === 'string' ? s : s.name;
    const found = MOCK_SKILLS.find((ms) => ms.name.toLowerCase() === String(label).toLowerCase());
    return {
      skillId: found?.id || `skl-ext-${idx}`,
      name: found?.name || label,
      level: 2,
      years: 2,
    };
  });

  const newEmployee = {
    id: `emp-${Date.now()}`,
    userId: newUserId,
    name: cleanName,
    email: cleanEmail,
    type: EMPLOYEE_TYPE.EMPLOYEE,
    designation,
    weeklyHours: Number(weeklyHours || 40),
    hasSkillsForm: true,
    freePct: 100,
    availability: 'available',
    skills: skillObjects,
    currentProjects: [],
    resumeName,
    resumeUrl,
  };
  saveExtraEmployee(newEmployee);

  return { user: newUser, employee: newEmployee };
}

export function updateManagedUserRole(userId, newRole) {
  const users = getManagedUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], role: newRole };
  saveManagedUsers(users);
  return users[idx];
}

export function toggleManagedUserActive(userId) {
  const users = getManagedUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], isActive: !users[idx].isActive };
  saveManagedUsers(users);
  return users[idx];
}

export function changeManagedUserPassword(email, currentPassword, newPassword) {
  if (!email) throw new Error('User email missing.');
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }

  const users = getManagedUsers();
  const target = findManagedUserByEmail(email);
  if (!target) {
    throw new Error('User account not found.');
  }

  const expected = target.password || MOCK_PASSWORD;
  if (currentPassword !== expected && currentPassword !== MOCK_PASSWORD) {
    throw new Error('Current password is incorrect.');
  }

  const idx = users.findIndex((u) => u.id === target.id);
  if (idx !== -1) {
    users[idx] = {
      ...users[idx],
      password: newPassword,
      mustChangePassword: false,
    };
    saveManagedUsers(users);
  }
  return { success: true };
}

/**
 * Extracts readable text from uploaded resume files (.txt, .md, .csv, .pdf ASCII segments)
 */
export async function extractReadableResumeText(file) {
  if (!file) return '';
  try {
    const raw = await file.text();
    // Filter printable ASCII text cleanly if PDF/binary headers are present
    const printable = raw.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s+/g, ' ');
    return printable.slice(0, 12000);
  } catch {
    return '';
  }
}

/**
 * Smart in-browser AI Skill Matcher against MOCK_SKILLS & target request skills.
 */
export function analyzeResumeContent(text = '', fileName = '', requiredSkills = []) {
  const corpus = `${fileName} ${text}`.toLowerCase();
  const detectedSet = new Set();

  MOCK_SKILLS.forEach((sk) => {
    const token = sk.name.toLowerCase();
    if (token === 'java') {
      if (/\bjava\b/i.test(corpus)) detectedSet.add(sk.name);
    } else if (token === 'sql') {
      if (/\bsql\b/i.test(corpus)) detectedSet.add(sk.name);
    } else if (token === 'c++') {
      if (/c\+\+|cpp/i.test(corpus)) detectedSet.add(sk.name);
    } else if (corpus.includes(token)) {
      detectedSet.add(sk.name);
    }
  });

  EXTRA_SKILL_KEYWORDS.forEach(({ keyword, canonical }) => {
    if (corpus.includes(keyword)) {
      detectedSet.add(canonical);
    }
  });

  // Fallback: if binary PDF text couldn't be parsed directly in-browser, match filename hints or suggest review
  const detectedSkills = Array.from(detectedSet);

  // Extract years of experience if mentioned (e.g. "4 years", "5+ yrs")
  const expMatch = corpus.match(/(\d+(?:\.\d+)?)\+?\s*(?:years|yrs)\b/i);
  const experienceYears = expMatch ? Number(expMatch[1]) : null;

  // Calculate AI Match % against requiredSkills
  const cleanRequired = (requiredSkills || []).map((r) => String(r).trim()).filter(Boolean);
  let matchPercent = 0;
  if (cleanRequired.length > 0) {
    const matchedReqCount = cleanRequired.filter((req) =>
      detectedSkills.some(
        (d) =>
          d.toLowerCase() === req.toLowerCase() ||
          d.toLowerCase().includes(req.toLowerCase()) ||
          req.toLowerCase().includes(d.toLowerCase())
      )
    ).length;
    matchPercent = Math.round((matchedReqCount / cleanRequired.length) * 100);
  } else {
    matchPercent = Math.min(95, detectedSkills.length * 20);
  }

  return {
    detectedSkills,
    experienceYears,
    matchPercent,
    aiRecommended: matchPercent >= 60 || detectedSkills.length >= 2,
  };
}
