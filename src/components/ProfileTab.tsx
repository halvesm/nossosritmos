import React, { useState } from 'react';
import { Award, Check, User } from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { MANAGEMENT_ROLES, SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';
import { TeacherStickersPanel } from './TeacherStickersPanel.tsx';

interface ProfileTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

export function ProfileTab({ user, onUserUpdated }: ProfileTabProps) {
  const [name, setName] = useState(user.name);
  const [photoError, setPhotoError] = useState(false);
  const [subjectSpecialty, setSubjectSpecialty] = useState(
    user.subjectSpecialty || ''
  );
  const [dtTurma, setDtTurma] = useState(user.dtTurma || '');
  const [turma, setTurma] = useState(user.turma || '2º A');
  const [managementRole, setManagementRole] = useState(
    user.managementRole || MANAGEMENT_ROLES[0]
  );
  const [bio, setBio] = useState(user.bio || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStudent = user.role === 'student';
  const isTeacher = user.role === 'teacher';
  const isManagement = user.role === 'management';

  const resolvedCourse =
    user.course || TURMA_COURSES[user.turma] || 'Ensino Médio Técnico';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const payload = isStudent
        ? { bio }
        : isTeacher
          ? { name, subjectSpecialty, dtTurma, turma, bio }
          : { name, managementRole, bio };

      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onUserUpdated(res.user);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E8D8D3] pb-5">
        <p className="text-xs font-semibold text-[#6B1D2F]">
          {isStudent
            ? 'Dados da matrícula e apresentação'
            : isManagement
              ? 'Dados da gestão e Rede de Apoio'
              : 'Dados da conta docente'}
        </p>
        <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Meu Perfil
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
          {isStudent
            ? 'Confira seus dados oficiais da EEEP Adriano Nobre e atualize sua apresentação.'
            : isManagement
              ? 'Mantenha seus dados de contato e função institucional atualizados.'
              : 'Atualize seu nome, disciplina, turma de Diretor(a) de Turma e apresentação.'}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E8D8D3] bg-white p-6 lg:col-span-4">
          <div className="flex items-center gap-3.5">
            {user.photoUrl && !photoError ? (
              <img
                src={user.photoUrl}
                alt={`Foto de ${user.name}`}
                referrerPolicy="no-referrer"
                onError={() => setPhotoError(true)}
                className="h-12 w-12 shrink-0 rounded-full border border-[#E8D8D3] object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E8D8D3] bg-[#FBF3F4] text-[#6B1D2F]">
                <User className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display truncate text-lg font-bold text-[#2B141A]">
                {user.name}
              </h2>
              <p className="truncate text-xs text-[#6E5057]">{user.email}</p>
            </div>
          </div>

          <dl className="mt-5 space-y-3 border-t border-[#F3E9E5] pt-4 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#6E5057]">Vínculo</dt>
              <dd className="font-semibold text-[#2B141A]">
                {isStudent
                  ? 'Estudante'
                  : isManagement
                    ? user.managementRole || 'Gestão Escolar'
                    : 'Professor(a)'}
              </dd>
            </div>

            {isStudent && (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Turma</dt>
                  <dd className="font-semibold text-[#6B1D2F]">{user.turma}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Curso</dt>
                  <dd className="text-right font-semibold text-[#2B141A]">
                    {resolvedCourse}
                  </dd>
                </div>
                {user.isLeader && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6E5057]">Representação</dt>
                    <dd className="inline-flex items-center gap-1 font-semibold text-[#6B1D2F]">
                      <Award className="h-3.5 w-3.5" />
                      <span>Líder de Turma</span>
                    </dd>
                  </div>
                )}
              </>
            )}

            {isTeacher && (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Disciplina</dt>
                  <dd className="font-semibold text-[#2B141A]">
                    {user.subjectSpecialty || 'Não informada'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Diretor(a) de Turma</dt>
                  <dd className="font-semibold text-[#6B1D2F]">
                    {user.dtTurma || 'Não definida'}
                  </dd>
                </div>
              </>
            )}

            <div className="flex justify-between gap-2">
              <dt className="text-[#6E5057]">Escola</dt>
              <dd className="font-semibold text-[#2B141A]">EEEP Adriano Nobre</dd>
            </div>
          </dl>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-[#E8D8D3] bg-white p-6 lg:col-span-8"
        >
          {isStudent && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="stu-name"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Nome completo (matrícula 2026)
                </label>
                <input
                  id="stu-name"
                  type="text"
                  disabled
                  value={user.name}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#F3E9E5]/60 px-3.5 py-2.5 text-sm text-[#5A343E]"
                />
              </div>

              <div>
                <label
                  htmlFor="stu-turma"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Turma e Curso
                </label>
                <input
                  id="stu-turma"
                  type="text"
                  disabled
                  value={`${user.turma} · ${resolvedCourse}`}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#F3E9E5]/60 px-3.5 py-2.5 text-sm text-[#5A343E]"
                />
              </div>
              <p className="sm:col-span-2 text-xs text-[#6E5057]">
                Nome e turma seguem o cadastro oficial de matrícula de 2026. Caso note alguma divergência, procure a secretaria ou gestão escolar.
              </p>
            </div>
          )}

          {isTeacher && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prof-name"
                    className="mb-1 block text-xs font-semibold text-[#5A343E]"
                  >
                    Nome completo
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-subject"
                    className="mb-1 block text-xs font-semibold text-[#5A343E]"
                  >
                    Disciplina principal
                  </label>
                  <input
                    id="prof-subject"
                    type="text"
                    list="profile-subjects"
                    value={subjectSpecialty}
                    onChange={(e) => setSubjectSpecialty(e.target.value)}
                    placeholder="Ex.: Matemática"
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                  <datalist id="profile-subjects">
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prof-dt"
                    className="mb-1 block text-xs font-semibold text-[#5A343E]"
                  >
                    Turma em que é Diretor(a) de Turma (DT)
                  </label>
                  <select
                    id="prof-dt"
                    value={dtTurma}
                    onChange={(e) => setDtTurma(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  >
                    <option value="">Não sou Diretor(a) de Turma</option>
                    {TURMAS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="prof-turma-ref"
                    className="mb-1 block text-xs font-semibold text-[#5A343E]"
                  >
                    Turma padrão no Sorteio
                  </label>
                  <select
                    id="prof-turma-ref"
                    value={turma}
                    onChange={(e) => setTurma(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  >
                    {TURMAS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {isManagement && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mgmt-name"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Nome completo
                </label>
                <input
                  id="mgmt-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="mgmt-role"
                  className="mb-1 block text-xs font-semibold text-[#5A343E]"
                >
                  Função na escola
                </label>
                <select
                  id="mgmt-role"
                  value={managementRole}
                  onChange={(e) => setManagementRole(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                >
                  {MANAGEMENT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="prof-bio"
              className="mb-1 block text-xs font-semibold text-[#5A343E]"
            >
              Apresentação
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isStudent
                  ? 'Conte um pouco sobre seus interesses, projetos e como gosta de trabalhar em grupo...'
                  : 'Fale um pouco sobre seu trabalho e os projetos que acompanha na escola...'
              }
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
              {error}
            </p>
          )}
          {saved && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B1D2F]">
              <Check className="h-4 w-4" />
              Perfil atualizado com sucesso.
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#6B1D2F] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </div>

      {!isStudent && <TeacherStickersPanel />}
    </div>
  );
}
