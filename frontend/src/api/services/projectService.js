import { axiosClient } from '../axiosClient';
import { ENDPOINTS } from '../endpoints';
import { mockDelay } from '../../mocks';
import { MOCK_PROJECTS } from '../../mocks/projects';
import { MOCK_ALLOCATIONS } from '../../mocks/allocations';
import { getManagedEmployees } from '../../utils/userStore';
import { calculateSkillMatchScore, matchScore } from '../../utils/calculations';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

let inMemoryProjects = [...MOCK_PROJECTS];

export function normalizeProject(raw) {
  if (!raw) return null;
  const skillRequirements = raw.skillRequirements || (Array.isArray(raw.skills) && raw.skills.length > 0 && typeof raw.skills[0] === 'object' ? raw.skills : null);
  return {
    id: raw.id,
    name: raw.name,
    client: raw.client_name || raw.client,
    clientId: raw.client_id || raw.clientId,
    managerId: raw.manager_id || raw.managerId,
    managerName: raw.manager_name || raw.managerName || 'Unassigned',
    status: raw.status,
    startDate: raw.start_date || raw.startDate,
    dueDate: raw.due_date || raw.dueDate,
    budget: raw.budget,
    contractValue: raw.contract_value || raw.contractValue,
    invoiced: raw.invoiced,
    teamCount: Number(raw.team_count || raw.teamCount || 0),
    workPercent: Number(raw.work_percent || raw.workPercent || 0),
    timePercent: Number(raw.time_percent || raw.timePercent || 0),
    health: raw.health || 'on_track',
    technologies: raw.technologies || (Array.isArray(raw.skills) ? raw.skills.map((s) => (typeof s === 'string' ? s : s.name)) : []),
    skillRequirements: skillRequirements || (raw.technologies || []).map((t) => ({ name: t, category: 'primary', requiredLevel: 2 })),
    description: raw.description || '',
    documents: raw.documents || [],
    clientSignOff: Boolean(raw.client_sign_off ?? raw.clientSignOff ?? false),
    signedOffAt: raw.signed_off_at || raw.signedOffAt || null,
    postponeReason: raw.postpone_reason || raw.postponeReason || null,
    postponedAt: raw.postponed_at || raw.postponedAt || null,
    closureChecklist: raw.closure_checklist || raw.closureChecklist || null,
    closedAt: raw.closed_at || raw.closedAt || null,
  };
}

export async function getProjects() {
  if (USE_MOCK) {
    return mockDelay(inMemoryProjects.map(normalizeProject));
  }
  const { data } = await axiosClient.get(ENDPOINTS.projects.list);
  const list = Array.isArray(data) ? data : data.projects || [];
  return list.map(normalizeProject);
}

export async function getProjectById(id) {
  if (USE_MOCK) {
    const found = inMemoryProjects.find((p) => p.id === id);
    return mockDelay(found ? normalizeProject(found) : null);
  }
  const { data } = await axiosClient.get(ENDPOINTS.projects.detail(id));
  return normalizeProject(data.project || data);
}

export async function createProject(projectData) {
  if (USE_MOCK) {
    const newProj = {
      id: `proj-${Date.now()}`,
      name: projectData.name,
      client: projectData.clientName || 'Client',
      clientId: projectData.clientId || 'cli-new',
      managerId: projectData.managerId || null,
      managerName: projectData.managerName || 'Unassigned',
      status: 'new',
      startDate: projectData.startDate,
      dueDate: projectData.dueDate,
      budget: projectData.budget || null,
      contractValue: projectData.budget || null,
      invoiced: null,
      teamCount: 0,
      workPercent: 0,
      timePercent: 0,
      health: 'on_track',
      technologies: projectData.technologies || [],
      description: projectData.description || '',
      documents: projectData.documents || [],
    };
    inMemoryProjects.unshift(newProj);
    return mockDelay(normalizeProject(newProj), 400);
  }

  const { data } = await axiosClient.post(ENDPOINTS.projects.create, projectData);
  return normalizeProject(data.project || data);
}

export async function updateProject(id, updateData) {
  if (USE_MOCK) {
    const idx = inMemoryProjects.findIndex((p) => p.id === id);
    if (idx !== -1) {
      inMemoryProjects[idx] = { ...inMemoryProjects[idx], ...updateData };
      return mockDelay(normalizeProject(inMemoryProjects[idx]), 300);
    }
    return mockDelay(null);
  }
  const { data } = await axiosClient.patch(ENDPOINTS.projects.update(id), updateData);
  return normalizeProject(data.project || data);
}

export async function uploadDocument(projectId, fileData) {
  if (USE_MOCK) {
    const doc = {
      id: `doc-${Date.now()}`,
      type: fileData.type || 'Other',
      name: fileData.file?.name || fileData.name || 'document.pdf',
      url: '#',
    };
    const proj = inMemoryProjects.find((p) => p.id === projectId);
    if (proj) {
      proj.documents = proj.documents || [];
      proj.documents.push(doc);
    }
    return mockDelay(doc, 350);
  }

  const formData = new FormData();
  formData.append('file', fileData.file);
  formData.append('type', fileData.type);
  const { data } = await axiosClient.post(ENDPOINTS.projects.documents(projectId), formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function closeProject(projectId, closureData = {}) {
  const { checklist = [], releaseAllocations = true } = closureData;
  if (USE_MOCK) {
    const closedAt = new Date().toISOString();
    const idx = inMemoryProjects.findIndex((p) => p.id === projectId);
    if (idx !== -1) {
      inMemoryProjects[idx] = {
        ...inMemoryProjects[idx],
        status: 'completed',
        closureChecklist: checklist,
        closedAt,
      };
    }
    if (releaseAllocations) {
      for (const alloc of MOCK_ALLOCATIONS) {
        if ((alloc.projectId || alloc.project_id) === projectId) {
          alloc.status = 'RELEASED';
        }
      }
    }
    return mockDelay({
      success: true,
      projectId,
      status: 'completed',
      checklist,
      closedAt,
    }, 300);
  }
  const { data } = await axiosClient.post(ENDPOINTS.projects.close(projectId), {
    checklist,
    releaseAllocations,
  });
  return data;
}

export async function getProjectMatches(projectId, options = {}) {
  if (USE_MOCK) {
    const proj = inMemoryProjects.find((p) => p.id === projectId) || inMemoryProjects[0];
    const normalized = normalizeProject(proj);
    const requirements = normalized?.skillRequirements || [];
    const requestedPercent = Number(options.requestedPercent || 0);

    const employees = getManagedEmployees().filter(
      (e) => (e.skills || []).length > 0 && !String(e.designation || '').toLowerCase().includes('manager')
    );

    const tierRank = { eligible: 0, capacity_warning: 1, conditional: 2, not_eligible: 3 };

    const evaluated = employees.map((emp) => {
      const empAllocs = MOCK_ALLOCATIONS.filter(
        (a) => (a.employeeId || a.employee_id) === emp.id && a.status !== 'RELEASED'
      );
      const allocatedPct = empAllocs.reduce((sum, a) => sum + Number(a.percent || 0), 0);
      const freeOnStart = empAllocs.length > 0
        ? Math.max(0, 100 - allocatedPct)
        : Number(emp.freePct ?? 100);

      const skillResult = calculateSkillMatchScore(requirements, emp.skills || []);
      const projected = (100 - freeOnStart) + requestedPercent;
      const capacityExceeded = requestedPercent > 0 ? projected > 100 : freeOnStart <= 0;
      const finalDecision =
        skillResult.decision === 'eligible' && capacityExceeded
          ? 'capacity_warning'
          : skillResult.decision;

      return {
        id: emp.id,
        name: emp.name,
        designation: emp.designation || 'Developer',
        skillMatch: skillResult.overallScore,
        primaryMatch: skillResult.primaryMatch,
        secondaryMatch: skillResult.secondaryMatch,
        overallScore: skillResult.overallScore,
        decision: skillResult.decision,
        decisionLabel: skillResult.decisionLabel,
        finalDecision,
        canAllocate: skillResult.decision === 'eligible' && !capacityExceeded,
        requiresManagerReview: skillResult.decision === 'conditional',
        skillBreakdown: skillResult.skillBreakdown,
        freeOnStart,
        availability: freeOnStart >= 100 ? 'available' : freeOnStart > 0 ? 'partially_available' : 'fully_allocated',
        score: matchScore(skillResult.overallScore, freeOnStart),
      };
    });

    evaluated.sort((a, b) => {
      const tierDiff = (tierRank[a.finalDecision] ?? 9) - (tierRank[b.finalDecision] ?? 9);
      if (tierDiff !== 0) return tierDiff;
      if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
      return b.freeOnStart - a.freeOnStart;
    });

    return mockDelay(evaluated);
  }

  const { data } = await axiosClient.get(ENDPOINTS.projects.matches(projectId), { params: options });
  return data;
}

export async function previewProjectMatches(payload = {}) {
  if (USE_MOCK) {
    const requirements = payload.requirements || [];
    const employees = getManagedEmployees().filter((e) => (e.skills || []).length > 0);
    const matches = employees.map((emp) => {
      const res = calculateSkillMatchScore(requirements, emp.skills || []);
      return {
        id: emp.id,
        name: emp.name,
        designation: emp.designation,
        freeOnStart: Number(emp.freePct ?? 100),
        ...res,
      };
    });
    matches.sort((a, b) => b.overallScore - a.overallScore);
    return mockDelay({ requirements, matches });
  }
  const { data } = await axiosClient.post(ENDPOINTS.projects.matchPreview, payload);
  return data;
}

export async function getProjectStaffing(projectId) {
  if (USE_MOCK) {
    // Coverage per required skill
    const staffing = [
      { skill: 'Control-M', coveredBy: ['S. Iyer', 'Durgadas Barhate'], freeCount: 1, status: 'Covered' },
      { skill: 'Python', coveredBy: ['S. Iyer', 'K. Desai', 'A. Rao'], freeCount: 2, status: 'Covered' },
      { skill: 'React', coveredBy: ['A. Rao'], freeCount: 0, status: 'Gap' },
      { skill: 'PostgreSQL', coveredBy: ['K. Desai', 'Sneha Patel'], freeCount: 1, status: 'Covered' },
      { skill: 'AWS', coveredBy: [], freeCount: 0, status: 'Gap' },
    ];
    return mockDelay(staffing);
  }
  const { data } = await axiosClient.get(ENDPOINTS.projects.staffing(projectId));
  return data;
}

