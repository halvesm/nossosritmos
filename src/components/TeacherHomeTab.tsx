import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarPlus,
  Compass,
  ShieldAlert,
  Shuffle,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type {
  TeacherDayNote,
  TeamDraw,
  TurmaOverviewItem,
  UserProfile,
} from '../types.ts';
import type { AppTab } from './TopBar.tsx';

interface TeacherHomeTabProps {
  user: UserProfile;
  onNavigate: (tab: AppTab) => void;
}

export function TeacherHomeTab({ user, onNavigate }: TeacherHomeTabProps) {
  const [overview, setOverview] = useState<TurmaOverviewItem[]>([]);
  const [recentNotes, setRecentNotes] = useState<TeacherDayNote[]>([]);
  const [recentDraws, setRecentDraws] = useState<TeamDraw[]>([]);
  const [myDtActiveCount, setMyDtActiveCount] = useState<number>(0);
  const [myDtTurma, setMyDtTurma] = useState<string | null>(user.dtTurma || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<{ overview: TurmaOverviewItem[] }>('/api/turmas/overview'),
      apiRequest<{ notes: TeacherDayNote[] }>('/api/teacher-notes?mine=true'),
      apiRequest<{ draws: TeamDraw[] }>('/api/draws'),
      apiRequest<{
        myDtTurma: string | null;
        myDtActiveCount: number;
      }>('/api/alerts/summary'),
    ])
      .then(([ovRes, notesRes, drawsRes, alertSummaryRes]) => {
        setOverview(ovRes.overview);
        setRecentNotes(notesRes.notes.slice(0, 4));
        setRecentDraws(drawsRes.draws.slice(0, 3));
        setMyDtTurma(alertSummaryRes.myDtTurma);
        setMyDtActiveCount(alertSummaryRes.myDtActiveCount || 0);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalStudents = overview.reduce((acc, item) => acc + item.studentCount, 0);
  const totalEnrolled = overview.reduce((acc, item) => acc + item.enrolledCount, 0);
  const classesWithLeader = overview.filter((item) => item.leaderName).length;

  return (
    <div className="space-y-8">
      {/* Institutional Welcome Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#6B1D2F]">
            EEEP Adriano Nobre · {user.subjectSpecialty || 'Docência'}
            {user.dtTurma ? ` · DT do ${user.dtTurma}` : ''}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Olá, {user.name}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Acompanhe as 12 turmas da escola, registre recados de aula e organize as equipes dos estudantes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('ritmo')}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#C4838A] bg-white px-3.5 py-2 text-xs font-semibold text-[#6B1D2F] transition-colors hover:bg-[#FBF3F4] whitespace-nowrap"
        >
          <BarChart3 className="h-4 w-4" />
          <span>Geral dos alunos</span>
        </button>
      </div>

      {/* Anonymous DT Alert Notification */}
      {myDtTurma && myDtActiveCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#9B1C1C]" />
            <div>
              <p className="text-sm font-bold text-[#8B1E2B]">
                A sua turma ({myDtTurma}) tem {myDtActiveCount} alerta
                {myDtActiveCount === 1 ? '' : 's'} vermelho
                {myDtActiveCount === 1 ? '' : 's'}.
              </p>
              <p className="mt-0.5 text-xs text-[#5A343E]">
                Para preservar o sigilo do estudante, procure a Rede de Apoio Escolar para alinhar quem precisa de ajuda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('diretor-turma')}
            className="shrink-0 rounded-xl bg-[#9B1C1C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] whitespace-nowrap"
          >
            Abrir Diretor de Turma
          </button>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('meu-dia')}
          className="group flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white p-5 text-left transition-colors hover:border-[#6B1D2F]"
        >
          <div>
            <div className="flex items-center justify-between">
              <CalendarPlus className="h-5 w-5 text-[#6B1D2F]" />
              <ArrowRight className="h-4 w-4 text-[#C4838A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6B1D2F]" />
            </div>
            <h2 className="font-display mt-3 text-lg font-bold text-[#2B141A]">
              Meu Dia
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E5057]">
              Selecione a turma em que deu aula, informe a data e deixe um registro para a sala.
            </p>
          </div>
          <p className="mt-4 tabular-nums text-xs font-semibold text-[#6B1D2F]">
            {recentNotes.length} registro{recentNotes.length === 1 ? '' : 's'} recente
            {recentNotes.length === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sorteio')}
          className="group flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white p-5 text-left transition-colors hover:border-[#6B1D2F]"
        >
          <div>
            <div className="flex items-center justify-between">
              <Shuffle className="h-5 w-5 text-[#6B1D2F]" />
              <ArrowRight className="h-4 w-4 text-[#C4838A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6B1D2F]" />
            </div>
            <h2 className="font-display mt-3 text-lg font-bold text-[#2B141A]">
              Sorteio de Equipes
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E5057]">
              Escolha a turma e a disciplina para formar grupos equilibrados pelas habilidades dos alunos.
            </p>
          </div>
          <p className="mt-4 tabular-nums text-xs font-semibold text-[#6B1D2F]">
            {recentDraws.length} sorteio{recentDraws.length === 1 ? '' : 's'} salvo
            {recentDraws.length === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diretor-turma')}
          className="group flex flex-col justify-between rounded-2xl border border-[#E8D8D3] bg-white p-5 text-left transition-colors hover:border-[#6B1D2F]"
        >
          <div>
            <div className="flex items-center justify-between">
              <Compass className="h-5 w-5 text-[#6B1D2F]" />
              <ArrowRight className="h-4 w-4 text-[#C4838A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6B1D2F]" />
            </div>
            <h2 className="font-display mt-3 text-lg font-bold text-[#2B141A]">
              Diretor de Turma
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E5057]">
              Envie avisos e acompanhe o resumo geral de bem-estar da sua turma.
            </p>
          </div>
          <p className="mt-4 text-xs font-semibold text-[#6B1D2F]">
            {user.dtTurma ? `Sua turma DT: ${user.dtTurma}` : 'Definir turma DT'}
          </p>
        </button>
      </div>

      {/* All 12 Turmas Overview */}
      <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#6B1D2F]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Panorama das 12 Turmas (2026)
              </h2>
              <p className="text-xs text-[#6E5057]">
                Cursos técnicos, alunos cadastrados, lideranças e alertas por turma.
              </p>
            </div>
          </div>
          <div className="tabular-nums text-xs font-semibold text-[#5A343E]">
            {totalStudents}/{totalEnrolled} cadastrados · {classesWithLeader}/12 líderes
          </div>
        </div>

        {loading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-[#F3E9E5]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {overview.map((item) => (
              <div
                key={item.turma}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5"
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-base font-bold text-[#2B141A]">
                    {item.turma}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                    {item.studentCount}/{item.enrolledCount}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#5A343E]">
                  {item.course}
                </p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-[#6E5057]">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />
                  <span className="truncate">
                    {item.leaderName
                      ? `Líder: ${item.leaderName.split(' ').slice(0, 2).join(' ')}`
                      : 'Líder pendente'}
                  </span>
                </div>
                {item.directorName && (
                  <p className="mt-1 truncate text-[11px] text-[#6E5057]">
                    DT: {item.directorName}
                  </p>
                )}
                {item.activeAlertsCount > 0 && (
                  <p className="mt-1.5 tabular-nums text-[11px] font-bold text-[#9B1C1C]">
                    {item.activeAlertsCount} alerta{item.activeAlertsCount === 1 ? '' : 's'} vermelho{item.activeAlertsCount === 1 ? '' : 's'}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
