import { axiosClient } from '../axiosClient';

const BASE_URL = '/google-sheet-sync/staging';

// Fetch paginated staging responses, optional filters
export async function getStagedResponses(params = {}) {
  const { data } = await axiosClient.get(BASE_URL, {
    params: {
      page: params.page || 1,
      limit: params.limit || 10,
      ...(params.status ? { status: params.status } : {}),
      ...(params.search ? { search: params.search } : {}),
    },
  });

  return data;
}

// Fetch one response with complete details
export async function getStagedResponseById(id) {
  const { data } = await axiosClient.get(`${BASE_URL}/${id}`);
  return data;
}

// Match a submission with an existing employee
export async function matchStagedResponse(id, employeeId) {
  const { data } = await axiosClient.patch(`${BASE_URL}/${id}/match`, {
    employee_id: employeeId,
  });

  return data;
}

export async function searchExistingEmployees(search) {
  const { data } = await axiosClient.get('/google-sheet-sync/employees/search', {
    params: { q: search },
  });

  return data.data || [];
}

// Approve or reject a submission
export async function reviewStagedResponse(id, decision) {
  if (!['approve', 'reject'].includes(decision)) {
    throw new Error('Decision must be approve or reject');
  }

  const { data } = await axiosClient.patch(`${BASE_URL}/${id}/review`, {
    decision,
  });

  return data;
}

// Import an approved submission into BMC
export async function importStagedResponse(id) {
  const { data } = await axiosClient.post(`${BASE_URL}/${id}/import`);
  return data;
}

export default {
  getStagedResponses,
  getStagedResponseById,
  matchStagedResponse,
  reviewStagedResponse,
  importStagedResponse,
};