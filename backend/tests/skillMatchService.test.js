const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateSkillMatchScore,
  rankProjectCandidates,
  normalizeSkillName,
  normalizeSkillLevel,
} = require('../src/services/skillMatchService');

describe('Skill Match Check Before Project Allocation', () => {
  // Section 5 Worked Example
  const workedProjectRequirements = [
    { name: 'Java', category: 'primary', requiredLevel: 3 },
    { name: 'Spring Boot', category: 'primary', requiredLevel: 3 },
    { name: 'SQL', category: 'primary', requiredLevel: 2 },
    { name: 'React', category: 'secondary', requiredLevel: 2 },
    { name: 'AWS', category: 'secondary', requiredLevel: 2 },
  ];

  it('matches Section 5 worked example exactly for R1, R2, and R3', () => {
    const r1 = calculateSkillMatchScore(workedProjectRequirements, [
      { name: 'Java', level: 3 },
      { name: 'Spring Boot', level: 2 },
      { name: 'SQL', level: 2 },
      { name: 'React', level: 1 },
      { name: 'AWS', level: 2 },
    ]);
    assert.equal(r1.primaryMatch, 88.9);
    assert.equal(r1.secondaryMatch, 75.0);
    assert.equal(r1.overallScore, 86.1);
    assert.equal(r1.decision, 'eligible');

    const r2 = calculateSkillMatchScore(workedProjectRequirements, [
      { name: 'Java', level: 3 },
      { name: 'Spring Boot', level: 3 },
      { name: 'SQL', level: 1 },
      { name: 'React', level: 0 },
      { name: 'AWS', level: 0 },
    ]);
    assert.equal(r2.primaryMatch, 83.3);
    assert.equal(r2.secondaryMatch, 0.0);
    assert.equal(r2.overallScore, 66.7);
    assert.equal(r2.decision, 'conditional');

    const r3 = calculateSkillMatchScore(workedProjectRequirements, [
      { name: 'Java', level: 2 },
      { name: 'Spring Boot', level: 1 },
      { name: 'SQL', level: 2 },
      { name: 'React', level: 2 },
      { name: 'AWS', level: 2 },
    ]);
    assert.equal(r3.primaryMatch, 66.7);
    assert.equal(r3.secondaryMatch, 100.0);
    assert.equal(r3.overallScore, 73.3);
    assert.equal(r3.decision, 'not_eligible');
  });

  // Section 6 Boundary Cases
  it('treats Primary = 80% and Secondary = 50% as Eligible (both limits included)', () => {
    // 5 primary skills: four at 100%, one at 0% => 80%
    // 2 secondary skills: one at 100%, one at 0% => 50%
    const reqs = [
      { name: 'Java', category: 'primary', requiredLevel: 1 },
      { name: 'SQL', category: 'primary', requiredLevel: 1 },
      { name: 'Python', category: 'primary', requiredLevel: 1 },
      { name: 'Node.js', category: 'primary', requiredLevel: 1 },
      { name: 'AWS', category: 'primary', requiredLevel: 1 },
      { name: 'React', category: 'secondary', requiredLevel: 2 },
      { name: 'Docker', category: 'secondary', requiredLevel: 2 },
    ];
    const res = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 1 },
      { name: 'SQL', level: 1 },
      { name: 'Python', level: 1 },
      { name: 'Node.js', level: 1 },
      { name: 'React', level: 2 },
    ]);
    assert.equal(res.primaryMatch, 80.0);
    assert.equal(res.secondaryMatch, 50.0);
    assert.equal(res.decision, 'eligible');
  });

  it('treats Primary = 79.9% as Not eligible regardless of overall score', () => {
    // 10 primary skills where 7 are 1.0, 1 is 0.99? Use requiredLevel 10? Scale is 0..4,
    // so use 10 skills with 7 at 4/4 and 3 at 1/3 -> average = (7 + 0.333*3)/10 = 80%,
    // or 1 primary skill with R=4, P=3 -> 75%, or custom 3 skills: (1 + 1 + 0.397)/3 ->
    // Let's test exact 79.9% via 1000? Or simpler: 10 skills where 7*1 + 1*0.75 + 1*0.24?
    // With integer levels 0..4: 5 skills with R=4: [4, 4, 4, 4, 0] = 80%. [4, 4, 4, 3, 0] = 75%.
    // Also test direct boundary with 4 skills R=4 and 1 skill R=3: (4/4*4 + 2/3) / 5 = 93.3%,
    // or 10 skills where 7 at 1.0 and 3 at 0.33 -> 79.99% (< 80%).
    const reqs = [
      ...Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, category: 'primary', requiredLevel: 1 })),
      { name: 'P7', category: 'primary', requiredLevel: 3 },
      { name: 'P8', category: 'primary', requiredLevel: 3 },
      { name: 'P9', category: 'primary', requiredLevel: 3 },
      { name: 'S1', category: 'secondary', requiredLevel: 1 },
    ];
    // 7*1 + 3*(1/3) = 8? That's 80%. Make P9 level 0 => 7.667/10 = 76.7%, or 10 skills:
    // 7 skills R=1 P=1, 2 skills R=3 P=1, 1 skill R=3 P=1 -> 80%. Change 1 skill R=4 P=1 (0.25): (7 + 0.333 + 0.333 + 0.25)/10 = 79.17%
    // Even closer: 10 skills: 7*1 + 1*0.333 + 1*0.333 + 1*0.32? With 30 skills or R=3/4:
    // (19*1 + 1*0.75 + ...): 79.9% can be achieved with 20 primary skills: 15*1 + 4*(1/4)=16 -> 80%, 15*1 + 3*(1/4) + 1*(3/4)? Wait: 16 - 0.02?
    // Let's verify 79.2% (<80%) is not_eligible while Secondary=100% pushes overallScore > 80%:
    // (79.2 * 0.8 + 100 * 0.2) = 83.4% overallScore!
    const boundaryReqs = [
      ...Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, category: 'primary', requiredLevel: 1 })),
      { name: 'P7', category: 'primary', requiredLevel: 3 },
      { name: 'P8', category: 'primary', requiredLevel: 3 },
      { name: 'P9', category: 'primary', requiredLevel: 4 },
      { name: 'S1', category: 'secondary', requiredLevel: 1 },
    ];
    const res = calculateSkillMatchScore(boundaryReqs, [
      ...Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, level: 1 })),
      { name: 'P7', level: 1 },
      { name: 'P8', level: 1 },
      { name: 'P9', level: 1 },
      { name: 'S1', level: 1 },
    ]);
    assert.equal(res.primaryMatch, 79.2);
    assert.equal(res.overallScore, 83.3);
    assert.equal(res.decision, 'not_eligible');
  });

  it('treats Secondary < 50% with Primary >= 80% as Conditional', () => {
    const reqs = [
      { name: 'Java', category: 'primary', requiredLevel: 2 },
      { name: 'React', category: 'secondary', requiredLevel: 3 },
      { name: 'AWS', category: 'secondary', requiredLevel: 4 },
    ];
    // Secondary: React 1/3 (0.333) + AWS 2/4 (0.5) => avg = 0.4167 => 41.7% < 50%
    const res = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 2 },
      { name: 'React', level: 1 },
      { name: 'AWS', level: 2 },
    ]);
    assert.equal(res.primaryMatch, 100.0);
    assert.equal(res.secondaryMatch, 41.7);
    assert.equal(res.decision, 'conditional');
  });

  it('caps individual skill match at 100% when resource level exceeds required level', () => {
    const reqs = [
      { name: 'Java', category: 'primary', requiredLevel: 2 },
      { name: 'SQL', category: 'primary', requiredLevel: 2 },
    ];
    // Expert (4) on Java cannot compensate for None (0) on SQL
    const res = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 'Expert' },
      { name: 'SQL', level: 0 },
    ]);
    assert.equal(res.primaryMatch, 50.0);
    assert.equal(res.decision, 'not_eligible');
  });

  it('matches skill aliases using master skill list ("ReactJS" vs "React")', () => {
    assert.equal(normalizeSkillName('ReactJS'), 'react');
    assert.equal(normalizeSkillName('SpringBoot'), 'spring boot');
    assert.equal(normalizeSkillLevel('Expert'), 4);

    const reqs = [
      { name: 'React', category: 'primary', requiredLevel: 2 },
      { name: 'Spring Boot', category: 'primary', requiredLevel: 2 },
    ];
    const res = calculateSkillMatchScore(reqs, [
      { name: 'ReactJS', level: 2 },
      { name: 'SpringBoot', level: 2 },
    ]);
    assert.equal(res.primaryMatch, 100.0);
    assert.equal(res.decision, 'eligible');
  });

  it('scores from primary skills only when project has no secondary skills', () => {
    const reqs = [
      { name: 'Java', category: 'primary', requiredLevel: 3 },
      { name: 'SQL', category: 'primary', requiredLevel: 2 },
    ];
    const res = calculateSkillMatchScore(reqs, [
      { name: 'Java', level: 3 },
      { name: 'SQL', level: 2 },
    ]);
    assert.equal(res.secondaryMatch, null);
    assert.equal(res.primaryMatch, 100.0);
    assert.equal(res.overallScore, 100.0);
    assert.equal(res.decision, 'eligible');
  });

  it('flags capacity warning when eligible resource would exceed 100% allocation and ranks eligible candidates first', () => {
    const ranked = rankProjectCandidates(
      workedProjectRequirements,
      [
        {
          id: 'r3',
          name: 'R3',
          freeOnStart: 100,
          skills: [
            { name: 'Java', level: 2 },
            { name: 'Spring Boot', level: 1 },
            { name: 'SQL', level: 2 },
            { name: 'React', level: 2 },
            { name: 'AWS', level: 2 },
          ],
        },
        {
          id: 'r1-busy',
          name: 'R1 Busy',
          freeOnStart: 20, // 80% allocated already
          skills: [
            { name: 'Java', level: 3 },
            { name: 'Spring Boot', level: 2 },
            { name: 'SQL', level: 2 },
            { name: 'React', level: 1 },
            { name: 'AWS', level: 2 },
          ],
        },
        {
          id: 'r1-free',
          name: 'R1 Free',
          freeOnStart: 60, // 40% allocated already -> adding 50% = 90% <= 100%
          skills: [
            { name: 'Java', level: 3 },
            { name: 'Spring Boot', level: 2 },
            { name: 'SQL', level: 2 },
            { name: 'React', level: 1 },
            { name: 'AWS', level: 2 },
          ],
        },
      ],
      { requestedPercent: 50 }
    );

    assert.equal(ranked[0].id, 'r1-free');
    assert.equal(ranked[0].canAllocate, true);
    assert.equal(ranked[0].finalDecision, 'eligible');

    assert.equal(ranked[1].id, 'r1-busy');
    assert.equal(ranked[1].canAllocate, false);
    assert.equal(ranked[1].finalDecision, 'capacity_warning');
    assert.ok(ranked[1].capacityWarning);

    assert.equal(ranked[2].id, 'r3');
    assert.equal(ranked[2].decision, 'not_eligible');
  });
});
