import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Megaphone,
  Send,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { MOODS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  DirectorNotice,
  MoodId,
  MoodSticker as MoodStickerType,
  TurmaDailyMoodSummary,
  UserProfile,
} from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';

interface ClassDirectorTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

export function ClassDirectorTab({ user, onUserUpdated }: ClassDirectorTabProps) {
  const [subTab, setSubTab] = useState<'summary' | 'notices'>('summary');
  const [dtTurma, setDtTurma] = useState<string>(
    user.dtTurma && TURMAS.includes(user.dtTurma) ? user.dtTurma : '2º A'
  );
  const [savingTurma, setSavingTurma] = useState(false);
  const [turmaSavedMsg, setTurmaSavedMsg] = useState<string | null>(null);

  // Notice form
  const [kind, setKind] = useState<'aviso' | 'recado'>('aviso');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  // Data for selected DT Turma
  const [notices, setNotices] = useState<DirectorNotice[]>([]);
  const [dailySummaries, setDailySummaries] = useState<TurmaDailyMoodSummary[]>([]);
  const [overallByMood, setOverallByMood] = useState<Record<MoodId, number>>({
    acolhido: 0,
    animado: 0,
    tranquilo: 0,
    focado: 0,
    neutro: 0,
    cansado: 0,
    excluido: 0,
    sobrecarregado: 0,
  });
  const [totalEntries, setTotalEntries] = useState<number>(0);
  const [stickers, setStickers] = useState<MoodStickerType[]>([]);
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [courseName, setCourseName] = useState<string>('');
  const [enrolledCount, setEnrolledCount] = useState<number>(0);
  const [studentCount, setStudentCount] = useState<number>(0);
  const [leaderName, setLeaderName] = useState<string | null>(null);
  const [activeAlertsCount, setActiveAlertsCount] = useState<number>(0);
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const stickerMap = useMemo(() => {
    const map: Partial<Record<MoodId, MoodStickerType>> = {};
    for (const s of stickers) {
      map[s.moodId] = s;
    }
    return map;
  }, [stickers]);

  const loadDirectorData = async (targetTurma: string, targetMonth = monthFilter) => {
    setLoading(true);
    try {
      const monthQs = targetMonth ? `&month=${encodeURIComponent(targetMonth)}` : '';
      const [noticesRes, summaryRes, stickersRes] = await Promise.all([
        apiRequest<{ notices: DirectorNotice[] }>(
          `/api/director-notices?turma=${encodeURIComponent(targetTurma)}&scope=dt`
        ),
        apiRequest<{
          turma: string;
          course: string;
          enrolledCount: number;
          studentCount: number;
          leaderName: string | null;
          totalEntries: number;
          overallByMood: Record<MoodId, number>;
          dailySummaries: TurmaDailyMoodSummary[];
          activeAlertsCount: number;
        }>(`/api/director/summary?turma=${encodeURIComponent(targetTurma)}${monthQs}`),
        apiRequest<{ stickers: MoodStickerType[] }>('/api/stickers'),
      ]);
      setNotices(noticesRes.notices.filter((n) => n.turma === targetTurma));
      setDailySummaries(summaryRes.dailySummaries);
      setOverallByMood(summaryRes.overallByMood);
      setTotalEntries(summaryRes.totalEntries || 0);
      setCourseName(summaryRes.course || '');
      setEnrolledCount(summaryRes.enrolledCount || 0);
      setStudentCount(summaryRes.studentCount);
      setLeaderName(summaryRes.leaderName);
      setActiveAlertsCount(summaryRes.activeAlertsCount || 0);
      setStickers(stickersRes.stickers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectorData(dtTurma, monthFilter);
  }, [dtTurma, monthFilter]);

  const ringSegments = useMemo(() => {
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    if (totalEntries === 0) return [];

    let offset = 0;
    return MOODS.map((m) => {
      const count = overallByMood[m.id] ?? 0;
      const fraction = count / totalEntries;
      const length = fraction * circumference;
      const seg = {
        id: m.id,
        color: m.colorHex,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
        count,
      };
      offset += length;
      return seg;
    }).filter((s) => s.count > 0);
  }, [overallByMood, totalEntries]);

  const handleSaveDtTurma = async (newTurma: string) => {
    setDtTurma(newTurma);
    setSavingTurma(true);
    setTurmaSavedMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ dtTurma: newTurma }),
      });
      onUserUpdated(res.user);
      setTurmaSavedMsg(`Turma de Diretor(a) definida para ${newTurma}.`);
    } finally {
      setSavingTurma(false);
    }
  };

  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostError(null);
    setPostFeedback(null);
    setPosting(true);
    try {
      const res = await apiRequest<{ notice: DirectorNotice }>(
        '/api/director-notices',
        {
          method: 'POST',
          body: JSON.stringify({
            turma: dtTurma,
            scope: 'dt',
            kind,
            title,
            message,
          }),
        }
      );
      setNotices((prev) => [res.notice, ...prev]);
      setTitle('');
      setMessage('');
      setPostFeedback(`Publicado no sininho dos estudantes do ${dtTurma}.`);
    } catch (err) {
      setPostError(
        err instanceof Error ? err.message : 'Erro ao publicar aviso.'
      );
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    await apiRequest(`/api/director-notices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setNotices((prev) => prev.filter((n) => n.id !== id));
  };

  const visibleSummaries = selectedDayFilter
    ? dailySummaries.filter((d) => d.date === selectedDayFilter)
    : dailySummaries;

  return (
    <div className="space-y-6">
      {/* Header & DT Turma Selector */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold text-[#6B1D2F]">
            Diretoria de Turma · {courseName || 'EEEP Adriano Nobre'}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Diretor de Turma — {dtTurma}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Acompanhe o resumo anônimo de bem-estar e envie avisos diretos para o sininho da sua turma.
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <label
            htmlFor="dt-turma-select"
            className="text-xs font-semibold text-[#5A343E]"
          >
            Turma de Diretoria (DT)
          </label>
          <div className="flex items-center gap-2">
            <select
              id="dt-turma-select"
              disabled={savingTurma}
              value={dtTurma}
              onChange={(e) => handleSaveDtTurma(e.target.value)}
              className="rounded-xl border border-[#6B1D2F] bg-white px-3.5 py-2 text-sm font-bold text-[#6B1D2F] focus:outline-none"
            >
              {TURMAS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {turmaSavedMsg && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B1D2F]">
                <Check className="h-3.5 w-3.5" />
                Salvo
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Sub-tabs: Resumo da Turma | Avisos do DT */}
      <div
        role="tablist"
        aria-label="Menus do Diretor de Turma"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'summary'}
          onClick={() => setSubTab('summary')}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'summary'
              ? 'bg-[#6B1D2F] text-white'
              : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
          }`}
        >
          <span>Resumo da Turma</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'notices'}
          onClick={() => setSubTab('notices')}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'notices'
              ? 'bg-[#6B1D2F] text-white'
              : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
          }`}
        >
          <span>Avisos do DT ({notices.length})</span>
        </button>
      </div>

      {subTab === 'summary' ? (
        <div className="space-y-6">
          {/* Anonymous Red Alert Count Notification for the DT */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 ${
              activeAlertsCount > 0
                ? 'border-[#E6B3BA] bg-[#FDF2F4]'
                : 'border-[#E8D8D3] bg-white'
            }`}
          >
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <p
                  className={`text-xs font-semibold ${
                    activeAlertsCount > 0 ? 'text-[#9B1C1C]' : 'text-[#6E5057]'
                  }`}
                >
                  Notificação de Alerta Vermelho · {dtTurma}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#2B141A]">
                  {activeAlertsCount > 0
                    ? `A sua turma tem ${activeAlertsCount} alerta${activeAlertsCount === 1 ? '' : 's'} vermelho${activeAlertsCount === 1 ? '' : 's'} registrado${activeAlertsCount === 1 ? '' : 's'}.`
                    : `A sua turma não possui alertas vermelhos pendentes no momento.`}
                </p>
                <p className="mt-1 text-xs text-[#5A343E]">
                  {activeAlertsCount > 0
                    ? 'Os relatos completos são recebidos apenas pela Rede de Apoio Escolar. Procure a equipe de acolhimento para saber como ajudar o estudante.'
                    : 'Se algum estudante registrar um alerta, você será avisado apenas da quantidade da turma para articular apoio com a equipe escolar.'}
                </p>
              </div>
              <span
                className={`tabular-nums shrink-0 rounded-xl border px-3.5 py-2 text-center font-mono text-sm font-bold ${
                  activeAlertsCount > 0
                    ? 'border-[#E6B3BA] bg-white text-[#9B1C1C]'
                    : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#6E5057]'
                }`}
              >
                {activeAlertsCount} {activeAlertsCount === 1 ? 'alerta' : 'alertas'}
              </span>
            </div>
          </div>

          {/* Turma Key Info Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <Users className="h-4 w-4 text-[#6B1D2F]" />
                <span>Estudantes cadastrados no {dtTurma}</span>
              </div>
              <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#2B141A]">
                {studentCount}
                {enrolledCount > 0 && (
                  <span className="ml-1.5 font-sans text-xs font-medium text-[#6E5057]">
                    / {enrolledCount} matriculados
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <UserCheck className="h-4 w-4 text-[#6B1D2F]" />
                <span>Líder de Turma</span>
              </div>
              <p className="font-display mt-1 truncate text-lg font-bold text-[#2B141A]">
                {leaderName || 'Ainda não cadastrado'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <Megaphone className="h-4 w-4 text-[#6B1D2F]" />
                <span>Avisos publicados</span>
              </div>
              <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#2B141A]">
                {notices.length}
              </p>
            </div>
          </div>

          {/* Overall Clue-style Circular Ring Summary ("Bolinha Geral da Turma") */}
          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B1D2F]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Visão Geral Anônima do Ritmo da Turma</span>
                </div>
                <h2 className="font-display mt-1 text-lg font-bold text-[#2B141A]">
                  Panorama emocional geral — {dtTurma}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="month"
                  aria-label="Filtrar resumo geral por mês"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="tabular-nums rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                />
                {monthFilter && (
                  <button
                    type="button"
                    onClick={() => setMonthFilter('')}
                    className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                  >
                    Ver tudo
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
              <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
                <svg viewBox="0 0 100 100" className="h-32 w-32 -rotate-90">
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#F3E9E5"
                    strokeWidth="11"
                  />
                  {ringSegments.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="11"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display tabular-nums text-2xl font-bold text-[#2B141A]">
                    {totalEntries}
                  </span>
                  <span className="text-[11px] font-medium text-[#6E5057]">
                    {totalEntries === 1 ? 'registro' : 'registros'}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1">
                {totalEntries === 0 ? (
                  <p className="text-sm text-[#6E5057]">
                    Ainda não há registros de bem-estar para o {dtTurma}
                    {monthFilter ? ' neste mês' : ''}.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {MOODS.map((m) => {
                      const count = overallByMood[m.id] ?? 0;
                      const pct =
                        totalEntries === 0 ? 0 : Math.round((count / totalEntries) * 100);
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] px-3 py-2"
                        >
                          <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#2B141A]">
                            <MoodSticker
                              moodId={m.id}
                              sticker={stickerMap[m.id]}
                              size="xs"
                            />
                            <span className="truncate">{m.shortLabel}</span>
                          </span>
                          <span className="tabular-nums shrink-0 text-xs font-bold text-[#6B1D2F]">
                            {count}{' '}
                            <span className="font-normal text-[#6E5057]">({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Anonymous Daily Turma Summary */}
          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B1D2F]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Resumo Anônimo Diário da Turma</span>
                </div>
                <h2 className="font-display mt-1 text-lg font-bold text-[#2B141A]">
                  Como o {dtTurma} tem se sentido por dia
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="Filtrar resumo por data"
                  value={selectedDayFilter}
                  onChange={(e) => setSelectedDayFilter(e.target.value)}
                  className="tabular-nums rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-2.5 py-1.5 text-xs text-[#2B141A]"
                />
                {selectedDayFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayFilter('')}
                    className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#6E5057]">
              Aqui você acompanha apenas a quantidade de estudantes que marcaram um dia bom, neutro ou ruim/difícil em cada data — a identidade e as anotações pessoais nunca são exibidas.
            </p>

            {loading ? (
              <div className="mt-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-[#F3E9E5]" />
                ))}
              </div>
            ) : visibleSummaries.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6E5057]">
                Nenhum registro anônimo encontrado para o {dtTurma}
                {selectedDayFilter ? ' nesta data' : ''}.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#F3E9E5]">
                {visibleSummaries.map((day) => {
                  const formatted = new Date(day.date + 'T12:00:00').toLocaleDateString(
                    'pt-BR',
                    { day: '2-digit', month: 'long' }
                  );
                  const needsAttention = day.badCount >= 2;
                  return (
                    <div key={day.date} className="py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-display tabular-nums text-sm font-bold text-[#2B141A]">
                          {formatted}
                        </span>
                        <span className="tabular-nums text-xs text-[#6E5057]">
                          {day.totalCount} registro{day.totalCount === 1 ? '' : 's'} no dia
                        </span>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-2">
                        <div className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-2.5 py-2">
                          <div className="tabular-nums font-mono text-sm font-bold text-[#1F4A3A]">
                            {day.goodCount}
                          </div>
                          <div className="text-[11px] font-medium text-[#1F4A3A]">
                            Dia bom / acolhido
                          </div>
                        </div>

                        <div className="rounded-xl border border-[#E9CFA0] bg-[#FDF8EE] px-2.5 py-2">
                          <div className="tabular-nums font-mono text-sm font-bold text-[#6D4710]">
                            {day.neutralCount}
                          </div>
                          <div className="text-[11px] font-medium text-[#6D4710]">
                            Neutro / cansado
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border px-2.5 py-2 ${
                            needsAttention
                              ? 'border-[#E6B3BA] bg-[#FDF2F4]'
                              : 'border-[#E9B99F] bg-[#FDF3EE]'
                          }`}
                        >
                          <div
                            className={`tabular-nums font-mono text-sm font-bold ${
                              needsAttention ? 'text-[#8B1E2B]' : 'text-[#7B341E]'
                            }`}
                          >
                            {day.badCount}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              needsAttention ? 'text-[#8B1E2B]' : 'text-[#7B341E]'
                            }`}
                          >
                            Dia ruim / difícil
                          </div>
                        </div>
                      </div>

                      {needsAttention && (
                        <p className="mt-2 text-xs font-medium text-[#9B1C1C]">
                          Atenção: {day.badCount} estudantes indicaram um dia ruim nesta data. Considere enviar um recadinho de apoio ou conversar com a turma.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePostNotice}
            className="space-y-4 rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Enviar aviso importante ou recadinho
              </h2>
              <p className="text-xs text-[#6E5057]">
                Fica visível no sininho de notificações dos estudantes do {dtTurma}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKind('aviso')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  kind === 'aviso'
                    ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                    : 'border-[#E8D8D3] bg-white text-[#6E5057]'
                }`}
              >
                Aviso Importante
              </button>
              <button
                type="button"
                onClick={() => setKind('recado')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  kind === 'recado'
                    ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                    : 'border-[#E8D8D3] bg-white text-[#6E5057]'
                }`}
              >
                Recadinho de Apoio
              </button>
            </div>

            <div>
              <label
                htmlFor="dt-notice-title"
                className="mb-1 block text-xs font-semibold text-[#5A343E]"
              >
                Título
              </label>
              <input
                id="dt-notice-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Reunião de acolhimento na quarta-feira"
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="dt-notice-msg"
                className="mb-1 block text-xs font-semibold text-[#5A343E]"
              >
                Mensagem para o {dtTurma}
              </label>
              <textarea
                id="dt-notice-msg"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Escreva o aviso ou recado carinhoso para sua turma..."
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
              />
            </div>

            {postError && (
              <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
                {postError}
              </p>
            )}
            {postFeedback && (
              <p className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
                {postFeedback}
              </p>
            )}

            <button
              type="submit"
              disabled={posting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>
                {posting
                  ? 'Publicando...'
                  : `Publicar ${kind === 'aviso' ? 'aviso' : 'recadinho'} no ${dtTurma}`}
              </span>
            </button>
          </form>

          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6">
            <h3 className="font-display text-base font-bold text-[#2B141A]">
              Mural publicado para o {dtTurma}
            </h3>
            {notices.length === 0 ? (
              <p className="mt-3 text-xs text-[#6E5057]">
                Nenhum aviso ou recadinho publicado para esta turma ainda.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#F3E9E5]">
                {notices.map((n) => (
                  <article key={n.id} className="py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[#6B1D2F]">
                          {n.kind === 'aviso' ? 'Aviso importante' : 'Recadinho'} ·{' '}
                          <span className="tabular-nums text-[#6E5057]">
                            {new Date(n.createdAt).toLocaleDateString('pt-BR')}
                          </span>
                        </span>
                        <h4 className="text-sm font-bold text-[#2B141A]">{n.title}</h4>
                      </div>
                      <button
                        type="button"
                        aria-label="Excluir aviso"
                        onClick={() => handleDeleteNotice(n.id)}
                        className="rounded-lg p-1.5 text-[#9D7F85] hover:bg-[#FDF2F4] hover:text-[#9B1C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#45272F]">
                      {n.message}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
