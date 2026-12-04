import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MOOD_FACTORS, MOOD_MAP, MOODS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  MoodEntry,
  MoodId,
  MoodSticker as MoodStickerType,
  SchoolMoodAggregate,
  UserProfile,
} from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';
import { TeacherStickersPanel } from './TeacherStickersPanel.tsx';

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
  const [staffSubTab, setStaffSubTab] = useState<'climate' | 'stickers' | 'calendar'>(
    'climate'
  );

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [stickers, setStickers] = useState<MoodStickerType[]>([]);
  const [preferModernIcons, setPreferModernIcons] = useState(false);
  const [aggregate, setAggregate] = useState<SchoolMoodAggregate | null>(null);
  const [turmaFilter, setTurmaFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Selected day form state
  const [selectedMood, setSelectedMood] = useState<MoodId | null>(null);
  const [selectedFactors, setSelectedFactors] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const stickerMap = useMemo(() => {
    const map: Partial<Record<MoodId, MoodStickerType>> = {};
    for (const s of stickers) {
      map[s.moodId] = s;
    }
    return map;
  }, [stickers]);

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
      const [moodRes, stickerRes] = await Promise.all([
        apiRequest<{
          moods: MoodEntry[];
          aggregate: SchoolMoodAggregate | null;
        }>(`/api/moods${qs}`),
        apiRequest<{ stickers: MoodStickerType[] }>('/api/stickers'),
      ]);
      setMoods(moodRes.moods);
      setAggregate(moodRes.aggregate);
      setStickers(stickerRes.stickers);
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

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const toggleFactor = (factor: string) => {
    setSelectedFactors((prev) =>
      prev.includes(factor) ? prev.filter((f) => f !== factor) : [...prev, factor]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMood) {
      setError('Escolha uma figurinha para representar como você se sentiu neste dia.');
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
      setFeedback('Ritmo do dia salvo no seu calendário.');
      if (isStaff) {
        fetchMoods(turmaFilter);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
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
      setFeedback('Registro removido deste dia.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover registro.');
    } finally {
      setSaving(false);
    }
  };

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

  const existingEntry = moodByDate.get(selectedDate);
  const showCalendarZone = !isStaff || staffSubTab === 'calendar';

  return (
    <div className="space-y-6">
      {/* Page Title & Context */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#6B1D2F]">
            {isStaff
              ? 'Panorama emocional anônimo · EEEP Adriano Nobre'
              : 'Diário escolar de convivência · EEEP Adriano Nobre'}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            {isStaff ? 'Geral dos Alunos' : 'Meu Ritmo Diário'}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            {isStaff
              ? 'Acompanhe os indicadores anônimos da escola sem expor nenhum estudante.'
              : 'Registre como você se sentiu na escola. Os avisos gerais e do Diretor de Turma ficam no sininho lá em cima.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {stickers.length > 0 && (
            <button
              type="button"
              onClick={() => setPreferModernIcons((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#6B1D2F] hover:border-[#6B1D2F]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {preferModernIcons
                  ? 'Ver figurinhas dos profs.'
                  : 'Ver ícones modernos'}
              </span>
            </button>
          )}
          <div className="flex items-center gap-2 text-xs text-[#6E5057]">
            <Lock className="h-3.5 w-3.5 text-[#6B1D2F]" />
            <span>
              {isStaff ? 'Dados 100% anônimos' : 'Diário pessoal protegido'}
            </span>
          </div>
        </div>
      </div>

      {/* Staff Sub-Tabs to keep the view compact and zero-scroll */}
      {isStaff && (
        <div
          role="tablist"
          aria-label="Seções do painel emocional"
          className="flex flex-wrap gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
        >
          {(
            [
              { id: 'climate', label: 'Termômetro Geral' },
              { id: 'stickers', label: 'Figurinhas dos Profs.' },
              { id: 'calendar', label: 'Meu Calendário' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={staffSubTab === tab.id}
              onClick={() => setStaffSubTab(tab.id)}
              className={`flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                staffSubTab === tab.id
                  ? 'bg-[#6B1D2F] text-white'
                  : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Staff Tab 1: Anonymous Climate Thermometer */}
      {isStaff && staffSubTab === 'climate' && aggregate && (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6B1D2F]">
                <TrendingUp className="h-4 w-4" />
                <span>Geral dos Alunos · EEEP Adriano Nobre</span>
              </div>
              <h2 className="font-display mt-1 text-xl font-bold text-[#2B141A]">
                Percepção coletiva sem expor diários individuais
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="climate-turma-top" className="text-xs font-semibold text-[#6E5057]">
                Filtrar turma:
              </label>
              <select
                id="climate-turma-top"
                value={turmaFilter}
                onChange={(e) => setTurmaFilter(e.target.value)}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
              >
                <option value="">Toda a escola</option>
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <p className="text-xs font-semibold text-[#6E5057]">
                Distribuição de sentimentos ({' '}
                <span className="tabular-nums font-bold text-[#2B141A]">
                  {aggregate.totalEntries}
                </span>{' '}
                registros anônimos)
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
                        <MoodSticker
                          moodId={m.id}
                          sticker={stickerMap[m.id]}
                          preferModernIcon={preferModernIcons}
                          size="xs"
                        />
                        <span>{m.label}</span>
                      </span>
                      <span className="tabular-nums font-semibold text-[#6E5057]">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3E9E5]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: m.colorHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#F3E9E5] pt-4 md:col-span-5 md:border-t-0 md:border-l md:pl-6 md:pt-0">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#6E5057]">
                <Users className="h-4 w-4 text-[#6B1D2F]" />
                <span>Principais fatores relatados pelos estudantes</span>
              </div>
              {aggregate.topFactors.length === 0 ? (
                <p className="text-xs text-[#6E5057]">Ainda não há fatores suficientes.</p>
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
      )}

      {/* Staff Tab 2: Figurinhas dos Professores */}
      {isStaff && staffSubTab === 'stickers' && (
        <TeacherStickersPanel onStickersChanged={setStickers} />
      )}

      {/* Calendar + Daily Check-In Layout (Students always, Staff in 'Meu Calendário') */}
      {showCalendarZone && (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Zone: Monthly Calendar + Clue Cycle Ring */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between">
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
                    className="rounded-xl border border-[#E8D8D3] px-3 py-1.5 text-xs font-semibold text-[#5A343E] hover:border-[#6B1D2F] hover:bg-[#FBF3F4]"
                  >
                    Hoje
                  </button>
                  <button
                    type="button"
                    aria-label="Mês anterior"
                    onClick={prevMonth}
                    className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F] hover:bg-[#FBF3F4]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo mês"
                    onClick={nextMonth}
                    className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F] hover:bg-[#FBF3F4]"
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
                    <div
                      key={i}
                      className="h-14 animate-pulse rounded-xl bg-[#F3E9E5]"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {calendarCells.map((cell, idx) => {
                    if (!cell.day || !cell.ymd) {
                      return <div key={`empty_${idx}`} className="h-14 sm:h-16" />;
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
                        className={`group relative flex h-14 flex-col items-center justify-center rounded-xl border transition-colors sm:h-16 ${
                          isSelected
                            ? 'border-[#6B1D2F] bg-[#FBF3F4] ring-2 ring-[#6B1D2F]/20'
                            : 'border-[#F3E9E5] bg-[#FBF8F6] hover:border-[#C4838A] hover:bg-white'
                        }`}
                      >
                        <span
                          className={`tabular-nums text-xs font-semibold ${
                            isToday
                              ? 'text-[#6B1D2F] underline underline-offset-2'
                              : 'text-[#45272F]'
                          }`}
                        >
                          {cell.day}
                        </span>

                        {moodDef ? (
                          <span className="mt-1">
                            <MoodSticker
                              moodId={moodDef.id}
                              sticker={stickerMap[moodDef.id]}
                              preferModernIcon={preferModernIcons}
                              size="sm"
                            />
                          </span>
                        ) : (
                          <span className="mt-1 flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[#DFC7C1] text-[10px] text-[#9D7F85] group-hover:border-[#6B1D2F]/50">
                            +
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 flex flex-col items-center gap-6 border-t border-[#E8D8D3] pt-5 sm:flex-row">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#F3E9E5"
                      strokeWidth="10"
                    />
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
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-display tabular-nums text-lg font-bold text-[#2B141A]">
                      {monthStats.total}
                    </span>
                    <span className="text-[10px] font-medium text-[#6E5057]">
                      {monthStats.total === 1 ? 'dia' : 'dias'}
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-2">
                  <h3 className="text-sm font-semibold text-[#2B141A]">
                    Resumo do seu ritmo em {MONTH_NAMES[viewMonth]}
                  </h3>
                  {monthStats.total === 0 ? (
                    <p className="text-xs text-[#6E5057]">
                      Nenhum registro neste mês ainda. Selecione um dia acima e escolha como se sentiu.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {MOODS.map((m) => {
                        const count = monthStats.counts[m.id];
                        if (count === 0) return null;
                        return (
                          <div
                            key={m.id}
                            className="flex items-center justify-between text-xs text-[#45272F]"
                          >
                            <span className="flex items-center gap-2">
                              <MoodSticker
                                moodId={m.id}
                                sticker={stickerMap[m.id]}
                                preferModernIcon={preferModernIcons}
                                size="xs"
                              />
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

          {/* Right Zone: Compact Daily Check-In Panel (no inner scrollbar) */}
          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-5">
            <div className="border-b border-[#F3E9E5] pb-4">
              <p className="text-xs font-semibold text-[#6B1D2F]">
                {selectedDate === todayStr ? 'Hoje' : 'Dia selecionado'} ·{' '}
                <span className="tabular-nums">{formatReadablePtBr(selectedDate)}</span>
              </p>
              <h2 className="font-display mt-1 text-xl font-bold text-[#2B141A]">
                Como você se sentiu hoje?
              </h2>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              {/* 8 Modern Emotion Options in compact 2-column grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MOODS.map((m) => {
                  const active = selectedMood === m.id;
                  const customSticker = stickerMap[m.id];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMood(m.id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? `${m.bgTintClass} ${m.borderClass} ${m.textClass}`
                          : 'border-[#E8D8D3] bg-white text-[#45272F] hover:border-[#C4838A]'
                      }`}
                    >
                      <MoodSticker
                        moodId={m.id}
                        sticker={customSticker}
                        preferModernIcon={preferModernIcons}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold">{m.shortLabel}</div>
                        <div className="truncate text-[11px] opacity-80">{m.label}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[#5A343E]">
                  O que influenciou seu dia na escola? (opcional)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {MOOD_FACTORS.map((factor) => {
                    const active = selectedFactors.includes(factor);
                    return (
                      <button
                        key={factor}
                        type="button"
                        onClick={() => toggleFactor(factor)}
                        className={`rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                            : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#5A343E] hover:border-[#C4838A]'
                        }`}
                      >
                        {factor}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="mood-note"
                  className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
                >
                  Anotação pessoal (opcional — visível só para você)
                </label>
                <textarea
                  id="mood-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Escreva como foi a convivência nos trabalhos, no recreio ou nas aulas..."
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
                  {error}
                </p>
              )}
              {feedback && (
                <p className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
                  {feedback}
                </p>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
                >
                  {saving
                    ? 'Salvando...'
                    : existingEntry
                      ? 'Atualizar registro'
                      : 'Salvar no calendário'}
                </button>
                {existingEntry && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    aria-label="Remover registro do dia"
                    className="inline-flex items-center justify-center rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-2.5 text-[#9B1C1C] transition-colors hover:bg-[#FCE7EA]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
