import React, { useEffect, useState } from 'react';
import { Award, Check, User } from 'lucide-react';
import { TURMA_COURSES } from '../constants/enrolledStudents2026.ts';
import { MANAGEMENT_ROLES, SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { RedAlert, UserProfile } from '../types.ts';
import { StudentProtocolsSection } from './StudentSupportProtocols.tsx';

interface ProfileTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onOpenSupportChannel?: () => void;
}

export function ProfileTab({
  user,
  onUserUpdated,
  onOpenSupportChannel,
}: ProfileTabProps) {
  const [name, setName] = useState(user.name);
  const [photoError, setPhotoError] = useState(false);
  const [subjectSpecialty, setSubjectSpecialty] = useState(user.subjectSpecialty || '');
  const [dtTurma, setDtTurma] = useState(user.dtTurma || '');
  const [teachingTurmas, setTeachingTurmas] = useState<string[]>(user.teachingTurmas || []);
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

  const [studentAlerts, setStudentAlerts] = useState<RedAlert[]>([]);

  useEffect(() => {
    if (!isStudent) {
      setStudentAlerts([]);
      return;
    }
    apiRequest<{ alerts: RedAlert[] }>('/api/alerts')
      .then((res) => setStudentAlerts(res.alerts || []))
      .catch(() => {});
  }, [isStudent, user.id]);

  const resolvedCourse =
    user.course || TURMA_COURSES[user.turma] || 'Ensino Médio Técnico';

  const toggleTeachingTurma = (t: string) => {
    setTeachingTurmas((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const payload = isStudent
        ? { bio }
        : isTeacher
          ? {
              name,
              subjectSpecialty,
              dtTurma,
              teachingTurmas,
              turma: dtTurma || teachingTurmas[0] || user.turma,
              bio,
            }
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
    <div className="space-y-6">
      <div className="border-b border-[#E8D8D3] pb-4">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">Perfil</h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 lg:col-span-4">
          <div className="flex items-center gap-3">
            {user.photoUrl && !photoError ? (
              <img
                src={user.photoUrl}
                alt={user.name}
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
              <h2 className="font-display truncate text-base font-bold text-[#2B141A]">
                {user.name}
              </h2>
              <p className="truncate text-xs text-[#6E5057]">{user.email}</p>
            </div>
          </div>

          <dl className="mt-4 space-y-2.5 border-t border-[#F3E9E5] pt-3.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#6E5057]">Vínculo</dt>
              <dd className="font-semibold text-[#2B141A]">
                {isStudent
                  ? 'Estudante'
                  : isManagement
                    ? user.managementRole || 'Gestão'
                    : user.dtTurma
                      ? `Professor · DT ${user.dtTurma}`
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
                  <dd className="text-right font-semibold text-[#2B141A]">{resolvedCourse}</dd>
                </div>
                {user.isLeader && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6E5057]">Representação</dt>
                    <dd className="inline-flex items-center gap-1 font-semibold text-[#6B1D2F]">
                      <Award className="h-3.5 w-3.5" />
                      <span>Líder</span>
                    </dd>
                  </div>
                )}
              </>
            )}

            {isTeacher && (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Disciplina</dt>
                  <dd className="text-right font-semibold text-[#2B141A]">
                    {user.subjectSpecialty || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6E5057]">Turmas</dt>
                  <dd className="text-right font-semibold text-[#6B1D2F]">
                    {(user.teachingTurmas || []).join(', ') || '—'}
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-8"
        >
          {isStudent && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Nome</label>
                <input
                  type="text"
                  disabled
                  value={user.name}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#F3E9E5]/60 px-3.5 py-2 text-sm text-[#5A343E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Turma</label>
                <input
                  type="text"
                  disabled
                  value={`${user.turma} · ${resolvedCourse}`}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#F3E9E5]/60 px-3.5 py-2 text-sm text-[#5A343E]"
                />
              </div>
            </div>
          )}

          {isTeacher && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Nome</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                    Disciplina
                  </label>
                  <input
                    type="text"
                    list="profile-subjects"
                    value={subjectSpecialty}
                    onChange={(e) => setSubjectSpecialty(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                  <datalist id="profile-subjects">
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5A343E]">
                  Turmas em que dá aula
                </label>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                  {TURMAS.map((t) => {
                    const active = teachingTurmas.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTeachingTurma(t)}
                        className={`rounded-xl border py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                            : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#5A343E]'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                  Diretor(a) de Turma (DT)
                </label>
                <select
                  value={dtTurma}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDtTurma(val);
                    if (val && !teachingTurmas.includes(val)) {
                      setTeachingTurmas((prev) => [...prev, val]);
                    }
                  }}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                >
                  <option value="">Não sou DT</option>
                  {TURMAS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {isManagement && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Nome</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Função</label>
                <select
                  value={managementRole}
                  onChange={(e) => setManagementRole(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A]"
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
            <label className="mb-1 block text-xs font-semibold text-[#5A343E]">Apresentação</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Escreva uma breve apresentação..."
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
              {error}
            </p>
          )}
          {saved && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B1D2F]">
              <Check className="h-4 w-4" />
              Salvo.
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#6B1D2F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#521523] disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>

      {isStudent && studentAlerts.length > 0 && (
        <div className="rounded-2xl border border-[#E8D8D3] bg-white/95 p-5 sm:p-6">
          <StudentProtocolsSection
            alerts={studentAlerts}
            onAlertUpdated={(updated) =>
              setStudentAlerts((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              )
            }
            title="Meus Protocolos · Canal de Ajuda"
            allowReply
            onOpenSupportChannel={onOpenSupportChannel}
          />
        </div>
      )}
    </div>
  );
}
