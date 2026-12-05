import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Lock, ShieldAlert } from 'lucide-react';
import {
  ALERT_CATEGORIES,
  ALERT_STATUS_META,
  TURMAS,
} from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { AlertCalendarDay, RedAlert } from '../types.ts';

interface OccurrenceCalendarProps {
  /** Turma fixa quando aberto por um Diretor de Turma (DT). */
  fixedTurma?: string;
  /** Permite filtrar entre todas as turmas (exclusivo da Rede de Apoio / Coordenadora). */
  allowTurmaFilter?: boolean;
  /** Ao clicar em um protocolo (apenas Coordenadora), permite abrir ou localizar na caixa de desabafos. */
  onSelectProtocol?: (protocol: string) => void;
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

function formatReadablePtBr(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

export function OccurrenceCalendar({
  fixedTurma,
  allowTurmaFilter = false,
  onSelectProtocol,
}: OccurrenceCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [turmaFilter, setTurmaFilter] = useState<string>(fixedTurma || '');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const [days, setDays] = useState<AlertCalendarDay[]>([]);
  const [alerts, setAlerts] = useState<RedAlert[]>([]);
  const [isCoordinator, setIsCoordinator] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const activeTurma = fixedTurma || turmaFilter;
    const qs = activeTurma ? `?turma=${encodeURIComponent(activeTurma)}` : '';
    setLoading(true);
    setError(null);
    apiRequest<{
      isCoordinator: boolean;
      turma: string;
      days: AlertCalendarDay[];
      alerts: RedAlert[];
    }>(`/api/alerts/calendar${qs}`)
      .then((res) => {
        setIsCoordinator(Boolean(res.isCoordinator));
        setDays(res.days || []);
        setAlerts(res.alerts || []);
        if (!selectedDate && res.days && res.days.length > 0) {
          const firstDate = res.days[0].date;
          setSelectedDate(firstDate);
          const [y, m] = firstDate.split('-').map(Number);
          if (y && m) {
            setCalYear(y);
            setCalMonth(m - 1);
          }
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar calendário de ocorrências.'
        );
      })
      .finally(() => setLoading(false));
  }, [fixedTurma, turmaFilter]);

  const dayMap = useMemo(() => {
    const map = new Map<string, AlertCalendarDay>();
    for (const d of days) {
      map.set(d.date, d);
    }
    return map;
  }, [days]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: { day: number | null; ymd: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(calMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, ymd: `${calYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-`;
  const monthTotal = useMemo(
    () =>
      days
        .filter((d) => d.date.startsWith(monthPrefix))
        .reduce((acc, d) => acc + d.count, 0),
    [days, monthPrefix]
  );

  const selectedDayInfo = selectedDate ? dayMap.get(selectedDate) || null : null;
  const selectedDayAlerts = useMemo(() => {
    if (!selectedDate || !isCoordinator) return [];
    return alerts.filter((a) => {
      const key = /^\d{4}-\d{2}-\d{2}$/.test(a.incidentDate)
        ? a.incidentDate
        : a.createdAt.slice(0, 10);
      return key === selectedDate;
    });
  }, [alerts, selectedDate, isCoordinator]);

  const categoryLabel = (id: RedAlert['category']) =>
    ALERT_CATEGORIES.find((c) => c.id === id)?.label || id;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Calendário mensal */}
      <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-4 sm:p-6 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#2B141A]">
              {MONTH_NAMES[calMonth]} <span className="tabular-nums">{calYear}</span>
            </h2>
            <p className="tabular-nums text-xs text-[#6E5057]">
              {monthTotal} ocorrência{monthTotal === 1 ? '' : 's'} / alerta
              {monthTotal === 1 ? '' : 's'} neste mês
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allowTurmaFilter && (
              <select
                aria-label="Filtrar turma no calendário"
                value={turmaFilter}
                onChange={(e) => setTurmaFilter(e.target.value)}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-2.5 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
              >
                <option value="">Todas as turmas</option>
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalYear((y) => y - 1);
                    setCalMonth(11);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="rounded-xl border border-[#E8D8D3] bg-white p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalYear((y) => y + 1);
                    setCalMonth(0);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="rounded-xl border border-[#E8D8D3] bg-white p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Legenda */}
        <div className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-[#6E5057]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-[#E6B3BA] bg-[#FDF2F4]" />
            <span>Dia com ocorrência em aberto</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-[#A7CFC0] bg-[#F2F8F5]" />
            <span>Dia com registros concluídos</span>
          </span>
        </div>

        <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold text-[#6E5057]">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        {error ? (
          <div className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-4 text-xs text-[#8B1E2B]">
            {error}
          </div>
        ) : loading ? (
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-[#F3E9E5] sm:h-14" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.ymd) {
                return <div key={`empty_${idx}`} className="h-12 sm:h-14" />;
              }

              const info = dayMap.get(cell.ymd);
              const count = info?.count ?? 0;
              const hasOpen = Boolean(info && info.openCount > 0);
              const isSelected = selectedDate === cell.ymd;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => setSelectedDate(cell.ymd!)}
                  aria-label={`${cell.day} de ${MONTH_NAMES[calMonth]}: ${count} ocorrência${
                    count === 1 ? '' : 's'
                  }`}
                  className={`flex h-12 flex-col justify-between overflow-hidden rounded-xl border p-1 text-left transition-colors sm:h-14 sm:p-1.5 ${
                    isSelected
                      ? 'border-[#6B1D2F] ring-2 ring-[#6B1D2F]/20 ' +
                        (count > 0
                          ? hasOpen
                            ? 'bg-[#FDF2F4]'
                            : 'bg-[#F2F8F5]'
                          : 'bg-[#FBF3F4]')
                      : count > 0
                        ? hasOpen
                          ? 'border-[#E6B3BA] bg-[#FDF2F4] hover:border-[#9B1C1C]'
                          : 'border-[#A7CFC0] bg-[#F2F8F5] hover:border-[#2F6B55]'
                        : 'border-[#F3E9E5] bg-white hover:border-[#E8D8D3]'
                  }`}
                >
                  {/* Linha superior interna: número da data à esquerda + contagem pequena à direita, sem nunca sair da célula */}
                  <div className="flex w-full items-start justify-between gap-0.5">
                    <span
                      className={`tabular-nums text-xs font-semibold leading-none sm:text-sm ${
                        count > 0 ? 'text-[#2B141A]' : 'text-[#8C6D73]'
                      }`}
                    >
                      {cell.day}
                    </span>

                    {count > 0 && (
                      <span
                        className={`tabular-nums inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-md px-1 text-[9px] font-bold leading-none text-white sm:text-[10px] ${
                          hasOpen ? 'bg-[#9B1C1C]' : 'bg-[#2F6B55]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </div>

                  {/* Indicador sutil na base da célula */}
                  <div className="flex w-full items-center">
                    {count > 0 && (
                      <span
                        className={`h-1 w-4 rounded-full ${
                          hasOpen ? 'bg-[#9B1C1C]/70' : 'bg-[#2F6B55]/70'
                        }`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Painel de detalhes do dia selecionado */}
      <section className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6 lg:col-span-5">
        {!selectedDate ? (
          <div className="py-10 text-center text-xs text-[#6E5057]">
            <CalendarDays className="mx-auto mb-2 h-6 w-6 text-[#6B1D2F]" />
            Selecione um dia no calendário para ver o detalhamento.
          </div>
        ) : !selectedDayInfo ? (
          <div className="space-y-2 py-8 text-center">
            <CalendarDays className="mx-auto h-6 w-6 text-[#C4838A]" />
            <p className="text-sm font-semibold text-[#2B141A]">
              {formatReadablePtBr(selectedDate)}
            </p>
            <p className="text-xs text-[#6E5057]">
              Nenhuma ocorrência ou Alerta Vermelho registrado nesta data.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border-b border-[#F3E9E5] pb-3">
              <p className="text-xs font-semibold text-[#6B1D2F]">
                {fixedTurma
                  ? `Turma ${fixedTurma}`
                  : turmaFilter
                    ? `Turma ${turmaFilter}`
                    : 'Todas as turmas'}
              </p>
              <h3 className="font-display mt-0.5 text-lg font-bold text-[#2B141A]">
                {formatReadablePtBr(selectedDate)}
              </h3>
              <p className="tabular-nums mt-0.5 text-xs text-[#6E5057]">
                {selectedDayInfo.count} ocorrência
                {selectedDayInfo.count === 1 ? '' : 's'} registrada
                {selectedDayInfo.count === 1 ? '' : 's'} neste dia
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-3 text-center">
                <div className="tabular-nums font-mono text-lg font-bold text-[#8B1E2B]">
                  {selectedDayInfo.openCount}
                </div>
                <div className="text-[11px] font-medium text-[#8B1E2B]">
                  Em atendimento / espera
                </div>
              </div>
              <div className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] p-3 text-center">
                <div className="tabular-nums font-mono text-lg font-bold text-[#1F4A3A]">
                  {selectedDayInfo.resolvedCount}
                </div>
                <div className="text-[11px] font-medium text-[#1F4A3A]">
                  Encaminhados / resolvidos
                </div>
              </div>
            </div>

            {!isCoordinator ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5 text-xs text-[#5A343E]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#6B1D2F]" />
                <span>
                  Por sigilo, o conteúdo dos relatos é restrito à Rede de Apoio Escolar. Como
                  Diretor(a) de Turma, você acompanha aqui o quantitativo diário da sua turma.
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayInfo.byTurma && Object.keys(selectedDayInfo.byTurma).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(selectedDayInfo.byTurma).map(([t, cnt]) => (
                      <span
                        key={t}
                        className="tabular-nums rounded-lg border border-[#E8D8D3] bg-[#FBF8F6] px-2.5 py-1 text-[11px] font-semibold text-[#2B141A]"
                      >
                        {t}: {cnt}
                      </span>
                    ))}
                  </div>
                )}

                <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                  {selectedDayAlerts.map((alert) => {
                    const meta = ALERT_STATUS_META[alert.status];
                    return (
                      <div
                        key={alert.id}
                        className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#2B141A]">
                            {alert.protocol} · {alert.reporterTurma}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.bgClass} ${meta.borderClass} ${meta.textClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-[#6B1D2F]">
                          {categoryLabel(alert.category)}
                        </p>
                        <p className="mt-0.5 text-[#5A343E]">
                          {alert.reporterName} · {alert.location}
                        </p>
                        {onSelectProtocol && (
                          <button
                            type="button"
                            onClick={() => onSelectProtocol(alert.protocol)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B1D2F] hover:underline"
                          >
                            <ShieldAlert className="h-3 w-3" />
                            <span>Abrir nos desabafos</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
