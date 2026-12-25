/**
 * Skill Match Check Before Project Allocation
 *
 * Implements the calculation method, decision rules, skill scale,
 * alias normalization, and capacity-aware ranking specified in
 * "Skill Match Check Before Project Allocation".
 */

const SKILL_LEVEL_SCALE = {
  none: 0,
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  expert: 4,
};

const SKILL_LEVEL_LABELS = {
  0: 'None',
  1: 'Beginner',
  2: 'Intermediate',
  3: 'Advanced',
  4: 'Expert',
};

const WEIGHTS = {
  primary: 0.8,
  secondary: 0.2,
};

const MIN_THRESHOLDS = {
  primary: 80,
  secondary: 50,
};

// Master alias dictionary mapping common resume variants -> canonical skill key
const DEFAULT_SKILL_ALIASES = {
  react: ['reactjs', 'react.js', 'react js'],
  'node.js': ['nodejs', 'node js', 'node'],
  'spring boot': ['springboot', 'spring-boot'],
  postgresql: ['postgres', 'psql', 'postgre sql'],
  'control-m': ['controlm', 'control m'],
  javascript: ['js', 'ecmascript', 'es6'],
  typescript: ['ts'],
  'ai/ml': ['aiml', 'ai ml', 'machine learning', 'ml'],
  aws: ['amazon web services'],
  'qa testing': ['qa', 'quality assurance', 'testing'],
  'c++': ['cpp'],
  'ui/ux design': ['ui/ux', 'ui ux', 'ux design', 'ui design'],
};

function buildAliasLookup(customMasterSkills = []) {
  const lookup = new Map();

  const register = (canonical, alias) => {
    const normAlias = canonicalizeKey(alias);
    const normCanonical = canonicalizeKey(canonical);
    if (normAlias) lookup.set(normAlias, normCanonical);
  };

  for (const [canonical, variants] of Object.entries(DEFAULT_SKILL_ALIASES)) {
    register(canonical, canonical);
    for (const variant of variants) {
      register(canonical, variant);
    }
  }

  for (const skill of customMasterSkills) {
    if (!skill || !skill.name) continue;
    register(skill.name, skill.name);
    if (Array.isArray(skill.aliases)) {
      for (const alias of skill.aliases) {
        register(skill.name, alias);
      }
    }
  }

  return lookup;
}

function canonicalizeKey(name) {
  if (!name) return '';
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[\s._-]+/g, ' ')
    .trim();
}

/**
 * Normalizes a skill name using the master skill list and common resume aliases
 * (e.g. "ReactJS" -> "react", "React" -> "react").
 */
function normalizeSkillName(name, aliasLookup = buildAliasLookup()) {
  const key = canonicalizeKey(name);
  if (!key) return '';
  if (aliasLookup.has(key)) return aliasLookup.get(key);
  const compact = key.replace(/\s+/g, '');
  for (const [aliasKey, canonical] of aliasLookup.entries()) {
    if (aliasKey.replace(/\s+/g, '') === compact) {
      return canonical;
    }
  }
  return key;
}

/**
 * Converts numeric or string skill levels into the 0..4 scale.
 */
function normalizeSkillLevel(level) {
  if (level === null || level === undefined || level === '') return 0;
  if (typeof level === 'number' && !Number.isNaN(level)) {
    return Math.max(0, Math.min(4, level));
  }
  const str = String(level).trim().toLowerCase();
  if (str in SKILL_LEVEL_SCALE) {
    return SKILL_LEVEL_SCALE[str];
  }
  const parsed = Number(str);
  if (!Number.isNaN(parsed)) {
    return Math.max(0, Math.min(4, parsed));
  }
  return 0;
}

function roundTo1(value) {
  return Math.round((Number(value) + Number.EPSILON) * 10) / 10;
}

function roundTo2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Evaluates a single resource's skill match against project requirements.
 *
 * @param {Array<{ skillId?: string, name: string, category?: 'primary'|'secondary', requiredLevel?: number|string }>} projectRequirements
 * @param {Array<{ skillId?: string, name: string, level: number|string }>} resourceSkills
 * @param {{ masterSkills?: Array }} options
 */
function calculateSkillMatchScore(projectRequirements = [], resourceSkills = [], options = {}) {
  const aliasLookup = buildAliasLookup(options.masterSkills || []);

  // Index resource skills by skillId and canonical normalized name (taking highest level if duplicated)
  const byId = new Map();
  const byName = new Map();

  for (const skill of resourceSkills || []) {
    const level = normalizeSkillLevel(skill.level);
    if (skill.skillId || skill.skill_id) {
      const idKey = String(skill.skillId || skill.skill_id);
      byId.set(idKey, Math.max(byId.get(idKey) ?? 0, level));
    }
    const normName = normalizeSkillName(skill.name || skill.skillName, aliasLookup);
    if (normName) {
      byName.set(normName, Math.max(byName.get(normName) ?? 0, level));
    }
  }

  const primaryBreakdown = [];
  const secondaryBreakdown = [];

  for (const req of projectRequirements || []) {
    const category = String(req.category || 'primary').toLowerCase() === 'secondary' ? 'secondary' : 'primary';
    const requiredLevel = normalizeSkillLevel(
      req.requiredLevel !== undefined ? req.requiredLevel : (req.required_level !== undefined ? req.required_level : 2)
    );
    const reqId = req.skillId || req.skill_id;
    const normName = normalizeSkillName(req.name || req.skillName, aliasLookup);

    let actualLevel = 0;
    if (reqId && byId.has(String(reqId))) {
      actualLevel = byId.get(String(reqId));
    } else if (normName && byName.has(normName)) {
      actualLevel = byName.get(normName);
    }

    // Step 1: Skill match = min(P / R, 1)
    const matchRatio = requiredLevel <= 0 ? 1 : Math.min(actualLevel / requiredLevel, 1);

    const entry = {
      skillId: reqId || null,
      name: req.name || req.skillName,
      category,
      requiredLevel,
      requiredLabel: SKILL_LEVEL_LABELS[requiredLevel] || String(requiredLevel),
      actualLevel,
      actualLabel: SKILL_LEVEL_LABELS[actualLevel] || String(actualLevel),
      matchRatio: roundTo2(matchRatio),
      matchPercent: roundTo1(matchRatio * 100),
      _rawRatio: matchRatio,
    };

    if (category === 'secondary') {
      secondaryBreakdown.push(entry);
    } else {
      primaryBreakdown.push(entry);
    }
  }

  // Step 2: Category averages
  const hasPrimary = primaryBreakdown.length > 0;
  const hasSecondary = secondaryBreakdown.length > 0;

  const primaryMatchRaw = hasPrimary
    ? (primaryBreakdown.reduce((sum, s) => sum + s._rawRatio, 0) / primaryBreakdown.length) * 100
    : 100;

  const secondaryMatchRaw = hasSecondary
    ? (secondaryBreakdown.reduce((sum, s) => sum + s._rawRatio, 0) / secondaryBreakdown.length) * 100
    : null;

  // Step 3: Overall score
  const overallScoreRaw = hasSecondary
    ? WEIGHTS.primary * primaryMatchRaw + WEIGHTS.secondary * secondaryMatchRaw
    : primaryMatchRaw;

  // Step 4: Allocation decision
  const eps = 1e-9;
  let decision;
  let decisionLabel;

  if (primaryMatchRaw < MIN_THRESHOLDS.primary - eps) {
    decision = 'not_eligible';
    decisionLabel = 'Not eligible';
  } else if (hasSecondary && secondaryMatchRaw < MIN_THRESHOLDS.secondary - eps) {
    decision = 'conditional';
    decisionLabel = 'Conditional';
  } else {
    decision = 'eligible';
    decisionLabel = 'Eligible';
  }

  return {
    primaryMatch: roundTo1(primaryMatchRaw),
    secondaryMatch: hasSecondary ? roundTo1(secondaryMatchRaw) : null,
    overallScore: roundTo1(overallScoreRaw),
    decision,
    decisionLabel,
    hasPrimary,
    hasSecondary,
    skillBreakdown: [
      ...primaryBreakdown.map(({ _rawRatio, ...rest }) => rest),
      ...secondaryBreakdown.map(({ _rawRatio, ...rest }) => rest),
    ],
  };
}

/**
 * Ranks project candidates using skill match eligibility first, then overall skill score,
 * and evaluates free capacity for the requested allocation.
 */
function rankProjectCandidates(projectRequirements = [], candidates = [], options = {}) {
  const requestedPercent = Number(options.requestedPercent || 0);

  const evaluated = (candidates || []).map((candidate) => {
    const match = calculateSkillMatchScore(projectRequirements, candidate.skills || [], options);
    const freeOnStart = Math.max(0, Math.min(100, Number(candidate.freeOnStart ?? candidate.freePct ?? 100)));
    const projectedAllocation = (100 - freeOnStart) + requestedPercent;
    const capacityExceeded = requestedPercent > 0 ? projectedAllocation > 100 + 1e-9 : freeOnStart <= 0;

    let finalDecision = match.decision;
    let capacityWarning = null;
    if (match.decision === 'eligible' && capacityExceeded) {
      finalDecision = 'capacity_warning';
      capacityWarning = requestedPercent > 0
        ? `Allocating ${requestedPercent}% would raise total allocation to ${Math.round(projectedAllocation)}% (> 100%).`
        : 'Resource has no free capacity remaining.';
    }

    const combinedScore = Math.round(0.6 * match.overallScore + 0.4 * freeOnStart);

    return {
      id: candidate.id,
      name: candidate.name,
      email: candidate.email || null,
      designation: candidate.designation || 'Specialist',
      weeklyHours: Number(candidate.weeklyHours || 40),
      freeOnStart,
      freeHours: Number(((Number(candidate.weeklyHours || 40) * freeOnStart) / 100).toFixed(2)),
      skillMatch: match.overallScore,
      primaryMatch: match.primaryMatch,
      secondaryMatch: match.secondaryMatch,
      overallScore: match.overallScore,
      decision: match.decision,
      decisionLabel: match.decisionLabel,
      finalDecision,
      canAllocate: match.decision === 'eligible' && !capacityExceeded,
      requiresManagerReview: match.decision === 'conditional',
      capacityWarning,
      availability: freeOnStart >= 100 ? 'available' : freeOnStart > 0 ? 'partially_available' : 'fully_allocated',
      score: combinedScore,
      skillBreakdown: match.skillBreakdown,
    };
  });

  // Sort order: eligible first -> conditional -> not_eligible, then by overallScore desc, then freeOnStart desc
  const tierRank = {
    eligible: 0,
    capacity_warning: 1,
    conditional: 2,
    not_eligible: 3,
  };

  evaluated.sort((a, b) => {
    const tierDiff = (tierRank[a.finalDecision] ?? 9) - (tierRank[b.finalDecision] ?? 9);
    if (tierDiff !== 0) return tierDiff;
    if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
    return b.freeOnStart - a.freeOnStart;
  });

  return evaluated;
}

module.exports = {
  SKILL_LEVEL_SCALE,
  SKILL_LEVEL_LABELS,
  WEIGHTS,
  MIN_THRESHOLDS,
  normalizeSkillName,
  normalizeSkillLevel,
  calculateSkillMatchScore,
  rankProjectCandidates,
};
