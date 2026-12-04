import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  History,
  Shuffle,
  Users,
} from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { SKILL_MAP, SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { StudentRosterItem, TeamDraw, UserProfile } from '../types.ts';

interface TeamDrawTabProps {
  user: UserProfile;
}

export function TeamDrawTab({ user }: TeamDrawTabProps) {
  const allowedTurmas = useMemo(() => {
    const set = new Set<string>(user.teachingTurmas || []);
    if (user.dtTurma) set.add(user.dtTurma);
    const list = Array.from(set).filter((t) => TURMAS.includes(t));
    return list.length > 0 ? list : TURMAS.includes(user.turma) ? [user.turma] : ['2º A'];
  }, [user]);

  const [subTab, setSubTab] = useState<'draw' | 'history'>('draw');
  const [turma, setTurma] = useState<string>(allowedTurmas[0]);
  const [subject, setSubject] = useState<string>(user.subjectSpecialty || 'Português');
  const [customSubject, setCustomSubject] = useState<string>('');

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
    loadTurmaData(turma);
    setCurrentDraw(null);
    setDrawSaved(false);
  }, [turma]);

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
      return `${computedTeamCount} grupo${computedTeamCount > 1 ? 's' : ''} de ${base}`;
    }
    return `${computedTeamCount} grupos (${remainder} de ${base + 1} e ${
      computedTeamCount - remainder
    } de ${base})`;
  }, [activeStudentsCount, computedTeamCount]);

  const activeSubject = customSubject.trim() || subject;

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
      setError('Marque pelo menos 2 estudantes.');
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
          turma,
          subject: activeSubject,
          teamCount: computedTeamCount,
          studentIds: Array.from(selectedStudentIds),
        }),
      });
      setCurrentDraw(res.draw);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sortear grupos.');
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
      `${currentDraw.subject} (${currentDraw.turma})`,
      '',
      ...currentDraw.teams.map(
        (t) => `${t.teamName}:\n${t.members.map((m) => `• ${m.name}`).join('\n')}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E8D8D3] pb-4">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Sorteio de Grupos
        </h1>
      </div>

      <div
        role="tablist"
        aria-label="Sorteio"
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
              : 'text-[#5A343E] hover:bg-[#FBF3F4]'
          }`}
        >
          <Shuffle className="h-3.5 w-3.5" />
          <span>Sortear</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => setSubTab('history')}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-[#6B1D2F] text-white'
              : 'text-[#5A343E] hover:bg-[#FBF3F4]'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Histórico ({history.length})</span>
        </button>
      </div>

      {subTab === 'draw' ? (
        <>
          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div>
                  <label htmlFor="draw-turma" className="mb-1 block text-xs font-semibold text-[#5A343E]">
                    Turma
                  </label>
                  <select
                    id="draw-turma"
                    value={turma}
                    onChange={(e) => setTurma(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                  >
                    {allowedTurmas.map((t) => (
                      <option key={t} value={t}>
                        {t} · {TURMA_COURSES[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="draw-subject" className="mb-1 block text-xs font-semibold text-[#5A343E]">
                    Disciplina
                  </label>
                  <input
                    id="draw-subject"
                    type="text"
                    list="draw-subjects-list"
                    value={customSubject || subject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                  <datalist id="draw-subjects-list">
                    {SUBJECTS.map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#F3E9E5] pt-4 lg:col-span-7 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3E9E5] p-1">
                  <button
                    type="button"
                    onClick={() => setDivisionMode('teams')}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      divisionMode === 'teams'
                        ? 'bg-white text-[#2B141A] shadow-xs'
                        : 'text-[#6E5057]'
                    }`}
                  >
                    Nº de grupos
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
                    Componentes por grupo
                  </button>
                </div>

                {divisionMode === 'teams' ? (
                  <div className="flex items-center justify-between rounded-xl border border-[#E8D8D3] px-3.5 py-2.5">
                    <span className="text-xs font-medium text-[#45272F]">Quantidade de grupos</span>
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
                          setTeamCountInput((n) => Math.min(Math.max(2, activeStudentsCount), n + 1))
                        }
                        className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-[#E8D8D3] px-3.5 py-2.5">
                    <span className="text-xs font-medium text-[#45272F]">Componentes por grupo</span>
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
                        onClick={() => setPerTeamInput((n) => Math.min(12, n + 1))}
                        className="h-7 w-7 rounded-lg border border-[#E8D8D3] text-sm font-bold text-[#2B141A] hover:bg-[#FBF3F4]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                <p className="tabular-nums text-xs text-[#6E5057]">
                  <strong className="text-[#2B141A]">{activeStudentsCount}</strong> alunos ·{' '}
                  {distributionPreview}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-3 border-t border-[#F3E9E5] pt-4 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => setShowAttendance((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#6B1D2F] hover:underline"
              >
                <Users className="h-4 w-4" />
                <span>
                  {showAttendance
                    ? 'Ocultar lista'
                    : `Presentes (${activeStudentsCount}/${students.length})`}
                </span>
              </button>

              <button
                type="button"
                disabled={generating || loadingRoster || activeStudentsCount < 2}
                onClick={handleDrawTeams}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#521523] disabled:opacity-55 whitespace-nowrap"
              >
                <Shuffle className="h-4 w-4" />
                <span>{generating ? 'Sorteando...' : 'Sortear grupos'}</span>
              </button>
            </div>

            {showAttendance && (
              <div className="mt-4 border-t border-[#F3E9E5] pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5A343E]">Presença</span>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds(new Set(students.map((s) => s.id)))}
                    className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                  >
                    Marcar todos
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {students.map((st) => {
                    const checked = selectedStudentIds.has(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleStudent(st.id)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-left text-xs ${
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
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3.5 py-2.5 text-xs text-[#8B1E2B]">
                {error}
              </div>
            )}
          </section>

          {currentDraw && (
            <section className="space-y-4">
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C4838A] bg-[#FBF3F4] p-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#2B141A]">
                    {currentDraw.subject} · {currentDraw.turma}
                  </h2>
                  <p className="tabular-nums text-xs text-[#5A343E]">
                    {currentDraw.metrics.newPairingsPercent}% duplas inéditas
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyTeams}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#2B141A]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#6B1D2F]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDrawTeams}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#2B141A]"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Refazer</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingDraw || drawSaved}
                    onClick={handleSaveDraw}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-65"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>{drawSaved ? 'Salvo' : savingDraw ? 'Salvando...' : 'Salvar'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {currentDraw.teams.map((team) => (
                  <div
                    key={team.teamNumber}
                    className="rounded-2xl border border-[#E8D8D3] bg-white p-4"
                  >
                    <div className="flex items-baseline justify-between border-b border-[#F3E9E5] pb-2">
                      <h3 className="font-display text-base font-bold text-[#2B141A]">
                        {team.teamName}
                      </h3>
                      <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                        {team.members.length}
                      </span>
                    </div>
                    <ul className="mt-2 divide-y divide-[#F3E9E5]">
                      {team.members.map((member) => (
                        <li key={member.id} className="py-2">
                          <div className="text-sm font-semibold text-[#2B141A]">{member.name}</div>
                          <p className="text-xs text-[#6B1D2F]">
                            {[
                              ...member.skills.map((s) => SKILL_MAP[s]?.shortLabel || s),
                              ...(member.customSkills || []),
                            ].join(' · ') || '—'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#F3E9E5] pb-4">
            <h2 className="font-display text-lg font-bold text-[#2B141A]">
              Histórico · {turma}
            </h2>
            <select
              aria-label="Filtrar turma"
              value={turma}
              onChange={(e) => setTurma(e.target.value)}
              className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A]"
            >
              {allowedTurmas.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {history.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#6E5057]">Nenhum sorteio salvo.</p>
          ) : (
            <div className="mt-3 divide-y divide-[#F3E9E5]">
              {history.map((item) => (
                <div key={item.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#2B141A]">
                      {item.subject}{' '}
                      <span className="font-sans text-xs font-normal text-[#6E5057]">
                        · {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                      </span>
                    </span>
                    <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                      {item.metrics.teamCount} grupos
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {item.teams.map((t) => (
                      <div
                        key={t.teamNumber}
                        className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs"
                      >
                        <strong className="text-[#2B141A]">{t.teamName}: </strong>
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
