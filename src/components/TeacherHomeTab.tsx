import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Shuffle, UserCheck } from 'lucide-react';
import { MOODS, MOOD_MAP } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  MoodEntry,
  SchoolMoodAggregate,
  TurmaOverviewItem,
  UserProfile,
} from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';
import {
  MoodWheel,
  MoodWheelLegend,
  getDominantMoodSummary,
} from './MoodWheel.tsx';

interface TeacherHomeTabProps {
  user: UserProfile;
  onOpenTeamDraw?: (turma: string) => void;
}

function formatShortCourse(course: string): string {
  return course.replace(/^Técnico em\s+/i, '').trim();
}

function formatTurmaYearAndCourse(turma: string, course: string): string {
  const yearMatch = turma.trim().match(/^(\d+º)/);
  const yearLabel = yearMatch ? `${yearMatch[1]} ano` : turma;
  const shortCourse = formatShortCourse(course);
  return shortCourse ? `${yearLabel} ${shortCourse}` : turma;
}

export function TeacherHomeTab({ user, onOpenTeamDraw }: TeacherHomeTabProps) {
  const [overview, setOverview] = useState<TurmaOverviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTurma, setSelectedTurma] = useState<string | null>(null);
  const [turmaAggregate, setTurmaAggregate] = useState<SchoolMoodAggregate | null>(null);
  const [loadingMood, setLoadingMood] = useState(false);
  const [showMoodDetails, setShowMoodDetails] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ overview: TurmaOverviewItem[] }>('/api/turmas/overview')
      .then((res) => {
        const list = res.overview || [];
        setOverview(list);
        setSelectedTurma((prev) =>
          prev && list.some((item) => item.turma === prev) ? prev : null
        );
      })
      .finally(() => setLoading(false));
  }, [user.id, user.dtTurma, user.teachingTurmas]);

  useEffect(() => {
    if (!selectedTurma) {
      setTurmaAggregate(null);
      return;
    }
    setShowMoodDetails(false);
    setLoadingMood(true);
    apiRequest<{ moods: MoodEntry[]; aggregate: SchoolMoodAggregate | null }>(
      `/api/moods?turma=${encodeURIComponent(selectedTurma)}`
    )
      .then((res) => setTurmaAggregate(res.aggregate))
      .catch(() => setTurmaAggregate(null))
      .finally(() => setLoadingMood(false));
  }, [selectedTurma]);

  const totalEnrolled = overview.reduce((acc, item) => acc + item.enrolledCount, 0);
  const classesWithLeader = overview.filter((item) => item.leaderName).length;
  const selectedItem = selectedTurma
    ? overview.find((item) => item.turma === selectedTurma) || null
    : null;

  const dominantMoodSummary = useMemo(
    () =>
      turmaAggregate
        ? getDominantMoodSummary(turmaAggregate.byMood, turmaAggregate.totalEntries)
        : null,
    [turmaAggregate]
  );

  // Tela dedicada da turma selecionada (abre somente ao clicar em uma turma)
  if (selectedItem) {
    const turmaTitle = formatTurmaYearAndCourse(selectedItem.turma, selectedItem.course);

    return (
      <div key={selectedItem.turma} className="nr-view-enter space-y-5">
        <div>
          <button
            type="button"
            onClick={() => setSelectedTurma(null)}
            className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#5A343E] transition-colors hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar às turmas</span>
          </button>

          {/* Cabeçalho compacto da turma: DT em cima, Ano+Curso + Números à direita, Líder abaixo */}
          <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-4 sm:p-5">
            <p className="text-[11px] font-medium text-[#6E5057]">
              DT: {selectedItem.directorName || 'Não definido'}
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
                {turmaTitle}
              </h1>
              <span
                title={`${selectedItem.enrolledCount} estudantes na turma`}
                className="tabular-nums shrink-0 font-mono text-sm font-bold text-[#6B1D2F] sm:text-base"
              >
                {selectedItem.enrolledCount} alunos
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#5A343E]">
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />
              <span>
                Líder:{' '}
                <strong className="font-semibold text-[#2B141A]">
                  {selectedItem.leaderName || 'Ainda não definido'}
                </strong>
              </span>
            </p>
          </div>
        </div>

        {/* Botão para criar sorteios de grupos na turma */}
        {user.role === 'teacher' && onOpenTeamDraw && (
          <button
            type="button"
            onClick={() => onOpenTeamDraw(selectedItem.turma)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6B1D2F] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#521523]"
          >
            <Shuffle className="h-4 w-4" />
            <span>Sortear grupos nesta turma</span>
          </button>
        )}

        {/* Roda de emoções + média do maior sentimento + botão expansível de detalhamento */}
        <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6">
          {loadingMood ? (
            <div className="h-52 animate-pulse rounded-xl bg-[#F3E9E5]" />
          ) : !turmaAggregate ? (
            <p className="text-center text-xs text-[#6E5057]">
              Não foi possível carregar os registros socioemocionais da turma.
            </p>
          ) : (
            <div className="flex flex-col items-center text-center">
              <MoodWheel
                byMood={turmaAggregate.byMood}
                totalEntries={turmaAggregate.totalEntries}
                sizeClass="h-44 w-44"
              />

              {/* Média do maior sentimento da turma no momento */}
              <div className="mt-4 w-full max-w-md">
                {dominantMoodSummary ? (
                  <div
                    className={`rounded-2xl border px-4 py-3 ${dominantMoodSummary.primary.bgTintClass} ${dominantMoodSummary.primary.borderClass}`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                      Ritmo emocional da turma
                    </p>
                    <div className="mt-1.5 flex items-center justify-center gap-2">
                      <MoodSticker moodId={dominantMoodSummary.primary.id} size="sm" />
                      <span
                        className={`font-display text-base font-bold sm:text-lg ${dominantMoodSummary.primary.textClass}`}
                      >
                        {dominantMoodSummary.moods.map((m) => m.shortLabel).join(' · ')}
                      </span>
                    </div>
                    <p
                      className={`tabular-nums mt-0.5 text-xs font-semibold ${dominantMoodSummary.primary.textClass}`}
                    >
                      Média de {dominantMoodSummary.pct}% ({dominantMoodSummary.count} de{' '}
                      {turmaAggregate.totalEntries}{' '}
                      {turmaAggregate.totalEntries === 1 ? 'registro' : 'registros'})
                    </p>
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] px-4 py-3 text-xs text-[#6E5057]">
                    Ainda não há registros emocionais na turma.
                  </p>
                )}
              </div>

              {/* Botão abaixo da roda para expandir/ocultar o detalhamento */}
              <button
                type="button"
                aria-expanded={showMoodDetails}
                onClick={() => setShowMoodDetails((prev) => !prev)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-4 py-2 text-xs font-semibold text-[#6B1D2F] transition-colors hover:bg-[#F5E4E7]"
              >
                <span>
                  {showMoodDetails
                    ? 'Ocultar detalhamento por sensação'
                    : 'Ver detalhamento por sensação'}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    showMoodDetails ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showMoodDetails && (
                <div className="nr-view-enter mt-5 w-full space-y-4 border-t border-[#F3E9E5] pt-5 text-left">
                  <div>
                    <p className="mb-2.5 text-xs font-semibold text-[#6E5057]">
                      Quantitativo de respostas em cada sensação
                    </p>
                    <MoodWheelLegend
                      byMood={turmaAggregate.byMood}
                      totalEntries={turmaAggregate.totalEntries}
                    />
                  </div>

                  {turmaAggregate.topFactors.length > 0 && (
                    <div className="border-t border-[#F3E9E5] pt-4">
                      <p className="mb-2 text-xs font-semibold text-[#6E5057]">
                        Principais fatores apontados pela turma
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {turmaAggregate.topFactors.map((item) => (
                          <span
                            key={item.factor}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs text-[#2B141A]"
                          >
                            <span>{item.factor}</span>
                            <strong className="tabular-nums font-mono text-[#6B1D2F]">
                              {item.count}x
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Visão Geral: cards compactos das turmas
  return (
    <div key="turmas-grid" className="nr-view-enter space-y-6">
      <div className="flex flex-col justify-between gap-2 border-b border-[#E8D8D3] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
            {user.role === 'teacher' ? 'Minhas Turmas' : 'Visão Geral'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6E5057]">
            Clique em uma turma para abrir a roda socioemocional e sortear grupos.
          </p>
        </div>
        {!loading && (
          <p className="tabular-nums text-xs font-semibold text-[#5A343E]">
            {overview.length} {overview.length === 1 ? 'turma' : 'turmas'} · {totalEnrolled}{' '}
            estudantes · {classesWithLeader}/{overview.length} líderes
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#E8D8D3]/60" />
          ))}
        </div>
      ) : overview.length === 0 ? (
        <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center text-sm text-[#6E5057]">
          Nenhuma turma vinculada. Configure suas turmas em Perfil.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {overview.map((item) => {
            const rhythm = item.rhythmSummary;
            const moodMeta =
              rhythm?.dominantMoodId ? MOOD_MAP[rhythm.dominantMoodId] : null;

            return (
              <button
                key={item.turma}
                type="button"
                onClick={() => setSelectedTurma(item.turma)}
                className="flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white/95 p-3.5 text-left transition-colors hover:border-[#6B1D2F] hover:bg-[#FBF3F4]/60"
              >
                <div>
                  <p className="truncate text-[11px] font-medium text-[#6E5057]">
                    DT: {item.directorName || 'Não definido'}
                  </p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-display truncate text-base font-bold text-[#2B141A]">
                      {formatTurmaYearAndCourse(item.turma, item.course)}
                    </span>
                    <span
                      title={`${item.enrolledCount} estudantes matriculados`}
                      className="tabular-nums shrink-0 font-mono text-xs font-bold text-[#6B1D2F]"
                    >
                      {item.enrolledCount}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-[#5A343E]">
                    Líder:{' '}
                    <span className="font-semibold text-[#2B141A]">
                      {item.leaderName
                        ? item.leaderName.split(' ').slice(0, 2).join(' ')
                        : 'Sem líder'}
                    </span>
                  </p>
                </div>

                {user.role === 'management' && rhythm && (
                  <div
                    className={`mt-2.5 flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                      moodMeta
                        ? `${moodMeta.bgTintClass} ${moodMeta.borderClass} ${moodMeta.textClass}`
                        : 'border-[#F3E9E5] bg-[#FBF8F6] text-[#6E5057]'
                    }`}
                  >
                    {moodMeta && <MoodSticker moodId={moodMeta.id} size="xs" />}
                    <span className="truncate font-semibold">
                      Ritmo: {rhythm.summaryText}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
