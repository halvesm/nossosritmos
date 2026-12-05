import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Inbox,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { TURMA_COURSES, normalizeStudentName } from '../constants/enrolledStudents2026.ts';
import { TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  DirectorNotice,
  NoticeAudience,
  StudentRosterItem,
  UserProfile,
} from '../types.ts';

interface MessagesTabProps {
  user: UserProfile;
  onNoticesChanged?: () => void;
  onOpenSupport?: () => void;
}

type StudentFilter = 'all' | 'groups' | 'turma' | 'geral';

export function MessagesTab({ user, onNoticesChanged, onOpenSupport }: MessagesTabProps) {
  const isStudent = user.role === 'student';
  const isManagement = user.role === 'management' || Boolean(user.isSupportCoordinator);

  // Inbox / Sent state
  const [receivedNotices, setReceivedNotices] = useState<DirectorNotice[]>([]);
  const [sentNotices, setSentNotices] = useState<DirectorNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [staffBox, setStaffBox] = useState<'received' | 'sent'>('received');
  const [studentFilter, setStudentFilter] = useState<StudentFilter>('all');

  // Staff composer state
  const [allowedTurmas, setAllowedTurmas] = useState<string[]>(() =>
    isManagement
      ? TURMAS
      : Array.from(
          new Set([...(user.dtTurma ? [user.dtTurma] : []), ...(user.teachingTurmas || [])])
        )
  );
  const [directorsByTurma, setDirectorsByTurma] = useState<Record<string, string>>({});
  const [composeScope, setComposeScope] = useState<'turma' | 'geral'>('turma');
  const [selectedTurma, setSelectedTurma] = useState<string>(
    () => user.dtTurma || user.teachingTurmas?.[0] || user.turma || '2º A'
  );
  const [targetAudience, setTargetAudience] = useState<NoticeAudience>('students');
  const [useSpecificStudents, setUseSpecificStudents] = useState(false);
  const [turmaStudents, setTurmaStudents] = useState<StudentRosterItem[]>([]);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);

  const [kind, setKind] = useState<'aviso' | 'recado'>('aviso');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (isStudent) {
        const res = await apiRequest<{ notices: DirectorNotice[] }>(
          '/api/director-notices?box=received'
        );
        setReceivedNotices(res.notices || []);
        setSentNotices([]);
      } else {
        const [recRes, sentRes, ctxRes] = await Promise.all([
          apiRequest<{ notices: DirectorNotice[] }>('/api/director-notices?box=received'),
          apiRequest<{ notices: DirectorNotice[] }>('/api/director-notices?box=sent'),
          apiRequest<{ allowedTurmas: string[]; directorsByTurma: Record<string, string> }>(
            '/api/messages/context'
          ),
        ]);
        setReceivedNotices(recRes.notices || []);
        setSentNotices(sentRes.notices || []);
        if (ctxRes.allowedTurmas && ctxRes.allowedTurmas.length > 0) {
          setAllowedTurmas(ctxRes.allowedTurmas);
          setSelectedTurma((prev) =>
            ctxRes.allowedTurmas.includes(prev) ? prev : ctxRes.allowedTurmas[0]
          );
        }
        setDirectorsByTurma(ctxRes.directorsByTurma || {});
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Não foi possível carregar as mensagens agora.'
      );
    } finally {
      setLoading(false);
    }
  }, [isStudent]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (isStudent || composeScope === 'geral' || !selectedTurma) return;
    if (targetAudience !== 'students' && targetAudience !== 'both') return;
    apiRequest<{ students: StudentRosterItem[] }>(
      `/api/students?turma=${encodeURIComponent(selectedTurma)}`
    )
      .then((res) => setTurmaStudents(res.students || []))
      .catch(() => setTurmaStudents([]));
  }, [isStudent, composeScope, selectedTurma, targetAudience]);

  const filteredStudentNotices = useMemo(() => {
    if (studentFilter === 'groups') {
      return receivedNotices.filter((n) => n.scope === 'group' || Boolean(n.groupMeta));
    }
    if (studentFilter === 'geral') {
      return receivedNotices.filter((n) => n.scope === 'geral' || n.turma === 'GERAL');
    }
    if (studentFilter === 'turma') {
      return receivedNotices.filter(
        (n) => n.scope !== 'geral' && n.turma !== 'GERAL' && n.scope !== 'group' && !n.groupMeta
      );
    }
    return receivedNotices;
  }, [receivedNotices, studentFilter]);

  const groupMessagesCount = useMemo(
    () => receivedNotices.filter((n) => n.scope === 'group' || Boolean(n.groupMeta)).length,
    [receivedNotices]
  );

  const toggleRecipient = (id: string) => {
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStudent) return;
    setSendError(null);
    setSendSuccess(null);

    if (
      composeScope === 'turma' &&
      useSpecificStudents &&
      (targetAudience === 'students' || targetAudience === 'both') &&
      selectedRecipientIds.length === 0
    ) {
      setSendError('Selecione pelo menos um(a) estudante ou desmarque a seleção individual.');
      return;
    }

    setSending(true);
    try {
      const apiScope =
        composeScope === 'geral'
          ? 'geral'
          : user.role === 'teacher' && user.dtTurma === selectedTurma
            ? 'dt'
            : 'teacher';

      const res = await apiRequest<{ notice: DirectorNotice }>('/api/director-notices', {
        method: 'POST',
        body: JSON.stringify({
          scope: apiScope,
          turma: composeScope === 'geral' ? 'GERAL' : selectedTurma,
          targetAudience: composeScope === 'geral' ? 'both' : targetAudience,
          recipientIds:
            composeScope === 'turma' && useSpecificStudents ? selectedRecipientIds : undefined,
          kind,
          title,
          message,
        }),
      });

      setSentNotices((prev) => [res.notice, ...prev]);
      setTitle('');
      setMessage('');
      setSelectedRecipientIds([]);
      setUseSpecificStudents(false);
      setSendSuccess('Mensagem enviada com sucesso.');
      setStaffBox('sent');
      onNoticesChanged?.();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteSent = async (id: string) => {
    await apiRequest(`/api/director-notices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setSentNotices((prev) => prev.filter((n) => n.id !== id));
    setReceivedNotices((prev) => prev.filter((n) => n.id !== id));
    onNoticesChanged?.();
  };

  const formatAudienceBadge = (n: DirectorNotice) => {
    if (n.scope === 'group' || n.groupMeta) {
      const gName = n.groupMeta?.teamName || 'Grupo';
      const gSub = n.groupMeta?.subject ? ` · ${n.groupMeta.subject}` : '';
      return `Grupo enviado: ${gName}${gSub} (${n.turma})`;
    }
    if (n.scope === 'geral' || n.turma === 'GERAL') {
      return 'Aviso Geral · Toda a escola';
    }
    if (n.targetAudience === 'dt') {
      const dtName = directorsByTurma[n.turma];
      return `Para: DT do ${n.turma}${dtName ? ` (${dtName})` : ''}`;
    }
    if (n.targetAudience === 'teachers') {
      return `Para: Professores · ${n.turma}`;
    }
    if (n.targetAudience === 'both') {
      return n.scope === 'teacher'
        ? `Para: Estudantes e DT · ${n.turma}`
        : `Para: Estudantes e Professores · ${n.turma}`;
    }
    if (n.recipientNames && n.recipientNames.length > 0) {
      return `Para: ${n.recipientNames.slice(0, 2).join(', ')}${
        n.recipientNames.length > 2 ? ` +${n.recipientNames.length - 2}` : ''
      } (${n.turma})`;
    }
    return `Para: Estudantes · ${n.turma}`;
  };

  const formatOriginBadge = (n: DirectorNotice) => {
    if (n.scope === 'group' || n.groupMeta) {
      return `${n.groupMeta?.subject || n.senderSubject || 'Grupo'} · ${n.turma}`;
    }
    if (n.scope === 'geral' || n.turma === 'GERAL') return 'Gestão Escolar · Aviso Geral';
    if (n.targetAudience === 'dt') return `Recado para DT · ${n.turma}`;
    if (n.scope === 'dt') return `Direção de Turma · ${n.turma}`;
    return `${n.senderSubject ? `${n.senderSubject} · ` : 'Professor(a) · '}${n.turma}`;
  };

  const renderNoticeCard = (n: DirectorNotice, allowDelete = false) => {
    const isGroup = n.scope === 'group' || Boolean(n.groupMeta);
    const memberNames = n.groupMeta?.memberNames || n.recipientNames || [];
    const myNorm = normalizeStudentName(user.name);

    return (
      <article
        key={n.id}
        className={`rounded-2xl border p-4 transition-colors ${
          isGroup
            ? 'border-[#C4838A] bg-[#FBF3F4]/70'
            : 'border-[#E8D8D3] bg-white/95'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                  isGroup
                    ? 'bg-[#6B1D2F] text-white'
                    : n.targetAudience === 'dt'
                      ? 'border border-[#A7CFC0] bg-[#F2F8F5] text-[#1F4A3A]'
                      : 'border border-[#E8D8D3] bg-[#FBF8F6] text-[#6B1D2F]'
                }`}
              >
                {isGroup && <Users className="h-3 w-3" />}
                <span>{allowDelete ? formatAudienceBadge(n) : formatOriginBadge(n)}</span>
              </span>
              <span className="tabular-nums text-[11px] text-[#6E5057]">
                {new Date(n.createdAt).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}
              </span>
            </div>

            <h3 className="mt-2 font-display text-base font-bold text-[#2B141A]">
              {n.title}
            </h3>
          </div>

          {allowDelete && n.teacherId === user.id && (
            <button
              type="button"
              aria-label="Excluir mensagem"
              onClick={() => handleDeleteSent(n.id)}
              className="rounded-lg p-1.5 text-[#9D7F85] transition-colors hover:bg-[#FDF2F4] hover:text-[#9B1C1C]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        {isGroup && n.groupMeta ? (
          <div className="mt-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#45272F]">
              <span className="rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1 font-semibold text-[#2B141A]">
                {n.groupMeta.teamName}
              </span>
              <span className="rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1 font-medium text-[#6B1D2F]">
                Disciplina: {n.groupMeta.subject}
              </span>
              <span className="rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1 font-medium text-[#5A343E]">
                Prof.: {n.teacherName}
              </span>
            </div>

            <div className="rounded-xl border border-[#E8D8D3] bg-white p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#6E5057]">
                Integrantes do grupo ({memberNames.length})
              </p>
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {memberNames.map((memberName) => {
                  const isMe = isStudent && normalizeStudentName(memberName) === myNorm;
                  return (
                    <li
                      key={memberName}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                        isMe
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] font-bold text-[#6B1D2F]'
                          : 'border-[#F3E9E5] bg-[#FBF8F6] font-medium text-[#2B141A]'
                      }`}
                    >
                      <span className="truncate">{memberName}</span>
                      {isMe && (
                        <span className="ml-2 shrink-0 rounded bg-[#6B1D2F] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Você
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#45272F]">
              {n.message}
            </p>
            <p className="mt-2.5 text-xs text-[#6E5057]">
              Enviado por <strong className="text-[#2B141A]">{n.teacherName}</strong>
              {n.senderSubject ? ` · ${n.senderSubject}` : ''}
            </p>
          </>
        )}
      </article>
    );
  };

  // --- STUDENT VIEW: STRICTLY READ-ONLY INBOX ---
  if (isStudent) {
    return (
      <div className="space-y-6">
        <div className="border-b border-[#E8D8D3] pb-4">
          <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Mensagens
          </h1>
          <p className="mt-0.5 text-xs text-[#6E5057]">
            Consulte avisos dos professores, Diretor de Turma, Gestão e os grupos em que você faz parte.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Todas (${receivedNotices.length})` },
                { id: 'groups', label: `Meus grupos (${groupMessagesCount})` },
                { id: 'turma', label: 'Da turma' },
                { id: 'geral', label: 'Gerais' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStudentFilter(tab.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  studentFilter === tab.id
                    ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                    : 'border-[#E8D8D3] bg-white text-[#5A343E] hover:border-[#C4838A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-white/90 px-3 py-1.5 text-[11px] font-medium text-[#6E5057]">
            <Inbox className="h-3.5 w-3.5 text-[#6B1D2F]" />
            <span>Caixa de recebimento · {user.turma}</span>
          </span>
        </div>

        {loadError && (
          <div className="rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] px-4 py-3 text-xs font-medium text-[#8B1E2B]">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#F3E9E5]" />
            ))}
          </div>
        ) : filteredStudentNotices.length === 0 ? (
          <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-[#C4838A]" />
            <p className="mt-2 text-sm font-semibold text-[#2B141A]">
              Nenhuma mensagem nesta categoria ainda.
            </p>
            <p className="mt-1 text-xs text-[#6E5057]">
              Quando seus professores compartilharem um grupo sorteado ou enviarem avisos, eles aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredStudentNotices.map((n) => renderNoticeCard(n, false))}
          </div>
        )}

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4]/80 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-xs text-[#5A343E]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#9B1C1C]" />
            <span>
              Esta aba é exclusiva para recebimento de mensagens e grupos. Para enviar um pedido de ajuda ou relato sigiloso, utilize a <strong className="text-[#9B1C1C]">Rede de Apoio</strong>.
            </span>
          </div>
          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="shrink-0 rounded-xl border border-[#9B1C1C] bg-white px-3.5 py-2 text-xs font-semibold text-[#9B1C1C] transition-colors hover:bg-[#9B1C1C] hover:text-white"
            >
              Ir para Rede de Apoio
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- TEACHER / DT / MANAGEMENT VIEW ---
  const selectedDirectorName = directorsByTurma[selectedTurma];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E8D8D3] pb-4">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Mensagens
        </h1>
        <p className="mt-0.5 text-xs text-[#6E5057]">
          Envie avisos para estudantes e Diretores de Turma das salas em que você atua e acompanhe suas caixas de recebimento e envio.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="space-y-4 rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#2B141A]">Nova mensagem</h2>
            <p className="mt-0.5 text-xs text-[#6E5057]">
              {user.role === 'teacher'
                ? 'Direcione para estudantes da turma que leciona ou para o(a) Diretor(a) de Turma.'
                : 'Direcione para turmas, Diretores de Turma, professores ou toda a escola.'}
            </p>
          </div>

          {isManagement && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F6EFEA] p-1">
              <button
                type="button"
                onClick={() => setComposeScope('turma')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  composeScope === 'turma'
                    ? 'bg-white text-[#6B1D2F] shadow-xs'
                    : 'text-[#6E5057]'
                }`}
              >
                Por turma
              </button>
              <button
                type="button"
                onClick={() => setComposeScope('geral')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  composeScope === 'geral'
                    ? 'bg-white text-[#6B1D2F] shadow-xs'
                    : 'text-[#6E5057]'
                }`}
              >
                Aviso geral
              </button>
            </div>
          )}

          {composeScope === 'turma' && (
            <>
              <div>
                <label
                  htmlFor="msg-turma"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Turma
                </label>
                <select
                  id="msg-turma"
                  value={selectedTurma}
                  onChange={(e) => {
                    setSelectedTurma(e.target.value);
                    setSelectedRecipientIds([]);
                  }}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                >
                  {allowedTurmas.map((t) => (
                    <option key={t} value={t}>
                      {t} · {TURMA_COURSES[t]}
                      {directorsByTurma[t] ? ` (DT: ${directorsByTurma[t]})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#5A343E]">Destinatários</p>
                <div
                  className={`grid gap-1.5 ${
                    isManagement ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                  }`}
                >
                  {(
                    [
                      { id: 'students', label: 'Estudantes' },
                      { id: 'dt', label: 'DT da turma' },
                      { id: 'both', label: 'Estudantes e DT' },
                      ...(isManagement
                        ? [{ id: 'teachers' as const, label: 'Professores' }]
                        : []),
                    ] as { id: NoticeAudience; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTargetAudience(opt.id);
                        setSelectedRecipientIds([]);
                      }}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                        targetAudience === opt.id
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                          : 'border-[#E8D8D3] bg-white text-[#6E5057] hover:border-[#C4838A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {(targetAudience === 'dt' || targetAudience === 'both') && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#1F4A3A]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      DT de {selectedTurma}:{' '}
                      <strong>{selectedDirectorName || 'Diretor(a) da turma'}</strong>
                    </span>
                  </p>
                )}
              </div>

              {(targetAudience === 'students' || targetAudience === 'both') && (
                <div className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#5A343E]">
                    <input
                      type="checkbox"
                      checked={useSpecificStudents}
                      onChange={(e) => {
                        setUseSpecificStudents(e.target.checked);
                        setSelectedRecipientIds([]);
                      }}
                      className="h-3.5 w-3.5 rounded accent-[#6B1D2F]"
                    />
                    <span>Escolher estudantes específicos</span>
                  </label>

                  {useSpecificStudents && (
                    <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {turmaStudents.length === 0 ? (
                        <p className="text-[11px] text-[#6E5057]">
                          Nenhum estudante cadastrado nesta turma ainda.
                        </p>
                      ) : (
                        turmaStudents.map((st) => {
                          const active = selectedRecipientIds.includes(st.id);
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => toggleRecipient(st.id)}
                              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                                active
                                  ? 'border-[#6B1D2F] bg-[#FBF3F4] font-semibold text-[#521523]'
                                  : 'border-[#E8D8D3] bg-white text-[#45272F]'
                              }`}
                            >
                              <span className="truncate">{st.name}</span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setKind('aviso')}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                kind === 'aviso'
                  ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                  : 'border-[#E8D8D3] bg-white text-[#6E5057]'
              }`}
            >
              Aviso
            </button>
            <button
              type="button"
              onClick={() => setKind('recado')}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                kind === 'recado'
                  ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                  : 'border-[#E8D8D3] bg-white text-[#6E5057]'
              }`}
            >
              Recado
            </button>
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da mensagem"
            className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
          />

          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Escreva sua mensagem..."
            className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
          />

          {sendError && (
            <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
              {sendError}
            </p>
          )}
          {sendSuccess && (
            <p className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2 text-xs font-medium text-[#1F4A3A]">
              {sendSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{sending ? 'Enviando...' : 'Enviar mensagem'}</span>
          </button>
        </form>

        {/* Received / Sent Lists */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8D8D3] bg-white/95 p-1.5">
            <button
              type="button"
              onClick={() => setStaffBox('received')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                staffBox === 'received'
                  ? 'bg-[#6B1D2F] text-white'
                  : 'text-[#5A343E] hover:bg-[#FBF3F4]'
              }`}
            >
              Recebidas ({receivedNotices.length})
            </button>
            <button
              type="button"
              onClick={() => setStaffBox('sent')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                staffBox === 'sent'
                  ? 'bg-[#6B1D2F] text-white'
                  : 'text-[#5A343E] hover:bg-[#FBF3F4]'
              }`}
            >
              Enviadas ({sentNotices.length})
            </button>
          </div>

          {loadError && (
          <div className="rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] px-4 py-3 text-xs font-medium text-[#8B1E2B]">
            {loadError}
          </div>
        )}

        {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#F3E9E5]" />
              ))}
            </div>
          ) : staffBox === 'received' ? (
            receivedNotices.length === 0 ? (
              <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center text-xs text-[#6E5057]">
                Nenhuma mensagem recebida no momento.
              </div>
            ) : (
              <div className="space-y-3">
                {receivedNotices.map((n) => renderNoticeCard(n, false))}
              </div>
            )
          ) : sentNotices.length === 0 ? (
            <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-8 text-center text-xs text-[#6E5057]">
              Você ainda não enviou mensagens ou compartilhamentos de grupos.
            </div>
          ) : (
            <div className="space-y-3">
              {sentNotices.map((n) => renderNoticeCard(n, true))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
