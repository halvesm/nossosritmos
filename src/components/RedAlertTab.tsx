import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  ALERT_CATEGORIES,
  ALERT_LOCATIONS,
  ALERT_STATUS_META,
} from '../constants/schoolData.ts';
import { SUPPORT_LEAD_NAME } from '../constants/staff2026.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  AlertCategory,
  AlertMessage,
  AlertStatus,
  RedAlert,
  SupportConfig,
  UserProfile,
} from '../types.ts';
import { OccurrenceCalendar } from './OccurrenceCalendar.tsx';

interface RedAlertTabProps {
  user: UserProfile;
}

type StudentProtocolFilter = 'all' | 'respondidos' | 'em_espera' | 'concluidos';

function hasSupportReply(alert: RedAlert): boolean {
  return (
    Boolean(alert.managementNote?.trim()) ||
    (Array.isArray(alert.messages) &&
      alert.messages.some((m) => m.senderRole === 'support'))
  );
}

function getAlertThreadMessages(alert: RedAlert): AlertMessage[] {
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

function formatDateTimePt(iso: string): string {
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

export function RedAlertTab({ user }: RedAlertTabProps) {
  const isMilca = Boolean(user.isSupportCoordinator);
  const isStudent = user.role === 'student';
  const [studentSubTab, setStudentSubTab] = useState<'form' | 'inbox'>('form');
  const [mgmtSubTab, setMgmtSubTab] = useState<'inbox' | 'calendar' | 'config'>('inbox');
  const [focusProtocol, setFocusProtocol] = useState<string>('');

  const [alerts, setAlerts] = useState<RedAlert[]>([]);
  const [supportConfig, setSupportConfig] = useState<SupportConfig>({
    supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
    supportEmail: '',
  });
  const [supportEmailDraft, setSupportEmailDraft] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<AlertStatus | 'all'>('all');
  const [studentFilter, setStudentFilter] = useState<StudentProtocolFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [category, setCategory] = useState<AlertCategory>('exclusao_bullying');
  const [location, setLocation] = useState<string>(ALERT_LOCATIONS[0]);
  const [incidentDate, setIncidentDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<AlertStatus>('em_acolhimento');
  const [draftNote, setDraftNote] = useState('');
  const [updatingAlert, setUpdatingAlert] = useState(false);

  // Follow-up message drafts per protocol (for student direct communication)
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [replyErrorById, setReplyErrorById] = useState<Record<string, string>>({});

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        alerts: RedAlert[];
        supportConfig?: SupportConfig;
      }>('/api/alerts');
      setAlerts(res.alerts || []);
      if (res.supportConfig && isMilca) {
        setSupportConfig(res.supportConfig);
        setSupportEmailDraft(res.supportConfig.supportEmail || '');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const handleSaveSupportEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMilca) return;
    setSavingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await apiRequest<{ supportConfig: SupportConfig }>('/api/support-config', {
        method: 'PUT',
        body: JSON.stringify({
          supportName: supportConfig.supportName,
          supportEmail: supportEmailDraft,
        }),
      });
      setSupportConfig(res.supportConfig);
      setEmailFeedback(`E-mail salvo: ${res.supportConfig.supportEmail}`);
    } catch (err) {
      setEmailFeedback(err instanceof Error ? err.message : 'Erro ao salvar e-mail.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSubmitAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ alert: RedAlert }>('/api/alerts', {
        method: 'POST',
        body: JSON.stringify({ category, location, incidentDate, description }),
      });
      setAlerts((prev) => [res.alert, ...prev]);
      setDescription('');
      setSubmitSuccess(
        `Protocolo ${res.alert.protocol} enviado com sigilo. Acompanhe o atendimento aqui no menu Alerta Vermelho.`
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao enviar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveResponse = async (alertId: string) => {
    setUpdatingAlert(true);
    try {
      const res = await apiRequest<{ alert: RedAlert }>(
        `/api/alerts/${encodeURIComponent(alertId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: draftStatus, managementNote: draftNote }),
        }
      );
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert : a)));
      setEditingId(null);
    } finally {
      setUpdatingAlert(false);
    }
  };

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
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert : a)));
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

  const handleCopyMessage = async (alert: RedAlert) => {
    try {
      await navigator.clipboard.writeText(alert.formattedSupportMessage);
      setCopiedId(alert.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore
    }
  };

  const counts = useMemo(
    () => ({
      total: alerts.length,
      recebido: alerts.filter((a) => a.status === 'recebido').length,
      em_acolhimento: alerts.filter((a) => a.status === 'em_acolhimento').length,
      resolvido: alerts.filter((a) => a.status === 'resolvido').length,
    }),
    [alerts]
  );

  // Student-oriented grouping: answered vs awaiting attendance vs concluded
  const studentGroups = useMemo(() => {
    const respondidos = alerts.filter(
      (a) => hasSupportReply(a) || a.status === 'resolvido'
    );
    const emEspera = alerts.filter(
      (a) => !hasSupportReply(a) && a.status !== 'resolvido'
    );
    const concluidos = alerts.filter((a) => a.status === 'resolvido');
    return {
      total: alerts.length,
      respondidos,
      emEspera,
      concluidos,
    };
  }, [alerts]);

  const filteredAlerts = useMemo(
    () => (statusFilter === 'all' ? alerts : alerts.filter((a) => a.status === statusFilter)),
    [alerts, statusFilter]
  );

  const categoryLabel = (id: AlertCategory) =>
    ALERT_CATEGORIES.find((c) => c.id === id)?.label || id;

  const renderStudentProtocolCard = (alert: RedAlert) => {
    const answered = hasSupportReply(alert);
    const thread = getAlertThreadMessages(alert);
    const isResolved = alert.status === 'resolvido';
    const isInCare = alert.status === 'em_acolhimento';

    const stageBadge = isResolved
      ? {
          label: 'Respondido · Concluído',
          cls: 'border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]',
        }
      : answered
        ? {
            label: 'Respondido · Em acompanhamento',
            cls: 'border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]',
          }
        : isInCare
          ? {
              label: 'Em análise · Aguardando retorno',
              cls: 'border-[#E9CFA0] bg-[#FDF8EE] text-[#7C4A15]',
            }
          : {
              label: 'Enviado · Em espera de atendimento',
              cls: 'border-[#E6B3BA] bg-[#FDF2F4] text-[#8B1E2B]',
            };

    const stepIndex = isResolved || answered ? 3 : isInCare ? 2 : 1;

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
                Ocorrido em{' '}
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
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${stageBadge.cls}`}
          >
            {stageBadge.label}
          </span>
        </div>

        {/* Barra de etapas do atendimento */}
        <div
          aria-label="Etapas do protocolo"
          className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-2 text-[11px]"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[#1F4A3A]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2F6B55]" />
            <span className="truncate">1. Enviado</span>
          </div>
          <div
            className={`flex items-center gap-1.5 font-semibold ${
              stepIndex >= 2 ? 'text-[#7C4A15]' : 'text-[#9D7F85]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">2. Em espera / Análise</span>
          </div>
          <div
            className={`flex items-center gap-1.5 font-semibold ${
              stepIndex >= 3 ? 'text-[#1F4A3A]' : 'text-[#9D7F85]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {isResolved ? '3. Concluído' : '3. Respondido'}
            </span>
          </div>
        </div>

        {/* Relato inicial */}
        <div className="mt-3 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-3.5">
          <p className="text-[11px] font-semibold text-[#6B1D2F]">Seu relato inicial</p>
          <p className="mt-1 text-sm leading-relaxed text-[#2B141A]">{alert.description}</p>
        </div>

        {/* Canal de conversa / retornos */}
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
                Seu protocolo foi enviado com sigilo e está em espera de atendimento pela
                equipe responsável.
              </span>
            </div>
          )}

          {/* Responder / complementar diretamente no Alerta Vermelho */}
          {!isResolved && (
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
                  placeholder="Enviar complemento ou responder à Rede de Apoio..."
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
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E8D8D3] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
            {isMilca ? 'Rede de Apoio' : 'Alerta Vermelho'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6E5057]">
            {isMilca
              ? `Painel exclusivo de acolhimento · ${SUPPORT_LEAD_NAME}`
              : 'Porta de comunicação direta e confidencial com a Rede de Apoio Escolar'}
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-1 text-xs font-semibold text-[#8B1E2B]">
          <Lock className="h-3.5 w-3.5 text-[#9B1C1C]" />
          <span>Canal Sigiloso</span>
        </div>
      </div>

      {/* Sub-tabs */}
      {isStudent && (
        <div
          role="tablist"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white/95 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studentSubTab === 'form'}
            onClick={() => setStudentSubTab('form')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              studentSubTab === 'form'
                ? 'bg-[#9B1C1C] text-white'
                : 'text-[#5A343E] hover:bg-[#FDF2F4]'
            }`}
          >
            Enviar Alerta
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studentSubTab === 'inbox'}
            onClick={() => setStudentSubTab('inbox')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              studentSubTab === 'inbox'
                ? 'bg-[#9B1C1C] text-white'
                : 'text-[#5A343E] hover:bg-[#FDF2F4]'
            }`}
          >
            Meus Protocolos ({alerts.length})
          </button>
        </div>
      )}

      {isMilca && (
        <div
          role="tablist"
          className="grid grid-cols-1 gap-1.5 rounded-2xl border border-[#E8D8D3] bg-white/95 p-1.5 sm:grid-cols-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'inbox'}
            onClick={() => {
              setMgmtSubTab('inbox');
              setFocusProtocol('');
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              mgmtSubTab === 'inbox'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4]'
            }`}
          >
            Desabafos ({alerts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'calendar'}
            onClick={() => setMgmtSubTab('calendar')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              mgmtSubTab === 'calendar'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4]'
            }`}
          >
            Calendário de Ocorrências
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'config'}
            onClick={() => setMgmtSubTab('config')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              mgmtSubTab === 'config'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4]'
            }`}
          >
            E-mail de Recebimento
          </button>
        </div>
      )}

      {isMilca && mgmtSubTab === 'calendar' && (
        <OccurrenceCalendar
          allowTurmaFilter
          onSelectProtocol={(protocol) => {
            setStatusFilter('all');
            setFocusProtocol(protocol);
            setMgmtSubTab('inbox');
          }}
        />
      )}

      {/* Milca Email Config (visible strictly to Support Coordinator) */}
      {isMilca && mgmtSubTab === 'config' && (
        <section className="rounded-2xl border border-[#C4838A] bg-white/95 p-5 sm:p-6">
          <p className="mb-3 text-xs text-[#6E5057]">
            Este endereço é confidencial e usado apenas internamente para notificações de novos
            protocolos. Ele não é exibido aos estudantes nem a outros usuários.
          </p>
          <form
            onSubmit={handleSaveSupportEmail}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <input
              type="email"
              value={supportEmailDraft}
              onChange={(e) => setSupportEmailDraft(e.target.value)}
              placeholder="E-mail da Coordenadora..."
              aria-label="E-mail de recebimento"
              className="flex-1 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingEmail}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6B1D2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#521523]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{savingEmail ? 'Salvando...' : 'Salvar e-mail'}</span>
            </button>
          </form>
          {emailFeedback && (
            <p className="mt-2 text-xs font-semibold text-[#6B1D2F]">{emailFeedback}</p>
          )}
        </section>
      )}

      {/* Milca KPIs */}
      {isMilca && mgmtSubTab === 'inbox' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-4">
            <p className="text-xs text-[#6E5057]">Total</p>
            <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#2B141A]">
              {counts.total}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] p-4">
            <p className="text-xs text-[#8B1E2B]">Recebidos</p>
            <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#8B1E2B]">
              {counts.recebido}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E9CFA0] bg-[#FDF8EE] p-4">
            <p className="text-xs text-[#7C4A15]">Em acolhimento</p>
            <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#7C4A15]">
              {counts.em_acolhimento}
            </p>
          </div>
          <div className="rounded-2xl border border-[#A7CFC0] bg-[#F2F8F5] p-4">
            <p className="text-xs text-[#1F4A3A]">Resolvidos</p>
            <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#1F4A3A]">
              {counts.resolvido}
            </p>
          </div>
        </div>
      )}

      {/* Student Report Form */}
      {isStudent && studentSubTab === 'form' && (
        <form
          onSubmit={handleSubmitAlert}
          className="space-y-4 rounded-2xl border border-[#E6B3BA] bg-white/95 p-5 sm:p-6"
        >
          <div className="flex items-start gap-2.5 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-3 text-xs text-[#5A343E]">
            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#6B1D2F]" />
            <span>
              Este é o canal oficial de escuta e apoio. Seu relato chega apenas à coordenação de
              acolhimento e todas as respostas ficam registradas em{' '}
              <strong className="text-[#2B141A]">Meus Protocolos</strong>.
            </span>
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2 text-xs font-medium text-[#1F4A3A]">
              <span>{submitSuccess}</span>
              <button
                type="button"
                onClick={() => setStudentSubTab('inbox')}
                className="font-bold underline"
              >
                Ver protocolos
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B1C1C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Enviando...' : 'Enviar Alerta Vermelho'}</span>
          </button>
        </form>
      )}

      {/* Student Protocols History (Grouped & Clear Status) */}
      {isStudent && studentSubTab === 'inbox' && (
        <div className="space-y-5">
          {/* Resumo visual clicável por estágio */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setStudentFilter('all')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                studentFilter === 'all'
                  ? 'border-[#6B1D2F] bg-[#FBF3F4]'
                  : 'border-[#E8D8D3] bg-white/95 hover:border-[#C4838A]'
              }`}
            >
              <p className="text-[11px] font-semibold text-[#6E5057]">Total enviados</p>
              <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#2B141A]">
                {studentGroups.total}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilter('respondidos')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                studentFilter === 'respondidos'
                  ? 'border-[#2F6B55] bg-[#F2F8F5]'
                  : 'border-[#A7CFC0] bg-white/95 hover:bg-[#F2F8F5]/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-[#1F4A3A]">Já respondidos</p>
              <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#1F4A3A]">
                {studentGroups.respondidos.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilter('em_espera')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                studentFilter === 'em_espera'
                  ? 'border-[#B7791F] bg-[#FDF8EE]'
                  : 'border-[#E9CFA0] bg-white/95 hover:bg-[#FDF8EE]/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-[#7C4A15]">Em espera</p>
              <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#7C4A15]">
                {studentGroups.emEspera.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilter('concluidos')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                studentFilter === 'concluidos'
                  ? 'border-[#6B1D2F] bg-[#FBF3F4]'
                  : 'border-[#E8D8D3] bg-white/95 hover:border-[#C4838A]'
              }`}
            >
              <p className="text-[11px] font-semibold text-[#5A343E]">Concluídos</p>
              <p className="font-display tabular-nums mt-0.5 text-2xl font-bold text-[#6B1D2F]">
                {studentGroups.concluidos.length}
              </p>
            </button>
          </div>

          {loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-[#E8D8D3]/50" />
          ) : alerts.length === 0 ? (
            <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-[#6B1D2F]" />
              <p className="text-xs text-[#6E5057]">Você ainda não enviou nenhum protocolo.</p>
            </div>
          ) : studentFilter === 'all' ? (
            <div className="space-y-6">
              {/* Grupo 1: Já respondidos pela Rede de Apoio */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#1F4A3A]" />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#1F4A3A]">
                      Já respondidos e em acompanhamento
                    </h2>
                  </div>
                  <span className="tabular-nums rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#1F4A3A]">
                    {studentGroups.respondidos.length}
                  </span>
                </div>
                {studentGroups.respondidos.length > 0 ? (
                  <div className="space-y-3">
                    {studentGroups.respondidos.map(renderStudentProtocolCard)}
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#E8D8D3] bg-white/80 px-4 py-3 text-xs text-[#6E5057]">
                    Nenhum protocolo respondido ainda.
                  </p>
                )}
              </section>

              {/* Grupo 2: Enviados e em espera de atendimento */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E9CFA0] bg-[#FDF8EE] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#7C4A15]" />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#7C4A15]">
                      Enviados · Em espera de atendimento
                    </h2>
                  </div>
                  <span className="tabular-nums rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#7C4A15]">
                    {studentGroups.emEspera.length}
                  </span>
                </div>
                {studentGroups.emEspera.length > 0 ? (
                  <div className="space-y-3">
                    {studentGroups.emEspera.map(renderStudentProtocolCard)}
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#E8D8D3] bg-white/80 px-4 py-3 text-xs text-[#6E5057]">
                    Todos os seus protocolos enviados já receberam retorno.
                  </p>
                )}
              </section>
            </div>
          ) : (
            (() => {
              const list =
                studentFilter === 'respondidos'
                  ? studentGroups.respondidos
                  : studentFilter === 'em_espera'
                    ? studentGroups.emEspera
                    : studentGroups.concluidos;
              return list.length === 0 ? (
                <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center text-xs text-[#6E5057]">
                  Nenhum protocolo neste filtro.
                </div>
              ) : (
                <div className="space-y-3">{list.map(renderStudentProtocolCard)}</div>
              );
            })()
          )}
        </div>
      )}

      {/* Milca Coordinator Inbox */}
      {isMilca && mgmtSubTab === 'inbox' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8D8D3] bg-white/95 p-4">
            <h2 className="font-display text-base font-bold text-[#2B141A]">
              Alertas recebidos
            </h2>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'recebido', label: 'Recebidos' },
                  { id: 'em_acolhimento', label: 'Acolhimento' },
                  { id: 'resolvido', label: 'Resolvidos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    statusFilter === tab.id
                      ? 'bg-[#6B1D2F] text-white'
                      : 'bg-[#FBF8F6] text-[#6E5057]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-[#E8D8D3]/50" />
          ) : filteredAlerts.length === 0 ? (
            <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-[#6B1D2F]" />
              <p className="text-xs text-[#6E5057]">Nenhum relato.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => {
                const statusMeta = ALERT_STATUS_META[alert.status];
                const isEditing = editingId === alert.id;
                const thread = getAlertThreadMessages(alert);
                const mailtoHref = `mailto:${encodeURIComponent(
                  supportConfig.supportEmail || alert.supportTargetEmail || ''
                )}?subject=${encodeURIComponent(
                  `[Alerta Vermelho · ${alert.reporterTurma}] ${alert.reporterName}`
                )}&body=${encodeURIComponent(alert.formattedSupportMessage || alert.description)}`;

                return (
                  <article
                    key={alert.id}
                    className={`rounded-2xl border bg-white/95 p-5 ${
                      focusProtocol === alert.protocol
                        ? 'border-[#6B1D2F] ring-2 ring-[#6B1D2F]/20'
                        : 'border-[#E8D8D3]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F3E9E5] pb-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5057]">
                          <span className="font-mono font-semibold text-[#2B141A]">
                            {alert.protocol}
                          </span>
                          <span>·</span>
                          <span>{alert.location}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {new Date(alert.incidentDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <h3 className="font-display mt-0.5 text-base font-bold text-[#2B141A]">
                          {categoryLabel(alert.category)}
                        </h3>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.bgClass} ${statusMeta.borderClass} ${statusMeta.textClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#45272F]">
                      {alert.description}
                    </p>

                    <div className="mt-3 grid grid-cols-1 gap-1 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-3 text-xs text-[#5A343E] sm:grid-cols-2">
                      <div>
                        Aluno: <strong className="text-[#2B141A]">{alert.reporterName}</strong>
                      </div>
                      <div>
                        E-mail: <strong className="text-[#2B141A]">{alert.reporterEmail}</strong>
                      </div>
                      <div>
                        Turma: <strong className="text-[#2B141A]">{alert.reporterTurma}</strong>
                      </div>
                      <div>
                        DT: <strong className="text-[#2B141A]">{alert.directorName}</strong>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] text-[#6E5057]">
                        {alert.emailDeliveryNote || `E-mail: ${alert.supportTargetEmail}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(alert)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E8D8D3] px-2.5 py-1 text-[11px] font-semibold text-[#5A343E]"
                        >
                          {copiedId === alert.id ? (
                            <Check className="h-3 w-3 text-[#1F4A3A]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === alert.id ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        {(supportConfig.supportEmail || alert.supportTargetEmail) && (
                          <a
                            href={mailtoHref}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C4838A] px-2.5 py-1 text-[11px] font-semibold text-[#6B1D2F]"
                          >
                            <Mail className="h-3 w-3" />
                            <span>E-mail</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Histórico de mensagens do protocolo */}
                    {thread.length > 0 && !isEditing && (
                      <div className="mt-3 space-y-2">
                        {thread.map((msg) => {
                          const fromSupport = msg.senderRole === 'support';
                          return (
                            <div
                              key={msg.id}
                              className={`rounded-xl border p-3 text-xs ${
                                fromSupport
                                  ? 'border-[#A7CFC0] bg-[#F2F8F5]'
                                  : 'border-[#E8D8D3] bg-[#FBF8F6]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`font-semibold ${
                                    fromSupport ? 'text-[#1F4A3A]' : 'text-[#6B1D2F]'
                                  }`}
                                >
                                  {fromSupport ? 'Retorno da Rede de Apoio' : alert.reporterName}
                                </span>
                                <span className="tabular-nums text-[11px] text-[#6E5057]">
                                  {formatDateTimePt(msg.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-[#2B141A]">{msg.body}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-3 border-t border-[#F3E9E5] pt-3">
                      {!isEditing ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(alert.id);
                            setDraftStatus(alert.status);
                            setDraftNote(alert.managementNote || '');
                          }}
                          className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                        >
                          Responder / atualizar status
                        </button>
                      ) : (
                        <div className="space-y-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3">
                          <select
                            value={draftStatus}
                            onChange={(e) => setDraftStatus(e.target.value as AlertStatus)}
                            className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#2B141A]"
                          >
                            <option value="recebido">Recebido</option>
                            <option value="em_acolhimento">Em Acolhimento</option>
                            <option value="resolvido">Resolvido</option>
                          </select>
                          <textarea
                            rows={2}
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="Retorno para o estudante..."
                            className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs text-[#2B141A]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#6E5057]"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={updatingAlert}
                              onClick={() => handleSaveResponse(alert.id)}
                              className="rounded-lg bg-[#6B1D2F] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              {updatingAlert ? 'Salvando...' : 'Salvar'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
