import type { DrawnTeam, SkillId, StudentRosterItem, TeamDraw } from '../src/types.ts';
import { SKILL_MAP, SKILLS } from '../src/constants/schoolData.ts';

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GenerateTeamsParams {
  students: StudentRosterItem[];
  pastDraws: TeamDraw[];
  teamCount: number;
  subject: string;
  turma: string;
  createdById: string;
  createdByName: string;
}

export function generateInclusiveTeams(params: GenerateTeamsParams): TeamDraw {
  const { students, pastDraws, subject, turma, createdById, createdByName } = params;
  const totalStudents = students.length;
  const safeTeamCount = Math.max(1, Math.min(params.teamCount, totalStudents));

  // Build pair history weight map from past draws in this class
  const pairHistory = new Map<string, number>();
  pastDraws.forEach((draw, drawIdx) => {
    // Most recent draws carry slightly more weight
    const recencyWeight = drawIdx >= pastDraws.length - 3 ? 1.5 : 1;
    for (const team of draw.teams) {
      const members = team.members;
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          const key = pairKey(members[i].id, members[j].id);
          pairHistory.set(key, (pairHistory.get(key) ?? 0) + recencyWeight);
        }
      }
    }
  });

  function scorePartition(groups: StudentRosterItem[][]): number {
    let score = 0;

    for (const group of groups) {
      const uniqueSkills = new Set<SkillId>();
      const pillars = new Set<string>();
      let hasSpeaker = false;
      let hasBehindScenes = false;

      for (const m of group) {
        for (const s of m.skills) {
          uniqueSkills.add(s);
          const def = SKILL_MAP[s];
          if (def) pillars.add(def.pillar);
        }
        if (m.preference === 'apresentacao' || m.skills.includes('oratoria')) {
          hasSpeaker = true;
        }
        if (
          m.preference === 'bastidores' ||
          m.skills.includes('roteiro') ||
          m.skills.includes('design')
        ) {
          hasBehindScenes = true;
        }
      }

      // Reward diverse skill coverage in each team
      score += uniqueSkills.size * 32;
      // Reward pillar diversity (communication + production + analysis + articulation)
      score += pillars.size * 28;
      // Reward pairing speakers with shy/behind-the-scenes producers
      if (hasSpeaker && hasBehindScenes) {
        score += 45;
      }

      // Strongly penalize repeating previous teammate pairs ("anti-panelinha")
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          const repeats = pairHistory.get(pairKey(group[i].id, group[j].id)) ?? 0;
          if (repeats > 0) {
            score -= repeats * repeats * 90 + repeats * 55;
          }
        }
      }

      // Small penalty for redundant identical skill-only clustering when another team lacks it
      if (!hasSpeaker && group.length >= 2) {
        score -= 22;
      }
    }

    return score;
  }

  // Create balanced initial partition after random shuffle
  function createInitialGroups(): StudentRosterItem[][] {
    const shuffled = shuffle(students);
    const groups: StudentRosterItem[][] = Array.from({ length: safeTeamCount }, () => []);
    shuffled.forEach((student, idx) => {
      groups[idx % safeTeamCount].push(student);
    });
    return groups;
  }

  let bestGroups = createInitialGroups();
  let bestScore = scorePartition(bestGroups);

  // Multi-start stochastic swap optimization (fast & escapes local optima)
  const restarts = 6;
  const iterationsPerRestart = Math.min(450, Math.max(120, totalStudents * 25));

  for (let r = 0; r < restarts; r++) {
    const current = createInitialGroups();
    let currentScore = scorePartition(current);

    for (let iter = 0; iter < iterationsPerRestart; iter++) {
      if (safeTeamCount < 2) break;
      const g1 = Math.floor(Math.random() * safeTeamCount);
      let g2 = Math.floor(Math.random() * safeTeamCount);
      if (g1 === g2) g2 = (g1 + 1) % safeTeamCount;

      if (current[g1].length === 0 || current[g2].length === 0) continue;

      const i1 = Math.floor(Math.random() * current[g1].length);
      const i2 = Math.floor(Math.random() * current[g2].length);

      // Swap
      const temp = current[g1][i1];
      current[g1][i1] = current[g2][i2];
      current[g2][i2] = temp;

      const candidateScore = scorePartition(current);
      if (candidateScore >= currentScore) {
        currentScore = candidateScore;
        if (candidateScore > bestScore) {
          bestScore = candidateScore;
          bestGroups = current.map((g) => [...g]);
        }
      } else {
        // Revert swap
        current[g2][i2] = current[g1][i1];
        current[g1][i1] = temp;
      }
    }
  }

  // Compute transparent metrics
  let totalPairs = 0;
  let brandNewPairs = 0;
  let totalCoveredSkillsCount = 0;

  const drawnTeams: DrawnTeam[] = bestGroups.map((members, idx) => {
    const skillSet = new Set<SkillId>();
    members.forEach((m) => m.skills.forEach((s) => skillSet.add(s)));
    const coveredSkills = SKILLS.map((s) => s.id).filter((id) => skillSet.has(id));
    totalCoveredSkillsCount += coveredSkills.length;

    let teamNewPairs = 0;
    let teamTotalPairs = 0;
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        totalPairs++;
        teamTotalPairs++;
        if (!pairHistory.has(pairKey(members[i].id, members[j].id))) {
          brandNewPairs++;
          teamNewPairs++;
        }
      }
    }

    const speakers = members.filter(
      (m) => m.preference === 'apresentacao' || m.skills.includes('oratoria')
    );
    const writersOrDesigners = members.filter(
      (m) =>
        m.preference === 'bastidores' ||
        m.skills.includes('roteiro') ||
        m.skills.includes('design')
    );

    let note = `${coveredSkills.length} de ${SKILLS.length} habilidades complementares reunidas`;
    if (speakers.length > 0 && writersOrDesigners.length > 0) {
      note = `Equilíbrio entre oratória (${speakers[0].name.split(' ')[0]}) e produção/escrita (${writersOrDesigners[0].name.split(' ')[0]})`;
    }
    if (teamTotalPairs > 0 && teamNewPairs === teamTotalPairs && pastDraws.length > 0) {
      note += ' · 100% duplas inéditas';
    }

    return {
      teamNumber: idx + 1,
      teamName: `Equipe ${idx + 1}`,
      members,
      coveredSkills,
      complementaryPairsNote: note,
    };
  });

  const newPairingsPercent =
    totalPairs === 0 ? 100 : Math.round((brandNewPairs / totalPairs) * 100);
  const avgSkillCoverage =
    drawnTeams.length === 0
      ? 0
      : Number((totalCoveredSkillsCount / drawnTeams.length).toFixed(1));

  return {
    id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    turma,
    subject,
    createdById,
    createdByName,
    createdAt: new Date().toISOString(),
    teams: drawnTeams,
    metrics: {
      totalStudents,
      teamCount: drawnTeams.length,
      newPairingsPercent,
      avgSkillCoverage,
      totalSkillsPossible: SKILLS.length,
    },
  };
}
