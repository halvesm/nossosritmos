import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  HeartHandshake,
  Lock,
  Mail,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  ALERT_CATEGORIES,
  ALERT_LOCATIONS,
  ALERT_STATUS_META,
} from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  AlertCategory,
  AlertStatus,
  RedAlert,
  SupportConfig,
  TurmaAlertSummary,
  UserProfile,
} from '../types.ts';

interface RedAlertTabProps {
  user: UserProfile;
}

export function RedAlertTab({ user }: RedAlertTabProps) {
  const [studentSubTab, setStudentSubTab] = useState<'form' | 'inbox'>('form');
  const [mgmtSubTab, setMgmtSubTab] = useState<'inbox' | 'config'>('inbox');

  const [alerts, setAlerts] = useState<RedAlert[]>([]);
  const [turmaSummaries, setTurmaSummaries] = useState<TurmaAlertSummary[]>([]);
  const [supportConfig, setSupportConfig] = useState<SupportConfig>({
    supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
    supportEmail: '',
  });
  const [supportEmailDraft, setSupportEmailDraft] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<AlertStatus | 'all'>('all');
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

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        alerts: RedAlert[];
        supportConfig?: SupportConfig;
        turmaSummaries?: TurmaAlertSummary[];
      }>('/api/alerts');
      setAlerts(res.alerts);
      if (res.supportConfig) {
        setSupportConfig(res.supportConfig);
        setSupportEmailDraft(res.supportConfig.supportEmail || '');
      }
      if (res.turmaSummaries) {
        setTurmaSummaries(res.turmaSummaries);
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
    setSavingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await apiRequest<{ supportConfig: SupportConfig }>(
        '/api/support-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            supportName: supportConfig.supportName,
            supportEmail: supportEmailDraft,
          }),
        }
      );
      setSupportConfig(res.supportConfig);
      setEmailFeedback(
        res.supportConfig.supportEmail
          ? `E-mail de acolhimento salvo (${res.supportConfig.supportEmail}).`
          : 'E-mail removido.'
      );
    } catch (err) {
      setEmailFeedback(
        err instanceof Error ? err.message : 'Não foi possível salvar o e-mail.'
      );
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
        body: JSON.stringify({
          category,
          location,
          incidentDate,
          description,
        }),
      });
      setAlerts((prev) => [res.alert, ...prev]);
      setDescription('');
      setSubmitSuccess(
        `Alerta Vermelho registrado (${res.alert.protocol}) e encaminhado com sigilo para a Rede de Apoio Escolar.`
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Erro ao enviar relato.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startStaffEdit = (alert: RedAlert) => {
    setEditingId(alert.id);
    setDraftStatus(alert.status);
    setDraftNote(alert.managementNote || '');
  };

  const handleSaveStaffResponse = async (alertId: string) => {
    setUpdatingAlert(true);
    try {
      const res = await apiRequest<{ alert: RedAlert }>(
        `/api/alerts/${encodeURIComponent(alertId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: draftStatus,
            managementNote: draftNote,
          }),
        }
      );
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? res.alert : a))
      );
      setEditingId(null);
    } finally {
      setUpdatingAlert(false);
    }
  };

  const handleCopyMessage = async (alert: RedAlert) => {
    try {
      await navigator.clipboard.writeText(alert.formattedSupportMessage);
      setCopiedId(alert.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const counts = useMemo(() => {
    return {
      total: alerts.length,
      recebido: alerts.filter((a) => a.status === 'recebido').length,
      em_acolhimento: alerts.filter((a) => a.status === 'em_acolhimento').length,
      resolvido: alerts.filter((a) => a.status === 'resolvido').length,
    };
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    if (statusFilter === 'all') return alerts;
    return alerts.filter((a) => a.status === statusFilter);
  }, [alerts, statusFilter]);

  const categoryLabel = (id: AlertCategory) =>
    ALERT_CATEGORIES.find((c) => c.id === id)?.label || id;

  // Professores / DTs vêem apenas os avisos anônimos de quantidade por turma
  if (user.role === 'teacher') {
    const myDtTurma = user.dtTurma || user.turma;
    const myDtSummary = turmaSummaries.find((t) => t.turma === myDtTurma);

    return (
      <div className="space-y-6">
        <div className="border-b border-[#E8D8D3] pb-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9B1C1C]">
            <ShieldAlert className="h-4 w-4" />
            <span>Rede de Apoio · Sigilo preservado</span>
          </div>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Avisos de Alerta Vermelho por Turma
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Por proteção aos estudantes, os relatos completos são encaminhados exclusivamente para a Rede de Apoio Escolar. Professores e Diretores de Turma visualizam apenas a quantidade de alertas em cada sala.
          </p>
        </div>

        {myDtSummary && (
          <div
            className={`rounded-2xl border p-5 ${
              myDtSummary.activeCount > 0
                ? 'border-[#E6B3BA] bg-[#FDF2F4]'
                : 'border-[#E8D8D3] bg-white'
            }`}
          >
            <p className="text-xs font-semibold text-[#8B1E2B]">
              Sua turma ({myDtSummary.turma} · {myDtSummary.course})
            </p>
            <p className="font-display mt-1 text-xl font-bold text-[#2B141A]">
              {myDtSummary.activeCount > 0
                ? `A sua turma tem ${myDtSummary.activeCount} alerta${myDtSummary.activeCount === 1 ? '' : 's'} vermelho${myDtSummary.activeCount === 1 ? '' : 's'}.`
                : 'Nenhum alerta vermelho ativo na sua turma no momento.'}
            </p>
            <p className="mt-1.5 text-xs text-[#5A343E]">
              {myDtSummary.activeCount > 0
                ? 'Procure a Rede de Apoio Escolar para alinhar o acompanhamento e oferecer ajuda ao estudante, mantendo o sigilo.'
                : 'Quando algum estudante da turma enviar um alerta, a quantidade aparecerá aqui.'}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {turmaSummaries.map((item) => (
            <div
              key={item.turma}
              className="rounded-2xl border border-[#E8D8D3] bg-white p-4"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-display text-base font-bold text-[#2B141A]">
                  {item.turma}
                </span>
                <span
                  className={`tabular-nums text-xs font-bold ${
                    item.activeCount > 0 ? 'text-[#9B1C1C]' : 'text-[#6E5057]'
                  }`}
                >
                  {item.activeCount} alerta{item.activeCount === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6E5057]">{item.course}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9B1C1C]">
            <ShieldAlert className="h-4 w-4" />
            <span>EEEP Adriano Nobre · Rede de Apoio</span>
          </div>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Alerta Vermelho
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            {user.role === 'student'
              ? 'Passou por ou presenciou preconceito, bullying ou exclusão? Envie seu relato com sigilo para a Rede de Apoio Escolar.'
              : 'Caixa direta da Rede de Apoio Escolar. Todos os relatos chegam com nome, e-mail, turma, diretor de turma e mensagem do estudante.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[#8B1E2B]">
          <Lock className="h-3.5 w-3.5 text-[#9B1C1C]" />
          <span>Sigilo entre estudante e Rede de Apoio</span>
        </div>
      </div>

      {/* Sub-tabs for Student */}
      {user.role === 'student' && (
        <div
          role="tablist"
          aria-label="Menus do Alerta Vermelho"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studentSubTab === 'form'}
            onClick={() => setStudentSubTab('form')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              studentSubTab === 'form'
                ? 'bg-[#9B1C1C] text-white'
                : 'text-[#5A343E] hover:bg-[#FDF2F4] hover:text-[#9B1C1C]'
            }`}
          >
            Enviar Relato
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studentSubTab === 'inbox'}
            onClick={() => setStudentSubTab('inbox')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              studentSubTab === 'inbox'
                ? 'bg-[#9B1C1C] text-white'
                : 'text-[#5A343E] hover:bg-[#FDF2F4] hover:text-[#9B1C1C]'
            }`}
          >
            Meus Protocolos ({alerts.length})
          </button>
        </div>
      )}

      {/* Sub-tabs for Management */}
      {user.role === 'management' && (
        <div
          role="tablist"
          aria-label="Menus da Rede de Apoio"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'inbox'}
            onClick={() => setMgmtSubTab('inbox')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              mgmtSubTab === 'inbox'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
            }`}
          >
            Protocolos ({alerts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'config'}
            onClick={() => setMgmtSubTab('config')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              mgmtSubTab === 'config'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
            }`}
          >
            Configuração de Envio
          </button>
        </div>
      )}

      {/* Management Tab 2: Config */}
      {user.role === 'management' && mgmtSubTab === 'config' && (
        <section className="rounded-2xl border border-[#C4838A] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3">
              <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-[#6B1D2F]" />
              <div>
                <p className="text-xs font-semibold text-[#6B1D2F]">
                  Destino automático dos alertas
                </p>
                <p className="text-sm font-bold text-[#2B141A]">
                  {supportConfig.supportName}
                </p>
                <p className="mt-0.5 text-xs text-[#6E5057]">
                  {supportConfig.supportEmail
                    ? `E-mail configurado: ${supportConfig.supportEmail}`
                    : 'Informe o e-mail institucional da Rede de Apoio ao lado.'}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSaveSupportEmail}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <input
                type="email"
                value={supportEmailDraft}
                onChange={(e) => setSupportEmailDraft(e.target.value)}
                placeholder="E-mail da Rede de Apoio..."
                aria-label="E-mail da Rede de Apoio"
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none sm:w-64"
              />
              <button
                type="submit"
                disabled={savingEmail}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6B1D2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#521523] disabled:opacity-60 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingEmail ? 'Salvando...' : 'Salvar e-mail'}</span>
              </button>
            </form>
          </div>
          {emailFeedback && (
            <p className="mt-2 text-xs font-semibold text-[#6B1D2F]">
              {emailFeedback}
            </p>
          )}
        </section>
      )}

      {/* Management Tab 1 KPIs */}
      {user.role === 'management' && mgmtSubTab === 'inbox' && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
            <p className="text-xs font-medium text-[#6E5057]">Total de relatos</p>
            <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#2B141A]">
              {counts.total}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] p-4">
            <p className="text-xs font-medium text-[#8B1E2B]">Aguardando triagem</p>
            <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#8B1E2B]">
              {counts.recebido}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E9CFA0] bg-[#FDF8EE] p-4">
            <p className="text-xs font-medium text-[#7C4A15]">Em acolhimento</p>
            <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#7C4A15]">
              {counts.em_acolhimento}
            </p>
          </div>
          <div className="rounded-2xl border border-[#A7CFC0] bg-[#F2F8F5] p-4">
            <p className="text-xs font-medium text-[#1F4A3A]">Resolvidos</p>
            <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#1F4A3A]">
              {counts.resolvido}
            </p>
          </div>
        </div>
      )}

      {/* Student Report Form */}
      {user.role === 'student' && studentSubTab === 'form' && (
        <div className="rounded-2xl border border-[#E6B3BA] bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-[#2B141A]">
            Enviar relato para a Rede de Apoio Escolar
          </h2>
          <p className="mt-1 text-xs text-[#6E5057]">
            Seu nome ({user.name}), e-mail ({user.email}), turma ({user.turma}) e Diretor de Turma serão encaminhados em sigilo para a equipe de acolhimento. Os demais professores recebem apenas a quantidade de alertas da turma, sem seu nome.
          </p>

          <form onSubmit={handleSubmitAlert} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="alert-category"
                className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
              >
                Tipo de situação
              </label>
              <select
                id="alert-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as AlertCategory)}
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
              >
                {ALERT_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-[#6E5057]">
                {ALERT_CATEGORIES.find((c) => c.id === category)?.helper}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="alert-location"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Onde aconteceu?
                </label>
                <select
                  id="alert-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs font-medium text-[#2B141A] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
                >
                  {ALERT_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="alert-date"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Data aproximada
                </label>
                <input
                  id="alert-date"
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-xs font-medium text-[#2B141A] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="alert-description"
                className="mb-1 block text-xs font-semibold text-[#5A343E]"
              >
                Mensagem do alerta
              </label>
              <textarea
                id="alert-description"
                rows={4}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Conte o que aconteceu para que a equipe de acolhimento da escola possa ajudar..."
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#9B1C1C] focus:bg-white focus:outline-none"
              />
            </div>

            {submitError && (
              <div className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
                {submitError}
              </div>
            )}
            {submitSuccess && (
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2.5 text-xs font-medium text-[#1F4A3A] sm:flex-row sm:items-center">
                <span>{submitSuccess}</span>
                <button
                  type="button"
                  onClick={() => setStudentSubTab('inbox')}
                  className="shrink-0 font-bold underline"
                >
                  Ver meus protocolos
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B1C1C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Enviando para a Rede de Apoio...'
                  : 'Enviar Alerta Vermelho'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* Reports Inbox */}
      {((user.role === 'student' && studentSubTab === 'inbox') ||
        (user.role === 'management' && mgmtSubTab === 'inbox')) && (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                {user.role === 'student'
                  ? 'Meus protocolos enviados'
                  : 'Alertas recebidos na Rede de Apoio Escolar'}
              </h2>
              <p className="text-xs text-[#6E5057]">
                {user.role === 'student'
                  ? 'Acompanhe o retorno da Rede de Apoio sobre o seu relato.'
                  : 'Cada relato contém nome, e-mail, turma, diretor de turma e mensagem completa.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'recebido', label: 'Recebidos' },
                  { id: 'em_acolhimento', label: 'Em acolhimento' },
                  { id: 'resolvido', label: 'Resolvidos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#6B1D2F] text-white'
                      : 'bg-[#FBF8F6] text-[#6E5057] hover:text-[#2B141A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 animate-pulse rounded-2xl border border-[#E8D8D3] bg-white"
                />
              ))}
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-10 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-[#6B1D2F]" />
              <p className="text-sm font-medium text-[#2B141A]">
                Nenhum relato encontrado nesta visualização.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAlerts.map((alert) => {
                const statusMeta = ALERT_STATUS_META[alert.status];
                const isEditing = editingId === alert.id;
                const mailtoHref = `mailto:${encodeURIComponent(
                  supportConfig.supportEmail || alert.supportTargetEmail || ''
                )}?subject=${encodeURIComponent(
                  `[Alerta Vermelho · ${alert.reporterTurma}] ${alert.reporterName}`
                )}&body=${encodeURIComponent(
                  alert.formattedSupportMessage || alert.description
                )}`;

                return (
                  <article
                    key={alert.id}
                    className="rounded-2xl border border-[#E8D8D3] bg-white p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F3E9E5] pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5057]">
                          <span className="font-mono font-semibold text-[#2B141A]">
                            {alert.protocol}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{alert.location}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {new Date(
                              alert.incidentDate + 'T12:00:00'
                            ).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <h3 className="font-display mt-1 text-base font-bold text-[#2B141A]">
                          {categoryLabel(alert.category)}
                        </h3>
                      </div>

                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${statusMeta.bgClass} ${statusMeta.borderClass} ${statusMeta.textClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#45272F]">
                      {alert.description}
                    </p>

                    <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-3 text-xs text-[#5A343E] sm:grid-cols-2">
                      <div>
                        <span className="text-[#6E5057]">Aluno(a): </span>
                        <strong className="text-[#2B141A]">
                          {alert.reporterName}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#6E5057]">E-mail: </span>
                        <strong className="text-[#2B141A]">
                          {alert.reporterEmail}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#6E5057]">Turma: </span>
                        <strong className="text-[#2B141A]">
                          {alert.reporterTurma}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#6E5057]">Diretor de Turma: </span>
                        <strong className="text-[#2B141A]">
                          {alert.directorName}
                        </strong>
                      </div>
                    </div>

                    {user.role === 'management' && alert.formattedSupportMessage && (
                      <div className="mt-3 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#6B1D2F]">
                            Mensagem formatada para o e-mail da Rede de Apoio
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(alert)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5A343E] hover:border-[#6B1D2F]"
                            >
                              {copiedId === alert.id ? (
                                <Check className="h-3 w-3 text-[#1F4A3A]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>
                                {copiedId === alert.id ? 'Copiada' : 'Copiar'}
                              </span>
                            </button>
                            {(supportConfig.supportEmail ||
                              alert.supportTargetEmail) && (
                              <a
                                href={mailtoHref}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#C4838A] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B1D2F] hover:bg-[#FBF3F4]"
                              >
                                <Mail className="h-3 w-3" />
                                <span>Abrir no e-mail</span>
                              </a>
                            )}
                          </div>
                        </div>
                        <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#2B141A]">
                          {alert.formattedSupportMessage}
                        </pre>
                        {alert.emailDeliveryNote && (
                          <p className="mt-2 text-[11px] text-[#6E5057]">
                            {alert.emailDeliveryNote}
                          </p>
                        )}
                      </div>
                    )}

                    {alert.managementNote && !isEditing && (
                      <div className="mt-4 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] p-3.5">
                        <p className="text-xs font-semibold text-[#1F4A3A]">
                          Retorno da Rede de Apoio{' '}
                          {alert.updatedByName ? `(${alert.updatedByName})` : ''}:
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#2B141A]">
                          {alert.managementNote}
                        </p>
                      </div>
                    )}

                    {user.role === 'management' && (
                      <div className="mt-4 border-t border-[#F3E9E5] pt-3">
                        {!isEditing ? (
                          <button
                            type="button"
                            onClick={() => startStaffEdit(alert)}
                            className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                          >
                            {alert.managementNote
                              ? 'Atualizar encaminhamento e resposta'
                              : 'Registrar encaminhamento e resposta'}
                          </button>
                        ) : (
                          <div className="space-y-3 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                                Status da ocorrência
                              </label>
                              <select
                                value={draftStatus}
                                onChange={(e) =>
                                  setDraftStatus(e.target.value as AlertStatus)
                                }
                                className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-2 text-xs font-semibold text-[#2B141A]"
                              >
                                <option value="recebido">
                                  Recebido pela Gestão
                                </option>
                                <option value="em_acolhimento">
                                  Em Acolhimento e Análise
                                </option>
                                <option value="resolvido">
                                  Encaminhado / Resolvido
                                </option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                                Mensagem de acolhimento (visível ao autor do protocolo)
                              </label>
                              <textarea
                                rows={3}
                                value={draftNote}
                                onChange={(e) => setDraftNote(e.target.value)}
                                placeholder="Explique as orientações e providências tomadas..."
                                className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-2 text-xs text-[#2B141A]"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2">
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
                                onClick={() => handleSaveStaffResponse(alert.id)}
                                className="rounded-lg bg-[#6B1D2F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#521523]"
                              >
                                {updatingAlert
                                  ? 'Salvando...'
                                  : 'Salvar encaminhamento'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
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
