import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  History,
  MinusCircle,
  Send,
  Shuffle,
  ThumbsDown,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { SKILL_MAP, SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { findOfficialStaffByName } from '../constants/staff2026.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  StudentRosterItem,
  TeamDraw,
  TeamFeedbackRating,
  UserProfile,
} from '../types.ts';

interface TeamDrawTabProps {
  user: UserProfile;
  initialTurma?: string;
  onDrawShared?: () => void;
}

export function TeamDrawTab({ user, initialTurma, onDrawShared }: TeamDrawTabProps) {
  const allowedTurmas = useMemo(() => {
    const set = new Set<string>(user.teachingTurmas || []);
    if (user.dtTurma) set.add(user.dtTurma);
    const list = Array.from(set).filter((t) => TURMAS.includes(t));
    return list.length > 0 ? list : TURMAS.includes(user.turma) ? [user.turma] : ['2º A'];
  }, [user]);

  const teacherSubjects = useMemo(() => {
    const official = findOfficialStaffByName(user.name);
    const rawSources = [
      user.subjectSpecialty || '',
      official?.defaultSubject || '',
    ];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const src of rawSources) {
      for (const part of src.split(/[,;]+/)) {
        const clean = part.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(clean);
        }
      }
    }
    return list;
  }, [user.name, user.subjectSpecialty]);

  const [subTab, setSubTab] = useState<'draw' | 'history'>('draw');
  const [turma, setTurma] = useState<string>(() =>
    initialTurma && allowedTurmas.includes(initialTurma) ? initialTurma : allowedTurmas[0]
  );

  useEffect(() => {
    if (initialTurma && allowedTurmas.includes(initialTurma)) {
      setTurma(initialTurma);
    }
  }, [initialTurma, allowedTurmas]);

  const [subject, setSubject] = useState<string>(
    () => teacherSubjects[0] || SUBJECTS[0]
  );
  const [useCustomSubject, setUseCustomSubject] = useState(false);
  const [customSubject, setCustomSubject] = useState<string>('');

  useEffect(() => {
    if (!useCustomSubject && teacherSubjects.length > 0 && !teacherSubjects.includes(subject)) {
      setSubject(teacherSubjects[0]);
    }
  }, [teacherSubjects, useCustomSubject, subject]);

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
  const [ratingKey, setRatingKey] = useState<string | null>(null);
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTurmaData = async (targetTurma: string) => {
    setLoadingRoster(true);
    setError(null);
    try {
      const [rosterRes, drawsRes] = await Promise.all([
        apiRequest<{ students: StudentRosterItem[] }>(
          `/api/students?turma=${encodeURIComponent(targetTurma)}&includeEnrolled=true`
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

  const activeSubject =
    useCustomSubject && customSubject.trim() ? customSubject.trim() : subject;

  const ratedGroupsCountInHistory = useMemo(
    () =>
      history.reduce(
        (acc, draw) => acc + draw.teams.filter((t) => Boolean(t.feedback)).length,
        0
      ),
    [history]
  );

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

  const handleRateTeam = async (
    drawId: string,
    teamNumber: number,
    nextRating: TeamFeedbackRating,
    currentRating?: TeamFeedbackRating
  ) => {
    const key = `${drawId}_${teamNumber}`;
    setRatingKey(key);
    try {
      const payloadRating = currentRating === nextRating ? null : nextRating;
      const res = await apiRequest<{ draw: TeamDraw }>(
        `/api/draws/${encodeURIComponent(drawId)}/teams/${teamNumber}/feedback`,
        {
          method: 'PATCH',
          body: JSON.stringify({ rating: payloadRating }),
        }
      );
      setHistory((prev) => prev.map((d) => (d.id === drawId ? res.draw : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar avaliação.');
    } finally {
      setRatingKey(null);
    }
  };

  const handleShareGroups = async (targetDraw: TeamDraw, teamNumber?: number) => {
    const targetId = targetDraw.id || 'unsaved';
    const key = teamNumber ? `${targetId}_${teamNumber}` : `${targetId}_all`;
    setSharingKey(key);
    setError(null);
    setShareFeedback(null);
    try {
      const res = await apiRequest<{ draw: TeamDraw; sentCount: number }>(
        `/api/draws/${encodeURIComponent(targetId)}/share`,
        {
          method: 'POST',
          body: JSON.stringify({
            teamNumber,
            draw: targetDraw,
          }),
        }
      );
      if (currentDraw && (currentDraw.id === targetDraw.id || !drawSaved)) {
        setCurrentDraw(res.draw);
        setDrawSaved(true);
      }
      setHistory((prev) => {
        const exists = prev.some((d) => d.id === res.draw.id);
        return exists
          ? prev.map((d) => (d.id === res.draw.id ? res.draw : d))
          : [res.draw, ...prev];
      });
      setShareFeedback(
        teamNumber
          ? `Grupo ${teamNumber} enviado em Mensagens apenas para os integrantes dessa equipe.`
          : `Compartilhamento concluído (${res.sentCount} grupos): cada estudante recebeu em Mensagens apenas os integrantes do seu grupo em ${res.draw.subject}.`
      );
      onDrawShared?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao compartilhar grupo.');
    } finally {
      setSharingKey(null);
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
        <p className="mt-0.5 text-xs text-[#6E5057]">
          Selecione sua disciplina, forme grupos inclusivos e avalie os resultados no histórico.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Sorteio"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white/95 p-1.5"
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
          <span>Meus Grupos ({history.length})</span>
        </button>
      </div>

      {subTab === 'draw' ? (
        <>
          <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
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

                {/* Disciplinas do professor em lista compacta pré-carregada do horário */}
                <div>
                  <label
                    htmlFor="draw-subject-select"
                    className="mb-1 block text-xs font-semibold text-[#5A343E]"
                  >
                    Disciplina
                  </label>

                  {teacherSubjects.length > 0 ? (
                    <div className="space-y-2">
                      <select
                        id="draw-subject-select"
                        value={useCustomSubject ? '__custom__' : subject}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            setUseCustomSubject(true);
                          } else {
                            setUseCustomSubject(false);
                            setSubject(val);
                          }
                        }}
                        className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                      >
                        {teacherSubjects.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                        <option value="__custom__">Outra disciplina...</option>
                      </select>

                      {useCustomSubject && (
                        <div>
                          <input
                            id="draw-subject"
                            type="text"
                            list="draw-subjects-list"
                            value={customSubject}
                            onChange={(e) => setCustomSubject(e.target.value)}
                            placeholder="Escolha ou digite a disciplina..."
                            className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                          />
                          <datalist id="draw-subjects-list">
                            {SUBJECTS.map((sub) => (
                              <option key={sub} value={sub} />
                            ))}
                          </datalist>
                        </div>
                      )}
                    </div>
                  ) : (
                    <select
                      id="draw-subject-select"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                    >
                      {SUBJECTS.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#F3E9E5] pt-4 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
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

                {ratedGroupsCountInHistory > 0 && (
                  <p className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-1.5 text-[11px] font-medium text-[#1F4A3A]">
                    {ratedGroupsCountInHistory} avaliação
                    {ratedGroupsCountInHistory === 1 ? '' : 'ões'} de grupos no seu histórico
                    serão consideradas neste sorteio.
                  </p>
                )}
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
                    {ratedGroupsCountInHistory > 0 && ' · feedback aplicado'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyTeams}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#2B141A]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#6B1D2F]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#6B1D2F] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#6B1D2F] disabled:opacity-65"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>
                      {drawSaved
                        ? 'Salvo'
                        : savingDraw
                          ? 'Salvando...'
                          : 'Salvar'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={sharingKey === `${currentDraw.id || 'unsaved'}_all`}
                    onClick={() => handleShareGroups(currentDraw)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#521523] disabled:opacity-65"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {sharingKey === `${currentDraw.id || 'unsaved'}_all`
                        ? 'Enviando...'
                        : 'Compartilhar com os grupos'}
                    </span>
                  </button>
                </div>
              </div>

              {shareFeedback && (
                <div className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3.5 py-2.5 text-xs font-medium text-[#1F4A3A]">
                  {shareFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {currentDraw.teams.map((team) => {
                  const key = `${currentDraw.id || 'unsaved'}_${team.teamNumber}`;
                  return (
                    <div
                      key={team.teamNumber}
                      className="flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white/95 p-4"
                    >
                      <div>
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
                              <div className="text-sm font-semibold text-[#2B141A]">
                                {member.name}
                              </div>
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
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F3E9E5] pt-2.5">
                        {team.sharedAt ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#F2F8F5] px-2 py-0.5 text-[10px] font-semibold text-[#1F4A3A]">
                            <Check className="h-3 w-3" />
                            <span>Enviado</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#6E5057]">Envio individual</span>
                        )}
                        <button
                          type="button"
                          disabled={sharingKey === key}
                          onClick={() => handleShareGroups(currentDraw, team.teamNumber)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C4838A] bg-[#FBF3F4] px-2.5 py-1 text-[11px] font-semibold text-[#6B1D2F] hover:bg-[#6B1D2F] hover:text-white disabled:opacity-60"
                        >
                          <Send className="h-3 w-3" />
                          <span>{team.sharedAt ? 'Reenviar' : 'Enviar ao grupo'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3E9E5] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Meus sorteios · {turma}
              </h2>
              <p className="mt-0.5 text-xs text-[#6E5057]">
                Pontue se cada grupo deu certo ou não para orientar os próximos sorteios.
              </p>
            </div>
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
            <p className="py-8 text-center text-xs text-[#6E5057]">
              Nenhum sorteio salvo por você em {turma} ainda.
            </p>
          ) : (
            <>
              {shareFeedback && (
                <div className="mt-4 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3.5 py-2.5 text-xs font-medium text-[#1F4A3A]">
                  {shareFeedback}
                </div>
              )}
              <div className="mt-4 space-y-5">
              {history.map((item) => {
                const ratedCount = item.teams.filter((t) => Boolean(t.feedback)).length;
                const sharedCount = item.teams.filter((t) => Boolean(t.sharedAt)).length;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6]/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D8D3] pb-3">
                      <div>
                        <span className="font-display text-base font-bold text-[#2B141A]">
                          {item.subject}
                        </span>
                        <span className="ml-2 text-xs text-[#6E5057]">
                          {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                          {item.metrics.teamCount} grupos · {ratedCount}/{item.teams.length}{' '}
                          avaliados
                        </span>
                        <button
                          type="button"
                          disabled={sharingKey === `${item.id}_all`}
                          onClick={() => handleShareGroups(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>
                            {sharingKey === `${item.id}_all`
                              ? 'Enviando...'
                              : sharedCount === item.teams.length
                                ? 'Reenviar aos grupos'
                                : 'Compartilhar com os grupos'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {item.teams.map((t) => {
                        const rating = t.feedback?.rating;
                        const isBusy = ratingKey === `${item.id}_${t.teamNumber}`;
                        const isSharingThis = sharingKey === `${item.id}_${t.teamNumber}`;

                        return (
                          <div
                            key={t.teamNumber}
                            className="flex flex-col justify-between rounded-xl border border-[#E8D8D3] bg-white p-3.5 text-xs"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <strong className="font-display text-sm text-[#2B141A]">
                                  {t.teamName}
                                </strong>
                                <div className="flex items-center gap-1">
                                  {t.sharedAt && (
                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-[#F2F8F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#1F4A3A]">
                                      <Check className="h-2.5 w-2.5" />
                                      <span>Enviado</span>
                                    </span>
                                  )}
                                  {rating && (
                                    <span
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                        rating === 'worked'
                                          ? 'bg-[#F2F8F5] text-[#1F4A3A]'
                                          : rating === 'partial'
                                            ? 'bg-[#FDF8EE] text-[#7C4A15]'
                                            : 'bg-[#FDF2F4] text-[#8B1E2B]'
                                      }`}
                                    >
                                      {rating === 'worked'
                                        ? 'Deu certo'
                                        : rating === 'partial'
                                          ? 'Regular'
                                          : 'Não deu certo'}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <ul className="mt-2 space-y-1 text-[#45272F]">
                                {t.members.map((m) => (
                                  <li key={m.id} className="truncate font-medium">
                                    • {m.name}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="mt-3 space-y-2 border-t border-[#F3E9E5] pt-2.5">
                              <button
                                type="button"
                                disabled={isSharingThis}
                                onClick={() => handleShareGroups(item, t.teamNumber)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#C4838A] bg-[#FBF3F4] px-2 py-1.5 text-[11px] font-semibold text-[#6B1D2F] transition-colors hover:bg-[#6B1D2F] hover:text-white disabled:opacity-60"
                              >
                                <Send className="h-3 w-3" />
                                <span>
                                  {isSharingThis
                                    ? 'Enviando...'
                                    : t.sharedAt
                                      ? 'Reenviar ao grupo'
                                      : 'Enviar aos componentes'}
                                </span>
                              </button>
                              <div className="grid grid-cols-3 gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={rating === 'worked'}
                                onClick={() =>
                                  handleRateTeam(item.id, t.teamNumber, 'worked', rating)
                                }
                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                  rating === 'worked'
                                    ? 'border-[#2F6B55] bg-[#2F6B55] text-white'
                                    : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#1F4A3A] hover:border-[#2F6B55]'
                                }`}
                              >
                                <ThumbsUp className="h-3 w-3 shrink-0" />
                                <span className="truncate">Deu certo</span>
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={rating === 'partial'}
                                onClick={() =>
                                  handleRateTeam(item.id, t.teamNumber, 'partial', rating)
                                }
                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                  rating === 'partial'
                                    ? 'border-[#B7791F] bg-[#B7791F] text-white'
                                    : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#7C4A15] hover:border-[#B7791F]'
                                }`}
                              >
                                <MinusCircle className="h-3 w-3 shrink-0" />
                                <span className="truncate">Regular</span>
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={rating === 'did_not_work'}
                                onClick={() =>
                                  handleRateTeam(item.id, t.teamNumber, 'did_not_work', rating)
                                }
                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                  rating === 'did_not_work'
                                    ? 'border-[#9B1C1C] bg-[#9B1C1C] text-white'
                                    : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#8B1E2B] hover:border-[#9B1C1C]'
                                }`}
                              >
                                <ThumbsDown className="h-3 w-3 shrink-0" />
                                <span className="truncate">Não deu</span>
                              </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
