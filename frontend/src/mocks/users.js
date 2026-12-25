import { ROLES } from '../constants/roles';

function createMockJwt(user) {
  // Mock JWT with 7-day expiration
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const payload = btoa(
    JSON.stringify({
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      exp,
    })
  );
  const signature = btoa('mock-signature');
  return `${header}.${payload}.${signature}`;
}

export const MOCK_USERS = [
  {
    id: 'usr-1',
    name: 'Test Owner',
    email: 'owner@test.com',
    password: 'Owner@123',
    role: ROLES.OWNER,
    isActive: true,
  },
  {
    id: 'usr-2',
    name: 'Test Sales',
    email: 'sales@test.com',
    password: 'Sales@123',
    role: ROLES.SALES,
    isActive: true,
  },
  {
    id: 'usr-3',
    name: 'Durgadas Barhate', // Test Manager
    email: 'manager@test.com',
    password: 'Manager@123',
    role: ROLES.MANAGER,
    isActive: true,
  },
  {
    id: 'usr-4',
    name: 'Test Employee',
    email: 'employee@test.com',
    password: 'Employee@123',
    role: ROLES.EMPLOYEE,
    isActive: true,
  },
  {
    id: 'usr-5',
    name: 'Test HR',
    email: 'hr@test.com',
    password: 'Hr@123',
    role: ROLES.HR,
    isActive: true,
  },
  {
    id: 'usr-6',
    name: 'Inactive User',
    email: 'inactive@test.com',
    password: 'Inactive@123',
    role: ROLES.EMPLOYEE,
    isActive: false,
  },
];

export const MOCK_PASSWORD = 'Test@1234';

export function findMockUserByEmail(email) {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return MOCK_USERS.find((u) => {
    const uEmail = u.email.toLowerCase();
    if (uEmail === normalized) return true;
    const prefix = uEmail.split('@')[0];
    const normPrefix = normalized.split('@')[0];
    return prefix === normPrefix;
  });
}

export function generateUserToken(user) {
  return createMockJwt(user);
}

