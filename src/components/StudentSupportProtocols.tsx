import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ALERT_CATEGORIES,
  ALERT_LOCATIONS,
} from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { AlertCategory, AlertMessage, RedAlert } from '../types.ts';

export type StudentProtocolStage =
  | 'em_espera'
  | 'em_atendimento'
  | 'respondidos'
  | 'concluidos';

export type StudentProtocolFilter = 'all' | StudentProtocolStage;

export function hasSupportReply(alert: RedAlert): boolean {
  return (
    Boolean(alert.managementNote?.trim()) ||
    (Array.isArray(alert.messages) &&
      alert.messages.some((m) => m.senderRole === 'support'))
  );
}

export function classifyStudentAlertStage(alert: RedAlert): StudentProtocolStage {
  if (alert.status === 'resolvido') return 'concluidos';
  if (hasSupportReply(alert)) return 'respondidos';
  if (alert.status === 'em_acolhimento') return 'em_atendimento';
  return 'em_espera';
}

export function getAlertThreadMessages(alert: RedAlert): AlertMessage[] {
  if (Array.isArray(alert.messages) && alert.messages.length > 0) {
    return alert.messages;
  }
  if (alert.managementNote?.trim()) {
    return [
      {
        id: `legacy_${alert.id}`,
        senderRole: 'support',
        senderName: 'Rede de Apoio Escolar',
        body: alert.managementNote.trim(),
        createdAt: alert.updatedAt || alert.createdAt,
      },
    ];
  }
  return [];
}

export function formatDateTimePt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STAGE_BADGES: Record<
  StudentProtocolStage,
  { label: string; cls: string; groupTitle: string; groupCls: string }
> = {
  em_espera: {
    label: 'Em espera',
    cls: 'border-[#E6B3BA] bg-[#FDF2F4] text-[#8B1E2B]',
    groupTitle: 'Em espera de atendimento',
    groupCls: 'border-[#E6B3BA] bg-[#FDF2F4] text-[#8B1E2B]',
  },
  em_atendimento: {
    label: 'Em atendimento',
    cls: 'border-[#E9CFA0] bg-[#FDF8EE] text-[#7C4A15]',
    groupTitle: 'Em atendimento pela equipe',
    groupCls: 'border-[#E9CFA0] bg-[#FDF8EE] text-[#7C4A15]',
  },
  respondidos: {
    label: 'Respondido',
    cls: 'border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]',
    groupTitle: 'Respondidos pela Rede de Apoio',
    groupCls: 'border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]',
  },
  concluidos: {
    label: 'Concluído',
    cls: 'border-[#D8BFC4] bg-[#FBF3F4] text-[#6B1D2F]',
    groupTitle: 'Concluídos',
    groupCls: 'border-[#D8BFC4] bg-[#FBF3F4] text-[#6B1D2F]',
  },
};

interface StudentAlertFormProps {
  onCreated: (alert: RedAlert) => void;
  onCancel?: () => void;
}

export function StudentAlertForm({ onCreated, onCancel }: StudentAlertFormProps) {
  const [category, setCategory] = useState<AlertCategory>('exclusao_bullying');
  const [location, setLocation] = useState<string>(ALERT_LOCATIONS[0]);
  const [incidentDate, setIncidentDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ alert: RedAlert }>('/api/alerts', {
        method: 'POST',
        body: JSON.stringify({ category, location, incidentDate, description }),
      });
      setDescription('');
      setSubmitSuccess(
        `Protocolo ${res.alert.protocol} enviado com sigilo para a Rede de Apoio.`
      );
      onCreated(res.alert);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao enviar relato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="nr-view-enter space-y-4 rounded-2xl border border-[#E6B3BA] bg-white/95 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F3E9E5] pb-3">
        <div className="flex items-start gap-2.5 text-xs text-[#5A343E]">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#9B1C1C]" />
          <span>
            Escreva com tranquilidade. Seu relato chega com sigilo exclusivo à Rede de Apoio
            Escolar e você acompanha o retorno pelo seu protocolo.
          </span>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-[#6E5057] hover:text-[#6B1D2F]"
          >
            Fechar
          </button>
        )}
      </div>

      <div>
        <label htmlFor="alert-category" className="mb-1 block text-xs font-semibold text-[#5A343E]">
          Situação
        </label>
        <select
          id="alert-category"
          value={category}
          onChange={(e) => setCategory(e.target.value as AlertCategory)}
          className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
        >
          {ALERT_CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="alert-location" className="mb-1 block text-xs font-semibold text-[#5A343E]">
            Local
          </label>
          <select
            id="alert-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs font-medium text-[#2B141A]"
          >
            {ALERT_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="alert-date" className="mb-1 block text-xs font-semibold text-[#5A343E]">
            Data
          </label>
          <input
            id="alert-date"
            type="date"
            value={incidentDate}
            onChange={(e) => setIncidentDate(e.target.value)}
            className="tabular-nums w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs font-medium text-[#2B141A]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="alert-description" className="mb-1 block text-xs font-semibold text-[#5A343E]">
          Relato
        </label>
        <textarea
          id="alert-description"
          rows={4}
          required
          minLength={10}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Escreva o que aconteceu..."
          className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
        />
      </div>

      {submitError && (
        <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
          {submitError}
        </p>
      )}
      {submitSuccess && (
        <p className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2 text-xs font-medium text-[#1F4A3A]">
          {submitSuccess}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B1C1C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:opacity-60"
      >
        <Send className="h-4 w-4" />
        <span>{submitting ? 'Enviando...' : 'Enviar para a Rede de Apoio'}</span>
      </button>
    </form>
  );
}

interface StudentProtocolsSectionProps {
  alerts: RedAlert[];
  onAlertUpdated: (updated: RedAlert) => void;
  title?: string;
  allowReply?: boolean;
  onOpenSupportChannel?: () => void;
}

export function StudentProtocolsSection({
  alerts,
  onAlertUpdated,
  title = 'Meus Protocolos',
  allowReply = true,
  onOpenSupportChannel,
}: StudentProtocolsSectionProps) {
  const [filter, setFilter] = useState<StudentProtocolFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [replyErrorById, setReplyErrorById] = useState<Record<string, string>>({});

  const grouped = useMemo(() => {
    const em_espera: RedAlert[] = [];
    const em_atendimento: RedAlert[] = [];
    const respondidos: RedAlert[] = [];
    const concluidos: RedAlert[] = [];

    for (const a of alerts) {
      const stage = classifyStudentAlertStage(a);
      if (stage === 'em_espera') em_espera.push(a);
      else if (stage === 'em_atendimento') em_atendimento.push(a);
      else if (stage === 'respondidos') respondidos.push(a);
      else concluidos.push(a);
    }

    return { em_espera, em_atendimento, respondidos, concluidos };
  }, [alerts]);

  if (alerts.length === 0) return null;

  const categoryLabel = (id: AlertCategory) =>
    ALERT_CATEGORIES.find((c) => c.id === id)?.label || id;

  const handleSendThreadMessage = async (alertId: string) => {
    const body = (replyDrafts[alertId] || '').trim();
    if (body.length < 2) {
      setReplyErrorById((prev) => ({
        ...prev,
        [alertId]: 'Escreva pelo menos 2 caracteres para enviar.',
      }));
      return;
    }
    setSendingReplyId(alertId);
    setReplyErrorById((prev) => ({ ...prev, [alertId]: '' }));
    try {
      const res = await apiRequest<{ alert: RedAlert }>(
        `/api/alerts/${encodeURIComponent(alertId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body }),
        }
      );
      onAlertUpdated(res.alert);
      setReplyDrafts((prev) => ({ ...prev, [alertId]: '' }));
    } catch (err) {
      setReplyErrorById((prev) => ({
        ...prev,
        [alertId]: err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.',
      }));
    } finally {
      setSendingReplyId(null);
    }
  };

  const renderCard = (alert: RedAlert) => {
    const stage = classifyStudentAlertStage(alert);
    const badge = STAGE_BADGES[stage];
    const thread = getAlertThreadMessages(alert);
    const isResolved = stage === 'concluidos';
    const stepIndex =
      stage === 'concluidos' ? 4 : stage === 'respondidos' ? 3 : stage === 'em_atendimento' ? 2 : 1;

    return (
      <article
        key={alert.id}
        className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F3E9E5] pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5057]">
              <span className="font-mono font-semibold text-[#2B141A]">{alert.protocol}</span>
              <span>·</span>
              <span>{alert.location}</span>
              <span>·</span>
              <span className="tabular-nums">
                {new Date(alert.incidentDate + 'T12:00:00').toLocaleDateString('pt-BR')}
              </span>
            </div>
            <h3 className="font-display mt-1 text-base font-bold text-[#2B141A]">
              {categoryLabel(alert.category)}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#6E5057]">
              Enviado em {formatDateTimePt(alert.createdAt)}
            </p>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${badge.cls}`}
          >
            {badge.label}
          </span>
        </div>

        {/* Barra de etapas: Em espera | Em atendimento | Respondido | Concluído */}
        <div
          aria-label="Etapas do protocolo"
          className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-2 text-[11px] sm:grid-cols-4"
        >
          <div className="flex items-center gap-1 font-semibold text-[#8B1E2B]">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Em espera</span>
          </div>
          <div
            className={`flex items-center gap-1 font-semibold ${
              stepIndex >= 2 ? 'text-[#7C4A15]' : 'text-[#9D7F85]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Em atendimento</span>
          </div>
          <div
            className={`flex items-center gap-1 font-semibold ${
              stepIndex >= 3 ? 'text-[#1F4A3A]' : 'text-[#9D7F85]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Respondido</span>
          </div>
          <div
            className={`flex items-center gap-1 font-semibold ${
              stepIndex >= 4 ? 'text-[#6B1D2F]' : 'text-[#9D7F85]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Concluído</span>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-3.5">
          <p className="text-[11px] font-semibold text-[#6B1D2F]">Seu relato</p>
          <p className="mt-1 text-sm leading-relaxed text-[#2B141A]">{alert.description}</p>
        </div>

        <div className="mt-3 space-y-2">
          {thread.length > 0 ? (
            <div className="space-y-2">
              {thread.map((msg) => {
                const fromSupport = msg.senderRole === 'support';
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 text-xs ${
                      fromSupport
                        ? 'border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]'
                        : 'border-[#E8D8D3] bg-white text-[#2B141A]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {fromSupport ? 'Rede de Apoio Escolar' : 'Você'}
                      </span>
                      <span className="tabular-nums text-[11px] opacity-75">
                        {formatDateTimePt(msg.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#2B141A]">{msg.body}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[#E9CFA0]/70 bg-[#FDF8EE] px-3.5 py-2.5 text-xs text-[#7C4A15]">
              <Clock className="h-4 w-4 shrink-0" />
              <span>
                {stage === 'em_atendimento'
                  ? 'Sua solicitação já está em atendimento pela equipe da Rede de Apoio.'
                  : 'Protocolo registrado com sigilo e em espera de atendimento.'}
              </span>
            </div>
          )}

          {allowReply && !isResolved && (
            <div className="pt-1">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={replyDrafts[alert.id] || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReplyDrafts((prev) => ({ ...prev, [alert.id]: val }));
                    if (replyErrorById[alert.id]) {
                      setReplyErrorById((prev) => ({ ...prev, [alert.id]: '' }));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSendThreadMessage(alert.id);
                    }
                  }}
                  placeholder="Responder ou complementar este protocolo..."
                  aria-label={`Responder no protocolo ${alert.protocol}`}
                  className="flex-1 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sendingReplyId === alert.id}
                  onClick={() => handleSendThreadMessage(alert.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60 whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sendingReplyId === alert.id ? 'Enviando...' : 'Enviar'}</span>
                </button>
              </div>
              {replyErrorById[alert.id] && (
                <p className="mt-1 text-[11px] text-[#8B1E2B]">{replyErrorById[alert.id]}</p>
              )}
            </div>
          )}

          {!allowReply && onOpenSupportChannel && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onOpenSupportChannel}
                className="text-xs font-semibold text-[#6B1D2F] hover:underline"
              >
                Responder no canal de apoio
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  const stagesOrder: StudentProtocolStage[] = [
    'respondidos',
    'em_atendimento',
    'em_espera',
    'concluidos',
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-[#2B141A]">
          {title} ({alerts.length})
        </h2>
        {filter !== 'all' && (
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="text-xs font-semibold text-[#6B1D2F] hover:underline"
          >
            Mostrar todos
          </button>
        )}
      </div>

      {/* 4 cartões de status clicáveis: Em espera, Em atendimento, Respondidos, Concluídos */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'em_espera' ? 'all' : 'em_espera'))}
          className={`rounded-2xl border p-3 text-left transition-colors ${
            filter === 'em_espera'
              ? 'border-[#9B1C1C] bg-[#FDF2F4] ring-2 ring-[#9B1C1C]/15'
              : 'border-[#E6B3BA] bg-white/95 hover:bg-[#FDF2F4]/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#8B1E2B]">Em espera</p>
          <p className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#8B1E2B]">
            {grouped.em_espera.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((f) => (f === 'em_atendimento' ? 'all' : 'em_atendimento'))
          }
          className={`rounded-2xl border p-3 text-left transition-colors ${
            filter === 'em_atendimento'
              ? 'border-[#B7791F] bg-[#FDF8EE] ring-2 ring-[#B7791F]/15'
              : 'border-[#E9CFA0] bg-white/95 hover:bg-[#FDF8EE]/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#7C4A15]">Em atendimento</p>
          <p className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#7C4A15]">
            {grouped.em_atendimento.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'respondidos' ? 'all' : 'respondidos'))}
          className={`rounded-2xl border p-3 text-left transition-colors ${
            filter === 'respondidos'
              ? 'border-[#2F6B55] bg-[#F2F8F5] ring-2 ring-[#2F6B55]/15'
              : 'border-[#A7CFC0] bg-white/95 hover:bg-[#F2F8F5]/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#1F4A3A]">Respondidos</p>
          <p className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#1F4A3A]">
            {grouped.respondidos.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'concluidos' ? 'all' : 'concluidos'))}
          className={`rounded-2xl border p-3 text-left transition-colors ${
            filter === 'concluidos'
              ? 'border-[#6B1D2F] bg-[#FBF3F4] ring-2 ring-[#6B1D2F]/15'
              : 'border-[#D8BFC4] bg-white/95 hover:bg-[#FBF3F4]/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#6B1D2F]">Concluídos</p>
          <p className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#6B1D2F]">
            {grouped.concluidos.length}
          </p>
        </button>
      </div>

      {/* Lista agrupada por estágio */}
      {filter === 'all' ? (
        <div className="space-y-5">
          {stagesOrder.map((stage) => {
            const list = grouped[stage];
            if (list.length === 0) return null;
            const meta = STAGE_BADGES[stage];
            return (
              <div key={stage} className="space-y-2.5">
                <div
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-bold ${meta.groupCls}`}
                >
                  <span>{meta.groupTitle}</span>
                  <span className="tabular-nums rounded-md bg-white px-2 py-0.5">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-3">{list.map(renderCard)}</div>
              </div>
            );
          })}
        </div>
      ) : grouped[filter].length === 0 ? (
        <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-6 text-center text-xs text-[#6E5057]">
          Nenhum protocolo nesta categoria.
        </div>
      ) : (
        <div className="space-y-3">{grouped[filter].map(renderCard)}</div>
      )}
    </section>
  );
}
