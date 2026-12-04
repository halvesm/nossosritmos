import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Lock, Mail, Send } from 'lucide-react';
import {
  ALERT_CATEGORIES,
  ALERT_LOCATIONS,
  ALERT_STATUS_META,
} from '../constants/schoolData.ts';
import { SUPPORT_LEAD_NAME } from '../constants/staff2026.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  AlertCategory,
  AlertStatus,
  RedAlert,
  SupportConfig,
  UserProfile,
} from '../types.ts';

interface RedAlertTabProps {
  user: UserProfile;
}

export function RedAlertTab({ user }: RedAlertTabProps) {
  const isMilca = Boolean(user.isSupportCoordinator);
  const [studentSubTab, setStudentSubTab] = useState<'form' | 'inbox'>('form');
  const [mgmtSubTab, setMgmtSubTab] = useState<'inbox' | 'config'>('inbox');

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
      }>('/api/alerts');
      setAlerts(res.alerts || []);
      if (res.supportConfig) {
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
      setSubmitSuccess(`Enviado com sigilo (${res.alert.protocol}) para ${SUPPORT_LEAD_NAME}.`);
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

  const filteredAlerts = useMemo(
    () => (statusFilter === 'all' ? alerts : alerts.filter((a) => a.status === statusFilter)),
    [alerts, statusFilter]
  );

  const categoryLabel = (id: AlertCategory) =>
    ALERT_CATEGORIES.find((c) => c.id === id)?.label || id;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between border-b border-[#E8D8D3] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Alerta Vermelho
          </h1>
          <p className="mt-0.5 text-xs text-[#6E5057]">
            Destino exclusivo: {SUPPORT_LEAD_NAME}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#8B1E2B]">
          <Lock className="h-3.5 w-3.5 text-[#9B1C1C]" />
          <span>Sigilo</span>
        </div>
      </div>

      {/* Sub-tabs */}
      {user.role === 'student' && (
        <div
          role="tablist"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studentSubTab === 'form'}
            onClick={() => setStudentSubTab('form')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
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
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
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
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mgmtSubTab === 'inbox'}
            onClick={() => setMgmtSubTab('inbox')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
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
            aria-selected={mgmtSubTab === 'config'}
            onClick={() => setMgmtSubTab('config')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              mgmtSubTab === 'config'
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4]'
            }`}
          >
            E-mail de Recebimento
          </button>
        </div>
      )}

      {/* Milca Email Config */}
      {isMilca && mgmtSubTab === 'config' && (
        <section className="rounded-2xl border border-[#C4838A] bg-white p-5 sm:p-6">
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
          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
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
      {user.role === 'student' && studentSubTab === 'form' && (
        <form
          onSubmit={handleSubmitAlert}
          className="space-y-4 rounded-2xl border border-[#E6B3BA] bg-white p-5 sm:p-6"
        >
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
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2 text-xs font-medium text-[#1F4A3A]">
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
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B1C1C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Enviando...' : 'Enviar Alerta Vermelho'}</span>
          </button>
        </form>
      )}

      {/* Inbox (Student own protocols OR Milca full inbox) */}
      {((user.role === 'student' && studentSubTab === 'inbox') ||
        (isMilca && mgmtSubTab === 'inbox')) && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-4">
            <h2 className="font-display text-base font-bold text-[#2B141A]">
              {user.role === 'student' ? 'Meus protocolos' : 'Alertas recebidos'}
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
            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-[#6B1D2F]" />
              <p className="text-xs text-[#6E5057]">Nenhum relato.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => {
                const statusMeta = ALERT_STATUS_META[alert.status];
                const isEditing = editingId === alert.id;
                const mailtoHref = `mailto:${encodeURIComponent(
                  supportConfig.supportEmail || alert.supportTargetEmail || ''
                )}?subject=${encodeURIComponent(
                  `[Alerta Vermelho · ${alert.reporterTurma}] ${alert.reporterName}`
                )}&body=${encodeURIComponent(alert.formattedSupportMessage || alert.description)}`;

                return (
                  <article
                    key={alert.id}
                    className="rounded-2xl border border-[#E8D8D3] bg-white p-5"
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

                    {isMilca && (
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
                    )}

                    {alert.managementNote && !isEditing && (
                      <div className="mt-3 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] p-3 text-xs">
                        <p className="font-semibold text-[#1F4A3A]">Retorno:</p>
                        <p className="mt-0.5 text-[#2B141A]">{alert.managementNote}</p>
                      </div>
                    )}

                    {isMilca && (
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
