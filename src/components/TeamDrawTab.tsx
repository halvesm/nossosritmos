import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  Dices,
  History,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { SKILL_MAP, SKILLS, SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { StudentRosterItem, TeamDraw, UserProfile } from '../types.ts';

interface TeamDrawTabProps {
  user: UserProfile;
}

export function TeamDrawTab({ user }: TeamDrawTabProps) {
  const isStudent = user.role === 'student';
  const defaultTurma =
    user.turma && TURMAS.includes(user.turma) ? user.turma : '2º A';

  const [subTab, setSubTab] = useState<'draw' | 'history'>('draw');
  const [turma, setTurma] = useState<string>(defaultTurma);
  const [subject, setSubject] = useState<string>('Português');
  const [customSubject, setCustomSubject] = useState<string>('');
  const [isSpinningSubject, setIsSpinningSubject] = useState(false);

  const [divisionMode, setDivisionMode] = useState<'teams' | 'perTeam'>('teams');
  const [teamCountInput, setTeamCountInput] = useState<number>(3);
  const [perTeamInput, setPerTeamInput] = useState<number>(4);

  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [showAttendance, setShowAttendance] = useState(false);

  const [currentDraw, setCurrentDraw] = useState<TeamDraw | null>(null);
  const [drawSaved, setDrawSaved] = useState(false);
  const [history, setHistory] = useState<TeamDraw[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savingDraw, setSavingDraw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTurma = isStudent ? defaultTurma : turma;

  const loadTurmaData = async (targetTurma: string) => {
    setLoadingRoster(true);
    setError(null);
    try {
      const [rosterRes, drawsRes] = await Promise.all([
        apiRequest<{ students: StudentRosterItem[] }>(
          `/api/students?turma=${encodeURIComponent(targetTurma)}`
        ),
        apiRequest<{ draws: TeamDraw[] }>(
          `/api/draws?turma=${encodeURIComponent(targetTurma)}`
        ),
      ]);
      setStudents(rosterRes.students);
      setSelectedStudentIds(new Set(rosterRes.students.map((s) => s.id)));
      setHistory(drawsRes.draws);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar turma.');
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    loadTurmaData(effectiveTurma);
    setCurrentDraw(null);
    setDrawSaved(false);
  }, [effectiveTurma]);

  const activeStudentsCount = selectedStudentIds.size;

  const computedTeamCount = useMemo(() => {
    if (activeStudentsCount < 2) return 1;
    if (divisionMode === 'teams') {
      return Math.max(1, Math.min(teamCountInput, activeStudentsCount));
    }
    return Math.max(1, Math.round(activeStudentsCount / Math.max(2, perTeamInput)));
  }, [activeStudentsCount, divisionMode, teamCountInput, perTeamInput]);

  const distributionPreview = useMemo(() => {
    if (activeStudentsCount < 2) return 'Selecione ao menos 2 estudantes';
    const base = Math.floor(activeStudentsCount / computedTeamCount);
    const remainder = activeStudentsCount % computedTeamCount;
    if (remainder === 0) {
      return `${computedTeamCount} equipe${computedTeamCount > 1 ? 's' : ''} com ${base} integrantes cada`;
    }
    return `${computedTeamCount} equipes (${remainder} de ${base + 1} pessoas e ${
      computedTeamCount - remainder
    } de ${base})`;
  }, [activeStudentsCount, computedTeamCount]);

  const activeSubject = customSubject.trim() || subject;

  const handleSpinSubject = () => {
    if (isSpinningSubject) return;
    setCustomSubject('');
    setIsSpinningSubject(true);
    let steps = 0;
    const maxSteps = 10;
    const interval = setInterval(() => {
      const randomSub = SUBJECTS[Math.floor(Math.random() * SUBJECTS.length)];
      setSubject(randomSub);
      steps++;
      if (steps >= maxSteps) {
        clearInterval(interval);
        setIsSpinningSubject(false);
      }
    }, 65);
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDrawTeams = async () => {
    if (activeStudentsCount < 2) {
      setError('Marque pelo menos 2 estudantes presentes para formar equipes.');
      return;
    }
    setGenerating(true);
    setError(null);
    setDrawSaved(false);
    setCopied(false);
    try {
      const res = await apiRequest<{ draw: TeamDraw }>('/api/draws/generate', {
        method: 'POST',
        body: JSON.stringify({
          turma: effectiveTurma,
          subject: activeSubject,
          teamCount: computedTeamCount,
          studentIds: Array.from(selectedStudentIds),
        }),
      });
      setCurrentDraw(res.draw);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sortear equipes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraw = async () => {
    if (!currentDraw) return;
    setSavingDraw(true);
    setError(null);
    try {
      const res = await apiRequest<{ draw: TeamDraw }>('/api/draws', {
        method: 'POST',
        body: JSON.stringify({ draw: currentDraw }),
      });
      setCurrentDraw(res.draw);
      setDrawSaved(true);
      setHistory((prev) => [res.draw, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar sorteio.');
    } finally {
      setSavingDraw(false);
    }
  };

  const handleCopyTeams = async () => {
    if (!currentDraw) return;
    const lines = [
      `Nossos Ritmos — ${currentDraw.subject} (${currentDraw.turma})`,
      '',
      ...currentDraw.teams.map(
        (t) =>
          `${t.teamName}:\n${t.members
            .map(
              (m) =>
                `• ${m.name} (${m.skills
                  .map((s) => SKILL_MAP[s]?.shortLabel || s)
                  .join(', ')})`
            )
            .join('\n')}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#6B1D2F]">
            EEEP Adriano Nobre · {effectiveTurma} ({TURMA_COURSES[effectiveTurma] || ''})
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Sorteio de Grupos por Habilidades
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Junte quem prefere apresentar com quem produz roteiros, artes ou cálculos, evitando repetir as mesmas duplas.
          </p>
        </div>
      </div>

      {/* Sub-tabs: Sortear Equipes | Histórico */}
      <div
        role="tablist"
        aria-label="Menus do sorteio"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'draw'}
          onClick={() => setSubTab('draw')}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'draw'
              ? 'bg-[#6B1D2F] text-white'
              : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
          }`}
        >
          <Shuffle className="h-3.5 w-3.5" />
          <span>Sortear Equipes</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => setSubTab('history')}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-[#6B1D2F] text-white'
              : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Histórico ({history.length})</span>
        </button>
      </div>

      {subTab === 'draw' ? (
        <>
          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-bold text-[#2B141A]">
                    1. De qual matéria será o trabalho?
                  </label>
                  <button
                    type="button"
                    onClick={handleSpinSubject}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-1.5 text-xs font-semibold text-[#6B1D2F] transition-colors hover:bg-[#F5E4E7]"
                  >
                    <Dices className="h-3.5 w-3.5" />
                    <span>
                      {isSpinningSubject ? 'Sorteando matéria...' : 'Sortear matéria'}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SUBJECTS.map((sub) => {
                    const active = activeSubject === sub && !customSubject.trim();
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setSubject(sub);
                          setCustomSubject('');
                        }}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                            : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#C4838A]'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <input
                    type="text"
                    value={customSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    placeholder="Ou digite outra matéria / projeto interdisciplinar..."
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-xs text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-4 border-t border-[#F3E9E5] pt-5 lg:col-span-5 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
                <div>
                  <label
                    htmlFor="draw-turma"
                    className="mb-1.5 block text-sm font-bold text-[#2B141A]"
                  >
                    2. Turma e tamanho das equipes
                  </label>
                  {isStudent ? (
                    <div
                      id="draw-turma"
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#6B1D2F]"
                    >
                      {effectiveTurma} · {TURMA_COURSES[effectiveTurma] || 'Sua turma'}
                    </div>
                  ) : (
                    <select
                      id="draw-turma"
                      value={turma}
                      onChange={(e) => setTurma(e.target.value)}
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                    >
                      {TURMAS.map((t) => (
                        <option key={t} value={t}>
                          {t} · {TURMA_COURSES[t]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl bg-[#F3E9E5] p-1">
                    <button
                      type="button"
                      onClick={() => setDivisionMode('teams')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        divisionMode === 'teams'
                          ? 'bg-white text-[#2B141A] shadow-xs'
                          : 'text-[#6E5057]'
                      }`}
                    >
                      Nº de equipes
                    </button>
                    <button
                      type="button"
                      onClick={() => setDivisionMode('perTeam')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        divisionMode === 'perTeam'
                          ? 'bg-white text-[#2B141A] shadow-xs'
                          : 'text-[#6E5057]'
                      }`}
                    >
                      Pessoas por equipe
                    </button>
                  </div>

                  {divisionMode === 'teams' ? (
                    <div className="flex items-center justify-between rounded-xl border border-[#E8D8D3] px-3.5 py-2">
                      <span className="text-xs font-medium text-[#45272F]">
                        Quantas equipes:
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTeamCountInput((n) => Math.max(2, n - 1))}
                          className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                        >
                          -
                        </button>
                        <span className="tabular-nums w-6 text-center font-mono text-sm font-bold text-[#2B141A]">
                          {teamCountInput}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTeamCountInput((n) =>
                              Math.min(Math.max(2, activeStudentsCount), n + 1)
                            )
                          }
                          className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-[#E8D8D3] px-3.5 py-2">
                      <span className="text-xs font-medium text-[#45272F]">
                        Pessoas em cada equipe:
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPerTeamInput((n) => Math.max(2, n - 1))}
                          className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                        >
                          -
                        </button>
                        <span className="tabular-nums w-6 text-center font-mono text-sm font-bold text-[#2B141A]">
                          {perTeamInput}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPerTeamInput((n) => Math.min(10, n + 1))}
                          className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="mt-2 tabular-nums text-xs text-[#6E5057]">
                    <strong className="text-[#2B141A]">{activeStudentsCount}</strong> estudantes
                    selecionados · {distributionPreview}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-4 border-t border-[#F3E9E5] pt-5 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => setShowAttendance((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#6B1D2F] hover:underline"
              >
                <Users className="h-4 w-4" />
                <span>
                  {showAttendance
                    ? 'Ocultar lista de presença da turma'
                    : `Selecionar estudantes presentes (${activeStudentsCount}/${students.length})`}
                </span>
              </button>

              <button
                type="button"
                disabled={generating || loadingRoster || activeStudentsCount < 2}
                onClick={handleDrawTeams}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-55 whitespace-nowrap"
              >
                <Shuffle className="h-4 w-4" />
                <span>
                  {generating
                    ? 'Combinando habilidades...'
                    : `Sortear equipes para ${activeSubject}`}
                </span>
              </button>
            </div>

            {showAttendance && (
              <div className="mt-4 border-t border-[#F3E9E5] pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#5A343E]">
                    Desmarque quem faltou hoje para não entrar no sorteio:
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds(new Set(students.map((s) => s.id)))}
                    className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                  >
                    Marcar todos
                  </button>
                </div>
                {students.length === 0 ? (
                  <p className="text-xs text-[#6E5057]">
                    Nenhum estudante cadastrado nesta turma ainda.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {students.map((st) => {
                      const checked = selectedStudentIds.has(st.id);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => toggleStudent(st.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                            checked
                              ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                              : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#6E5057]'
                          }`}
                        >
                          <span className="truncate font-medium">{st.name}</span>
                          {checked && <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3.5 py-2.5 text-xs font-medium text-[#8B1E2B]">
                {error}
              </div>
            )}
          </section>

          {currentDraw && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#C4838A] bg-[#FBF3F4] p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-semibold text-[#6B1D2F]">
                    Disciplina · {currentDraw.turma} ({TURMA_COURSES[currentDraw.turma] || 'EEEP Adriano Nobre'})
                  </p>
                  <h2 className="font-display mt-0.5 text-2xl font-bold text-[#2B141A]">
                    {currentDraw.subject}
                  </h2>
                  <p className="mt-1 tabular-nums text-xs text-[#45272F]">
                    <strong className="text-[#521523]">
                      {currentDraw.metrics.newPairingsPercent}% de duplas inéditas
                    </strong>{' '}
                    em relação ao histórico · Cobertura média de{' '}
                    <strong className="text-[#521523]">
                      {currentDraw.metrics.avgSkillCoverage}/{currentDraw.metrics.totalSkillsPossible}
                    </strong>{' '}
                    habilidades por equipe
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyTeams}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2B141A] hover:border-[#6B1D2F]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#6B1D2F]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copiado!' : 'Copiar lista'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDrawTeams}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2B141A] hover:border-[#6B1D2F]"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Novo sorteio</span>
                  </button>

                  {!isStudent && (
                    <button
                      type="button"
                      disabled={savingDraw || drawSaved}
                      onClick={handleSaveDraw}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-65"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      <span>
                        {drawSaved
                          ? 'Salvo no histórico'
                          : savingDraw
                            ? 'Salvando...'
                            : 'Salvar sorteio oficial'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {isStudent && (
                <p className="text-xs text-[#6E5057]">
                  Apenas professores e gestão salvam o sorteio oficial no histórico da turma.
                </p>
              )}

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {currentDraw.teams.map((team) => (
                  <div
                    key={team.teamNumber}
                    className="flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white p-5"
                  >
                    <div>
                      <div className="flex items-baseline justify-between border-b border-[#F3E9E5] pb-3">
                        <h3 className="font-display text-lg font-bold text-[#2B141A]">
                          {team.teamName}
                        </h3>
                        <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                          {team.members.length} integrantes
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs font-medium text-[#5A343E]">
                        {team.complementaryPairsNote}
                      </p>

                      <ul className="mt-4 divide-y divide-[#F3E9E5]">
                        {team.members.map((member) => (
                          <li key={member.id} className="py-2.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-[#2B141A]">
                                {member.name}
                              </span>
                              <span className="text-[11px] font-medium text-[#6E5057] shrink-0">
                                {member.preference === 'apresentacao'
                                  ? 'Oratória'
                                  : member.preference === 'bastidores'
                                    ? 'Bastidores'
                                    : 'Flexível'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#6B1D2F]">
                              {member.skills.length > 0 || (member.customSkills && member.customSkills.length > 0)
                                ? [
                                    ...member.skills.map((s) => SKILL_MAP[s]?.shortLabel || s),
                                    ...(member.customSkills || []),
                                  ].join(' · ')
                                : 'Habilidades gerais'}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 border-t border-[#F3E9E5] pt-3">
                      <p className="text-[11px] font-semibold text-[#6E5057]">
                        Habilidades cobertas pela equipe ({team.coveredSkills.length}/{SKILLS.length}):
                      </p>
                      <p className="mt-1 text-xs text-[#2B141A]">
                        {team.coveredSkills
                          .map((s) => SKILL_MAP[s]?.shortLabel || s)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3E9E5] pb-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#6B1D2F]" />
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Histórico de Sorteios — {effectiveTurma}
              </h2>
            </div>

            {!isStudent && (
              <select
                aria-label="Filtrar histórico por turma"
                value={turma}
                onChange={(e) => setTurma(e.target.value)}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
              >
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    {t} · {TURMA_COURSES[t]}
                  </option>
                ))}
              </select>
            )}
          </div>

          {history.length === 0 ? (
            <div className="py-10 text-center">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-[#C4838A]" />
              <p className="text-sm text-[#6E5057]">
                Ainda não há sorteios salvos nesta turma. Os sorteios salvos evitam repetir as mesmas duplas no futuro.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#F3E9E5]">
              {history.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <span className="font-display text-base font-bold text-[#2B141A]">
                        {item.subject}
                      </span>
                      <span className="ml-2 text-xs text-[#6E5057]">
                        por {item.createdByName} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <div className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                      {item.metrics.teamCount} equipes · {item.metrics.newPairingsPercent}% duplas inéditas
                    </div>
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {item.teams.map((t) => (
                      <div
                        key={t.teamNumber}
                        className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#2B141A]">{t.teamName}: </span>
                        <span className="text-[#5A343E]">
                          {t.members.map((m) => m.name.split(' ')[0]).join(', ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
