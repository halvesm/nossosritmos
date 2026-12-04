import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  HeartHandshake,
  Mail,
  Pencil,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  StaffDirectoryEntry,
  SupportConfig,
  UserProfile,
} from '../types.ts';

interface SupportDirectoryTabProps {
  user: UserProfile;
}

export function SupportDirectoryTab({ user }: SupportDirectoryTabProps) {
  const isManagement = user.role === 'management';

  const [supportConfig, setSupportConfig] = useState<SupportConfig>({
    supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
    supportEmail: '',
  });
  const [supportEmailInput, setSupportEmailInput] = useState('');
  const [savingSupport, setSavingSupport] = useState(false);
  const [supportSavedMsg, setSupportSavedMsg] = useState<string | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  const [staff, setStaff] = useState<StaffDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Inline edit state for staff member
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftDtTurma, setDraftDtTurma] = useState('');
  const [draftRole, setDraftRole] = useState<'teacher' | 'support' | 'management'>('teacher');
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  // Add new staff
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDtTurma, setNewDtTurma] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [cfgRes, staffRes] = await Promise.all([
        apiRequest<{ supportConfig: SupportConfig }>('/api/support-config'),
        apiRequest<{ staff: StaffDirectoryEntry[] }>('/api/staff-directory'),
      ]);
      setSupportConfig(cfgRes.supportConfig);
      setSupportEmailInput(
        cfgRes.supportConfig.supportEmail === 'Configurado'
          ? ''
          : cfgRes.supportConfig.supportEmail || ''
      );
      setStaff(staffRes.staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSupportEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportError(null);
    setSupportSavedMsg(null);
    setSavingSupport(true);
    try {
      const res = await apiRequest<{ supportConfig: SupportConfig }>(
        '/api/support-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            supportName: supportConfig.supportName,
            supportEmail: supportEmailInput,
          }),
        }
      );
      setSupportConfig(res.supportConfig);
      setSupportSavedMsg(
        res.supportConfig.supportEmail
          ? `E-mail da Rede de Apoio atualizado para ${res.supportConfig.supportEmail}.`
          : 'E-mail removido.'
      );
    } catch (err) {
      setSupportError(
        err instanceof Error ? err.message : 'Erro ao salvar e-mail da Rede de Apoio.'
      );
    } finally {
      setSavingSupport(false);
    }
  };

  const startEdit = (member: StaffDirectoryEntry) => {
    setEditingId(member.id);
    setDraftEmail(member.email);
    setDraftSubject(member.subject);
    setDraftDtTurma(member.dtTurma);
    setDraftRole(member.role);
    setStaffError(null);
  };

  const saveEdit = async (memberId: string) => {
    setSavingStaff(true);
    setStaffError(null);
    try {
      const res = await apiRequest<{ member: StaffDirectoryEntry }>(
        `/api/staff-directory/${encodeURIComponent(memberId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            email: draftEmail,
            subject: draftSubject,
            dtTurma: draftDtTurma,
            role: draftRole,
          }),
        }
      );
      setStaff((prev) =>
        prev.map((m) => (m.id === memberId ? res.member : m))
      );
      if (res.member.isSupportLead && res.member.email) {
        setSupportConfig((prev) => ({ ...prev, supportEmail: res.member.email }));
        setSupportEmailInput(res.member.email);
      }
      setEditingId(null);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Erro ao atualizar servidor.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingStaff(true);
    setStaffError(null);
    try {
      const res = await apiRequest<{ member: StaffDirectoryEntry }>(
        '/api/staff-directory',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newName,
            email: newEmail,
            subject: newSubject,
            dtTurma: newDtTurma,
            role: 'teacher',
          }),
        }
      );
      setStaff((prev) => [...prev, res.member]);
      setNewName('');
      setNewEmail('');
      setNewSubject('');
      setNewDtTurma('');
      setShowAdd(false);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Erro ao incluir servidor.');
    } finally {
      setSavingStaff(false);
    }
  };

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.subject.toLowerCase().includes(q) ||
        s.dtTurma.toLowerCase().includes(q)
    );
  }, [staff, search]);

  const roleLabel = (r: StaffDirectoryEntry['role']) => {
    if (r === 'support') return 'Rede de Apoio';
    if (r === 'management') return 'Gestão Escolar';
    return 'Professor(a)';
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E8D8D3] pb-5">
        <p className="text-xs font-semibold text-[#6B1D2F]">
          EEEP Adriano Nobre · Diretório Institucional
        </p>
        <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Rede de Apoio e Professores
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
          Canal da Rede de Apoio Escolar para encaminhamento dos Alertas Vermelhos e relação dos servidores da escola.
        </p>
      </div>

      {/* Rede de Apoio Card */}
      <section className="rounded-2xl border border-[#C4838A] bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] text-[#9B1C1C]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#9B1C1C]">
                Rede de Apoio · Destino oficial do Alerta Vermelho
              </p>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                {supportConfig.supportName}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6E5057]">
                Todo Alerta Vermelho enviado por um estudante é direcionado exclusivamente para a Rede de Apoio Escolar com nome, e-mail, turma, diretor de turma e mensagem completa. Os professores recebem apenas o aviso da quantidade de alertas da turma.
              </p>
            </div>
          </div>

          {!isManagement && (
            <div className="shrink-0 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-4 py-2.5 text-xs">
              <p className="font-semibold text-[#5A343E]">Canal de acolhimento</p>
              <p className="mt-0.5 font-medium text-[#6B1D2F]">
                {supportConfig.supportEmail || 'Rede de Apoio Escolar'}
              </p>
            </div>
          )}
        </div>

        {isManagement && (
          <form
            onSubmit={handleSaveSupportEmail}
            className="mt-5 flex flex-col gap-3 border-t border-[#F3E9E5] pt-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="support-email"
                className="mb-1 block text-xs font-semibold text-[#5A343E]"
              >
                E-mail da Rede de Apoio Escolar
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6E5057]" />
                <input
                  id="support-email"
                  type="email"
                  value={supportEmailInput}
                  onChange={(e) => setSupportEmailInput(e.target.value)}
                  placeholder="acolhimento@prof.ce.gov.br"
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-2.5 pr-3.5 pl-9 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSupport}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6B1D2F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#521523] disabled:opacity-60 whitespace-nowrap"
            >
              <Check className="h-4 w-4" />
              <span>{savingSupport ? 'Salvando...' : 'Salvar e-mail'}</span>
            </button>
          </form>
        )}

        {supportError && (
          <p className="mt-3 text-xs font-medium text-[#8B1E2B]">{supportError}</p>
        )}
        {supportSavedMsg && (
          <p className="mt-3 text-xs font-semibold text-[#1F4A3A]">{supportSavedMsg}</p>
        )}
      </section>

      {/* Staff Directory (36 Servidores from Official List) */}
      <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#6B1D2F]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Servidores e Professores ({staff.length})
              </h2>
              <p className="text-xs text-[#6E5057]">
                Relação oficial 2026 — {staff.filter((s) => s.email).length} com e-mail cadastrado.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E5057]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar professor, matéria ou turma..."
                className="w-56 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 pr-3 pl-8 text-xs text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
              />
            </div>

            {isManagement && (
              <button
                type="button"
                onClick={() => setShowAdd((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#521523]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showAdd ? 'Fechar' : 'Incluir servidor'}</span>
              </button>
            )}
          </div>
        </div>

        {showAdd && isManagement && (
          <form
            onSubmit={handleAddStaff}
            className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome completo"
              className="rounded-xl border border-[#E8D8D3] bg-white px-3 py-2 text-xs text-[#2B141A]"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="E-mail institucional"
              className="rounded-xl border border-[#E8D8D3] bg-white px-3 py-2 text-xs text-[#2B141A]"
            />
            <input
              type="text"
              list="staff-subjects-list"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Disciplina"
              className="rounded-xl border border-[#E8D8D3] bg-white px-3 py-2 text-xs text-[#2B141A]"
            />
            <div className="flex gap-2">
              <select
                value={newDtTurma}
                onChange={(e) => setNewDtTurma(e.target.value)}
                className="flex-1 rounded-xl border border-[#E8D8D3] bg-white px-2.5 py-2 text-xs text-[#2B141A]"
              >
                <option value="">Sem DT</option>
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    DT {t}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingStaff}
                className="rounded-xl bg-[#6B1D2F] px-3.5 py-2 text-xs font-semibold text-white"
              >
                Salvar
              </button>
            </div>
          </form>
        )}

        <datalist id="staff-subjects-list">
          {SUBJECTS.map((sub) => (
            <option key={sub} value={sub} />
          ))}
        </datalist>

        {staffError && (
          <p className="mt-3 text-xs font-medium text-[#8B1E2B]">{staffError}</p>
        )}

        {loading ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-[#F3E9E5]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#F3E9E5]">
            {filteredStaff.map((member) => {
              const isEditing = editingId === member.id;
              return (
                <div key={member.id} className="py-3">
                  {!isEditing ? (
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="tabular-nums text-xs font-semibold text-[#9D7F85]">
                            {String(member.number).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-[#2B141A]">
                            {member.name}
                          </span>
                          <span className="text-xs font-medium text-[#6B1D2F]">
                            · {roleLabel(member.role)}
                          </span>
                          {member.dtTurma && (
                            <span className="text-xs text-[#5A343E]">
                              · DT {member.dtTurma} ({TURMA_COURSES[member.dtTurma]})
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#6E5057]">
                          {member.subject || 'Disciplina a definir'} ·{' '}
                          {member.email || 'E-mail ainda não informado'}
                        </p>
                      </div>

                      {isManagement && (
                        <button
                          type="button"
                          onClick={() => startEdit(member)}
                          className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-[#E8D8D3] bg-[#FBF8F6] px-2.5 py-1.5 text-xs font-semibold text-[#5A343E] hover:border-[#6B1D2F] hover:text-[#6B1D2F] sm:self-center"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Editar</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#C4838A] bg-[#FBF3F4]/60 p-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#5A343E]">
                          E-mail de {member.name.split(' ')[0]}
                        </label>
                        <input
                          type="email"
                          value={draftEmail}
                          onChange={(e) => setDraftEmail(e.target.value)}
                          placeholder="nome@prof.ce.gov.br"
                          className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1.5 text-xs text-[#2B141A]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#5A343E]">
                          Disciplina / Área
                        </label>
                        <input
                          type="text"
                          list="staff-subjects-list"
                          value={draftSubject}
                          onChange={(e) => setDraftSubject(e.target.value)}
                          placeholder="Ex.: Matemática"
                          className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1.5 text-xs text-[#2B141A]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#5A343E]">
                          Diretor de Turma
                        </label>
                        <select
                          value={draftDtTurma}
                          onChange={(e) => setDraftDtTurma(e.target.value)}
                          className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2 py-1.5 text-xs text-[#2B141A]"
                        >
                          <option value="">Nenhum</option>
                          {TURMAS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3 flex items-end gap-1.5">
                        <select
                          value={draftRole}
                          onChange={(e) =>
                            setDraftRole(e.target.value as StaffDirectoryEntry['role'])
                          }
                          aria-label="Função"
                          className="flex-1 rounded-lg border border-[#E8D8D3] bg-white px-2 py-1.5 text-xs text-[#2B141A]"
                        >
                          <option value="teacher">Professor(a)</option>
                          <option value="support">Rede de Apoio</option>
                          <option value="management">Gestão</option>
                        </select>
                        <button
                          type="button"
                          disabled={savingStaff}
                          onClick={() => saveEdit(member.id)}
                          aria-label="Salvar"
                          className="rounded-lg bg-[#6B1D2F] p-1.5 text-white hover:bg-[#521523]"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancelar"
                          className="rounded-lg border border-[#E8D8D3] bg-white p-1.5 text-[#6E5057]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
