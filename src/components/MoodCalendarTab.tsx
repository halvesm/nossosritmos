import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Trash2 } from 'lucide-react';
import { MOOD_FACTORS, MOOD_MAP, MOODS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  MoodEntry,
  MoodId,
  SchoolMoodAggregate,
  UserProfile,
} from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';
import { MoodWheel, getDominantMoodSummary } from './MoodWheel.tsx';

interface MoodCalendarTabProps {
  user: UserProfile;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadablePtBr(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

export function MoodCalendarTab({ user }: MoodCalendarTabProps) {
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toYmd(today), [today]);

  const isStaff = user.role === 'teacher' || user.role === 'management';
  const teacherAllowedTurmas = useMemo(() => {
    if (user.role === 'management') return TURMAS;
    const set = new Set<string>(user.teachingTurmas || []);
    if (user.dtTurma) set.add(user.dtTurma);
    const list = Array.from(set).filter((t) => TURMAS.includes(t));
    return list.length > 0 ? list : TURMAS.includes(user.turma) ? [user.turma] : [];
  }, [user]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [aggregate, setAggregate] = useState<SchoolMoodAggregate | null>(null);
  const [turmaFilter, setTurmaFilter] = useState<string>(
    user.role === 'teacher' ? teacherAllowedTurmas[0] || '' : ''
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedMood, setSelectedMood] = useState<MoodId | null>(null);
  const [selectedFactors, setSelectedFactors] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const moodByDate = useMemo(() => {
    const map = new Map<string, MoodEntry>();
    for (const entry of moods) {
      map.set(entry.date, entry);
    }
    return map;
  }, [moods]);

  const fetchMoods = async (turma = turmaFilter) => {
    setLoading(true);
    try {
      const qs = turma ? `?turma=${encodeURIComponent(turma)}` : '';
      const moodRes = await apiRequest<{
        moods: MoodEntry[];
        aggregate: SchoolMoodAggregate | null;
      }>(`/api/moods${qs}`);
      setMoods(moodRes.moods);
      setAggregate(moodRes.aggregate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar registros.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMoods(turmaFilter);
  }, [turmaFilter]);

  useEffect(() => {
    const existing = moodByDate.get(selectedDate);
    if (existing) {
      setSelectedMood(existing.mood);
      setSelectedFactors(existing.factors);
      setNote(existing.note);
    } else {
      setSelectedMood(null);
      setSelectedFactors([]);
      setNote('');
    }
    setFeedback(null);
    setError(null);
  }, [selectedDate, moodByDate]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: { day: number | null; ymd: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, ymd: `${viewYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthStats = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    const entries = moods.filter((m) => m.date.startsWith(prefix));
    const counts: Record<MoodId, number> = {
      acolhido: 0,
      animado: 0,
      tranquilo: 0,
      focado: 0,
      neutro: 0,
      cansado: 0,
      excluido: 0,
      sobrecarregado: 0,
    };
    entries.forEach((e) => {
      counts[e.mood] = (counts[e.mood] ?? 0) + 1;
    });
    return { total: entries.length, counts };
  }, [moods, viewYear, viewMonth]);

  const ringSegments = useMemo(() => {
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    if (monthStats.total === 0) return [];
    let offset = 0;
    return MOODS.map((m) => {
      const count = monthStats.counts[m.id];
      const fraction = count / monthStats.total;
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
  }, [monthStats]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMood) {
      setError('Escolha como você se sentiu neste dia.');
      return;
    }
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ entry: MoodEntry }>('/api/moods', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          mood: selectedMood,
          factors: selectedFactors,
          note,
        }),
      });
      setMoods((prev) => {
        const filtered = prev.filter((item) => item.date !== res.entry.date);
        return [res.entry, ...filtered];
      });
      setFeedback('Salvo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiRequest(`/api/moods/${encodeURIComponent(selectedDate)}`, {
        method: 'DELETE',
      });
      setMoods((prev) => prev.filter((item) => item.date !== selectedDate));
      setSelectedMood(null);
      setSelectedFactors([]);
      setNote('');
      setFeedback('Removido.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover.');
    } finally {
      setSaving(false);
    }
  };

  // --- STAFF VIEW (Teachers & Management): Ritmos da Turma (Anonymous Emotional Rhythm) ---
  if (isStaff) {
    const dominantMood = aggregate
      ? getDominantMoodSummary(aggregate.byMood, aggregate.totalEntries)
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 border-b border-[#E8D8D3] pb-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
              Ritmos
            </h1>
            <p className="mt-0.5 text-xs text-[#6E5057]">
              {user.role === 'teacher'
                ? 'Acompanhe o ritmo emocional das suas turmas de forma anônima.'
                : 'Panorama anônimo dos ritmos emocionais registrados nas turmas.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Turma"
              value={turmaFilter}
              onChange={(e) => setTurmaFilter(e.target.value)}
              className="rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
            >
              {user.role === 'management' && <option value="">Todas as turmas</option>}
              {user.role === 'teacher' && teacherAllowedTurmas.length > 1 && (
                <option value="">Minhas turmas ({teacherAllowedTurmas.length})</option>
              )}
              {teacherAllowedTurmas.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading || !aggregate ? (
          <div className="h-72 animate-pulse rounded-2xl bg-[#E8D8D3]/50" />
        ) : (
          <div className="space-y-6">
            {/* Hero em destaque: Círculo grande do Ritmo da Turma */}
            <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-6 sm:p-8">
              <div className="flex flex-col items-center gap-6 text-center lg:flex-row lg:justify-center lg:gap-12 lg:text-left">
                <MoodWheel
                  byMood={aggregate.byMood}
                  totalEntries={aggregate.totalEntries}
                  sizeClass="h-52 w-52 sm:h-60 sm:w-60"
                  centerValueClass="text-3xl sm:text-4xl"
                />

                <div className="w-full max-w-md space-y-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#6B1D2F]">
                      {turmaFilter ? `Turma ${turmaFilter}` : 'Consolidado das turmas'}
                    </p>
                    <h2 className="font-display mt-0.5 text-xl font-bold text-[#2B141A] sm:text-2xl">
                      Ritmo emocional da turma
                    </h2>
                    <p className="mt-1 text-xs text-[#6E5057]">
                      <span className="tabular-nums font-bold text-[#2B141A]">
                        {aggregate.totalEntries}
                      </span>{' '}
                      registro{aggregate.totalEntries === 1 ? '' : 's'} anônimo
                      {aggregate.totalEntries === 1 ? '' : 's'} acumulado
                      {aggregate.totalEntries === 1 ? '' : 's'}
                    </p>
                  </div>

                  {dominantMood ? (
                    <div
                      className={`rounded-2xl border p-4 ${dominantMood.primary.bgTintClass} ${dominantMood.primary.borderClass}`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                        Sensação predominante no momento
                      </p>
                      <div className="mt-1.5 flex items-center justify-center gap-2.5 lg:justify-start">
                        <MoodSticker moodId={dominantMood.primary.id} size="sm" />
                        <span
                          className={`font-display text-lg font-bold ${dominantMood.primary.textClass}`}
                        >
                          {dominantMood.moods.map((m) => m.shortLabel).join(' · ')}
                        </span>
                      </div>
                      <p
                        className={`tabular-nums mt-1 text-xs font-semibold ${dominantMood.primary.textClass}`}
                      >
                        Média de {dominantMood.pct}% ({dominantMood.count} de{' '}
                        {aggregate.totalEntries} respostas)
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] px-4 py-3 text-xs text-[#6E5057]">
                      Ainda não há registros emocionais no período selecionado.
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Detalhamento completo por sensação e principais fatores */}
            <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="space-y-3 md:col-span-7">
                  <p className="text-xs font-semibold text-[#6E5057]">
                    Distribuição por sensação
                  </p>
                  {MOODS.map((m) => {
                    const count = aggregate.byMood[m.id] ?? 0;
                    const pct =
                      aggregate.totalEntries === 0
                        ? 0
                        : Math.round((count / aggregate.totalEntries) * 100);
                    return (
                      <div key={m.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-medium text-[#2B141A]">
                            <MoodSticker moodId={m.id} size="xs" />
                            <span>{m.shortLabel}</span>
                          </span>
                          <span className="tabular-nums font-semibold text-[#6E5057]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3E9E5]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: m.colorHex }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#F3E9E5] pt-4 md:col-span-5 md:border-t-0 md:border-l md:pl-6 md:pt-0">
                  <p className="mb-3 text-xs font-semibold text-[#6E5057]">Principais fatores</p>
                  {aggregate.topFactors.length === 0 ? (
                    <p className="text-xs text-[#6E5057]">Sem dados ainda.</p>
                  ) : (
                    <ul className="divide-y divide-[#F3E9E5]">
                      {aggregate.topFactors.map((item) => (
                        <li
                          key={item.factor}
                          className="flex items-center justify-between py-2 text-sm text-[#2B141A]"
                        >
                          <span>{item.factor}</span>
                          <span className="tabular-nums font-mono text-xs font-semibold text-[#6B1D2F]">
                            {item.count}x
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  // --- STUDENT VIEW: Personal Daily Rhythm Calendar ---
  const existingEntry = moodByDate.get(selectedDate);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between border-b border-[#E8D8D3] pb-4">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Meu Ritmo
        </h1>
        <div className="flex items-center gap-1.5 text-xs text-[#6E5057]">
          <Lock className="h-3.5 w-3.5 text-[#6B1D2F]" />
          <span>Privado</span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                {MONTH_NAMES[viewMonth]} <span className="tabular-nums">{viewYear}</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(today.getFullYear());
                    setViewMonth(today.getMonth());
                    setSelectedDate(todayStr);
                  }}
                  className="rounded-xl border border-[#E8D8D3] px-3 py-1.5 text-xs font-semibold text-[#5A343E] hover:border-[#6B1D2F]"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() => {
                    if (viewMonth === 0) {
                      setViewYear((y) => y - 1);
                      setViewMonth(11);
                    } else {
                      setViewMonth((m) => m - 1);
                    }
                  }}
                  className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() => {
                    if (viewMonth === 11) {
                      setViewYear((y) => y + 1);
                      setViewMonth(0);
                    } else {
                      setViewMonth((m) => m + 1);
                    }
                  }}
                  className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold text-[#6E5057]">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            {loading ? (
              <div className="grid grid-cols-7 gap-2 py-4">
                {Array.from({ length: 35 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-[#F3E9E5]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.ymd) {
                    return <div key={`empty_${idx}`} className="h-14" />;
                  }
                  const entry = moodByDate.get(cell.ymd);
                  const moodDef = entry ? MOOD_MAP[entry.mood] : null;
                  const isSelected = cell.ymd === selectedDate;
                  const isToday = cell.ymd === todayStr;

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedDate(cell.ymd!)}
                      className={`group relative flex h-14 flex-col items-center justify-center rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] ring-2 ring-[#6B1D2F]/20'
                          : 'border-[#F3E9E5] bg-[#FBF8F6] hover:border-[#C4838A] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`tabular-nums text-xs font-semibold ${
                          isToday ? 'text-[#6B1D2F] underline underline-offset-2' : 'text-[#45272F]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {moodDef ? (
                        <span className="mt-1">
                          <MoodSticker moodId={moodDef.id} size="xs" />
                        </span>
                      ) : (
                        <span className="mt-1 flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[#DFC7C1] text-[10px] text-[#9D7F85]">
                          +
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex flex-col items-center gap-5 border-t border-[#E8D8D3] pt-4 sm:flex-row">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg viewBox="0 0 100 100" className="h-20 w-20 -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#F3E9E5" strokeWidth="10" />
                  {ringSegments.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="10"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display tabular-nums text-base font-bold text-[#2B141A]">
                    {monthStats.total}
                  </span>
                  <span className="text-[10px] text-[#6E5057]">dias</span>
                </div>
              </div>

              <div className="flex-1">
                {monthStats.total === 0 ? (
                  <p className="text-xs text-[#6E5057]">Sem registros neste mês.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {MOODS.map((m) => {
                      const count = monthStats.counts[m.id];
                      if (count === 0) return null;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between text-xs text-[#45272F]"
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <MoodSticker moodId={m.id} size="xs" />
                            <span className="truncate">{m.shortLabel}</span>
                          </span>
                          <span className="tabular-nums font-semibold text-[#2B141A]">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-5">
          <div className="border-b border-[#F3E9E5] pb-3">
            <p className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
              {formatReadablePtBr(selectedDate)}
            </p>
            <h2 className="font-display mt-0.5 text-lg font-bold text-[#2B141A]">
              Como você se sentiu?
            </h2>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {MOODS.map((m) => {
                const active = selectedMood === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMood(m.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-colors ${
                      active
                        ? `${m.bgTintClass} ${m.borderClass} ${m.textClass}`
                        : 'border-[#E8D8D3] bg-white text-[#45272F] hover:border-[#C4838A]'
                    }`}
                  >
                    <MoodSticker moodId={m.id} size="sm" />
                    <span className="truncate text-xs font-semibold">{m.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#5A343E]">Fatores (opcional)</p>
              <div className="grid grid-cols-2 gap-1.5">
                {MOOD_FACTORS.map((factor) => {
                  const active = selectedFactors.includes(factor);
                  return (
                    <button
                      key={factor}
                      type="button"
                      onClick={() =>
                        setSelectedFactors((prev) =>
                          prev.includes(factor)
                            ? prev.filter((f) => f !== factor)
                            : [...prev, factor]
                        )
                      }
                      className={`rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                          : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#5A343E]'
                      }`}
                    >
                      {factor}
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anotação pessoal (opcional)..."
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />

            {error && (
              <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
                {error}
              </p>
            )}
            {feedback && (
              <p className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
                {feedback}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#521523] disabled:opacity-60"
              >
                {saving ? 'Salvando...' : existingEntry ? 'Atualizar' : 'Salvar'}
              </button>
              {existingEntry && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  aria-label="Remover"
                  className="inline-flex items-center justify-center rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-2.5 text-[#9B1C1C]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
