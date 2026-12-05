import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import { AmbientBackdrop } from './AmbientBackdrop.tsx';
import { BrandLogoMark } from './BrandLogo.tsx';
import {
  TURMA_COURSES,
  findEnrolledStudent,
  getEnrolledStudentsByTurma,
} from '../constants/enrolledStudents2026.ts';
import {
  COLLABORATION_PREFERENCES,
  MANAGEMENT_ROLES,
  SUBJECTS,
  TURMAS,
} from '../constants/schoolData.ts';
import { SkillSectionsPicker } from './SkillSectionsPicker.tsx';
import { OFFICIAL_STAFF_2026, findOfficialStaffByName } from '../constants/staff2026.ts';
import { apiRequest, setStoredToken } from '../lib/api.ts';
import {
  type GoogleSignInResult,
  consumeGoogleRedirectResult,
  signInWithGoogleAccount,
} from '../lib/firebaseAuth.ts';
import type {
  CollaborationPreference,
  SkillId,
  UserProfile,
  UserRole,
} from '../types.ts';

interface AuthPortalProps {
  onAuthenticated: (user: UserProfile) => void;
}

interface GooglePendingState {
  idToken: string;
  accessToken: string | null;
  name: string;
  email: string;
  photoUrl: string;
  lockedRole?: UserRole;
}

interface GoogleAuthApiResponse {
  status: 'authenticated' | 'needs_onboarding';
  token?: string;
  user?: UserProfile;
  googleProfile?: {
    name: string;
    email: string;
    photoUrl: string;
  };
  hints?: {
    lockedRole?: UserRole;
    suggestedRole?: UserRole;
    suggestedManagementRole?: string;
    suggestedTurma?: string;
    suggestedName?: string;
    suggestedSubject?: string;
    suggestedDtTurma?: string;
    suggestedTeachingTurmas?: string[];
  };
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'NR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AuthPortal({ onAuthenticated }: AuthPortalProps) {
  const [step, setStep] = useState<'intro' | 'auth' | 'google-onboarding'>('intro');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('student');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turma, setTurma] = useState('2º A');
  const [dtTurma, setDtTurma] = useState('');
  const [teachingTurmas, setTeachingTurmas] = useState<string[]>(['2º A']);
  const [subjectSpecialty, setSubjectSpecialty] = useState('');
  const [managementRole, setManagementRole] = useState<string>(MANAGEMENT_ROLES[0]);
  const [customManagementRole, setCustomManagementRole] = useState('');

  const [skills, setSkills] = useState<SkillId[]>(['roteiro']);
  const [customSkills, setCustomSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [preference, setPreference] = useState<CollaborationPreference>('equilibrado');
  const [isLeader, setIsLeader] = useState(false);
  const [lgpdAccepted, setLgpdAccepted] = useState(false);

  const [googlePending, setGooglePending] = useState<GooglePendingState | null>(null);
  const [googleAvatarError, setGoogleAvatarError] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStudentEmailInput = email.trim().toLowerCase().endsWith('@aluno.ce.gov.br');
  const effectiveRole: UserRole =
    googlePending?.lockedRole || (mode === 'register' && isStudentEmailInput ? 'student' : role);

  const completeGoogleBackendExchange = async (googleRes: GoogleSignInResult) => {
    const apiRes = await apiRequest<GoogleAuthApiResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        idToken: googleRes.idToken,
        accessToken: googleRes.accessToken,
      }),
    });

    if (apiRes.status === 'authenticated' && apiRes.token && apiRes.user) {
      setStoredToken(apiRes.token);
      onAuthenticated(apiRes.user);
      return;
    }

    if (apiRes.status === 'needs_onboarding') {
      const profile = apiRes.googleProfile;
      const hints = apiRes.hints;
      setGooglePending({
        idToken: googleRes.idToken,
        accessToken: googleRes.accessToken,
        name: profile?.name || googleRes.name,
        email: profile?.email || googleRes.email,
        photoUrl: profile?.photoUrl || googleRes.photoUrl,
        lockedRole: hints?.lockedRole,
      });
      if (hints?.lockedRole) {
        setRole(hints.lockedRole);
      } else if (hints?.suggestedRole) {
        setRole(hints.suggestedRole);
      }
      if (hints?.suggestedManagementRole) {
        setManagementRole(hints.suggestedManagementRole);
      }
      if (hints?.suggestedTurma && TURMAS.includes(hints.suggestedTurma)) {
        setTurma(hints.suggestedTurma);
      }
      setName(hints?.suggestedName || profile?.name || googleRes.name || '');
      setSubjectSpecialty(hints?.suggestedSubject || '');
      setDtTurma(hints?.suggestedDtTurma || '');
      if (hints?.suggestedTeachingTurmas && hints.suggestedTeachingTurmas.length > 0) {
        setTeachingTurmas(hints.suggestedTeachingTurmas);
      }
      setStep('google-onboarding');
    }
  };

  useEffect(() => {
    let active = true;
    consumeGoogleRedirectResult()
      .then((redirectRes) => {
        if (!active || !redirectRes) return;
        setGoogleLoading(true);
        return completeGoogleBackendExchange(redirectRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro no retorno do Google.');
      })
      .finally(() => {
        if (active) setGoogleLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-fill teacher subject when typing a name in register/onboarding
  useEffect(() => {
    if (effectiveRole !== 'teacher' || name.trim().length < 4) return;
    const matched = findOfficialStaffByName(name);
    if (!matched) return;
    if (matched.defaultSubject && !subjectSpecialty) {
      setSubjectSpecialty(matched.defaultSubject);
    }
  }, [name, effectiveRole]);

  const turmaStudents = useMemo(() => getEnrolledStudentsByTurma(turma), [turma]);

  const checkEnrollmentOnScreen =
    (mode === 'register' || step === 'google-onboarding') &&
    effectiveRole === 'student' &&
    name.trim().length >= 3;

  const enrollmentCheck = useMemo(() => {
    if (!checkEnrollmentOnScreen) return null;
    const exact = findEnrolledStudent(name, turma);
    if (exact) {
      return {
        state: 'matched' as const,
        message: `Matrícula confirmada · ${exact.turma} — ${exact.course}`,
      };
    }
    const other = findEnrolledStudent(name);
    if (other) {
      return {
        state: 'wrong_turma' as const,
        message: `Encontrado no ${other.turma}. Selecione essa turma.`,
      };
    }
    return {
      state: 'unmatched' as const,
      message: 'Apenas alunos matriculados em 2026.',
    };
  }, [checkEnrollmentOnScreen, name, turma]);

  const toggleSkill = (id: SkillId) => {
    setSkills((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleTeachingTurma = (t: string) => {
    setTeachingTurmas((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  const addCustomSkill = () => {
    const clean = customSkillInput.trim();
    if (clean.length < 2) return;
    if (!customSkills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCustomSkills((prev) => [...prev, clean.slice(0, 40)].slice(0, 10));
    }
    setCustomSkillInput('');
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    setGoogleAvatarError(false);
    try {
      const googleRes = await signInWithGoogleAccount();
      if (googleRes === 'redirecting') return;
      await completeGoogleBackendExchange(googleRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar pelo Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCompleteGoogleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googlePending) return;
    setError(null);

    if (!lgpdAccepted) {
      setError('Autorize a LGPD para continuar.');
      return;
    }

    const resolvedManagementRole =
      managementRole === '__other__' ? customManagementRole.trim() : managementRole;

    if (effectiveRole === 'management' && resolvedManagementRole.length < 2) {
      setError('Informe sua função na gestão.');
      return;
    }

    if (effectiveRole === 'teacher' && teachingTurmas.length === 0 && !dtTurma) {
      setError('Selecione ao menos uma turma em que você dá aula.');
      return;
    }

    setLoading(true);
    try {
      const apiRes = await apiRequest<GoogleAuthApiResponse>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          idToken: googlePending.idToken,
          accessToken: googlePending.accessToken,
          onboarding: {
            name,
            role: effectiveRole,
            isLeader: effectiveRole === 'student' ? isLeader : false,
            managementRole:
              effectiveRole === 'management' ? resolvedManagementRole : undefined,
            lgpdAccepted,
            turma:
              effectiveRole === 'management'
                ? resolvedManagementRole || 'Gestão Escolar'
                : effectiveRole === 'teacher'
                  ? dtTurma || teachingTurmas[0] || '2º A'
                  : turma,
            dtTurma: effectiveRole === 'teacher' && dtTurma ? dtTurma : undefined,
            teachingTurmas: effectiveRole === 'teacher' ? teachingTurmas : undefined,
            subjectSpecialty: effectiveRole === 'teacher' ? subjectSpecialty : undefined,
          },
        }),
      });

      if (apiRes.status === 'authenticated' && apiRes.token && apiRes.user) {
        setStoredToken(apiRes.token);
        onAuthenticated(apiRes.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao concluir acesso Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && !lgpdAccepted) {
      setError('Autorize a LGPD para continuar.');
      return;
    }

    const resolvedManagementRole =
      managementRole === '__other__' ? customManagementRole.trim() : managementRole;

    if (mode === 'register' && effectiveRole === 'management' && resolvedManagementRole.length < 2) {
      setError('Informe sua função na gestão.');
      return;
    }

    if (mode === 'register' && effectiveRole === 'teacher' && teachingTurmas.length === 0 && !dtTurma) {
      setError('Selecione ao menos uma turma em que você dá aula.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            password,
            role: effectiveRole,
            isLeader: effectiveRole === 'student' ? isLeader : false,
            managementRole:
              effectiveRole === 'management' ? resolvedManagementRole : undefined,
            lgpdAccepted,
            turma:
              effectiveRole === 'management'
                ? resolvedManagementRole || 'Gestão Escolar'
                : effectiveRole === 'teacher'
                  ? dtTurma || teachingTurmas[0] || '2º A'
                  : turma,
            dtTurma: effectiveRole === 'teacher' && dtTurma ? dtTurma : undefined,
            teachingTurmas: effectiveRole === 'teacher' ? teachingTurmas : undefined,
            subjectSpecialty: effectiveRole === 'teacher' ? subjectSpecialty : undefined,
            skills: effectiveRole === 'student' ? skills : [],
            customSkills: effectiveRole === 'student' ? customSkills : [],
            preference: effectiveRole === 'student' ? preference : 'equilibrado',
          }),
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (
    demoRole: 'student' | 'teacher' | 'teacher_dt' | 'management'
  ) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role: demoRole }),
      });
      setStoredToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no acesso rápido.');
    } finally {
      setLoading(false);
    }
  };

  // --- STEP 1: Minimalist Welcome ---
  if (step === 'intro') {
    return (
      <div className="relative isolate flex min-h-screen flex-col items-center justify-center px-5 py-12 text-[#2B141A]">
        <AmbientBackdrop profile="guest" page="intro" />
        <div className="mx-auto w-full max-w-md rounded-3xl border border-[#E8D8D3]/80 bg-white/75 p-7 text-center shadow-xs backdrop-blur-sm sm:p-9">
          <div className="mx-auto mb-5 flex justify-center">
            <BrandLogoMark className="h-20 w-20" />
          </div>
          <h1 className="font-brand text-5xl font-bold tracking-tight text-[#6B1D2F] sm:text-6xl">
            Nossos Ritmos
          </h1>
          <div className="mx-auto my-5 h-px w-16 bg-[#D8BFC4]" />
          <p className="text-xs font-semibold tracking-[0.22em] text-[#5A343E] uppercase">
            EEEP Adriano Nobre · Itapajé — CE
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] px-4 py-3 text-left text-xs font-medium text-[#8B1E2B]"
            >
              {error}
            </div>
          )}

          <div className="mt-9 space-y-3">
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[#D8BFC4] bg-white px-6 py-3.5 text-sm font-semibold text-[#2B141A] shadow-xs transition-colors hover:border-[#6B1D2F] disabled:opacity-60"
            >
              <GoogleIcon />
              <span>{googleLoading ? 'Conectando...' : 'Entrar pelo Google'}</span>
            </button>

            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setStep('auth');
                }}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-[#D8BFC4] bg-white px-6 py-3.5 text-sm font-semibold text-[#6B1D2F] transition-colors hover:border-[#6B1D2F] sm:flex-1"
              >
                Entrar com e-mail
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setStep('auth');
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6B1D2F] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] sm:flex-1"
              >
                <span>Criar conta</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- STEP 1.5: Google First-Time Onboarding ---
  if (step === 'google-onboarding' && googlePending) {
    const isLockedStudent = googlePending.lockedRole === 'student';

    return (
      <div className="relative isolate flex min-h-screen flex-col items-center justify-center px-4 py-8 text-[#2B141A]">
        <AmbientBackdrop profile="guest" page="google-onboarding" />
        <div className="w-full max-w-[470px]">
          <div className="mb-5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setStep('intro');
                setGooglePending(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E5057] hover:text-[#6B1D2F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </button>
            <span className="inline-flex items-center gap-2 font-brand text-lg font-bold text-[#6B1D2F]">
              <BrandLogoMark className="h-7 w-7" />
              <span>Nossos Ritmos</span>
            </span>
            <span className="text-[11px] font-medium text-[#6E5057]">EEEP Adriano Nobre</span>
          </div>

          <div className="rounded-3xl border border-[#E8D8D3] bg-white p-6 sm:p-7">
            <div className="flex items-center gap-3.5 border-b border-[#F3E9E5] pb-4">
              {googlePending.photoUrl && !googleAvatarError ? (
                <img
                  src={googlePending.photoUrl}
                  alt={googlePending.name || 'Google'}
                  referrerPolicy="no-referrer"
                  onError={() => setGoogleAvatarError(true)}
                  className="h-12 w-12 shrink-0 rounded-full border border-[#E8D8D3] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E8D8D3] bg-[#FBF3F4] text-sm font-bold text-[#6B1D2F]">
                  {getInitials(googlePending.name || googlePending.email)}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#2B141A]">
                  {googlePending.name || 'Conta Google'}
                </p>
                <p className="truncate text-xs text-[#6E5057]">{googlePending.email}</p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] px-3.5 py-2.5 text-xs font-medium text-[#8B1E2B]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleCompleteGoogleOnboarding} className="mt-4 space-y-3.5">
              {isLockedStudent ? (
                <div className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3.5 py-2 text-xs font-semibold text-[#6B1D2F]">
                  Conta institucional @aluno.ce.gov.br · Acesso de Estudante
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'student', label: 'Estudante' },
                      { id: 'teacher', label: 'Professor(a)' },
                      { id: 'management', label: 'Gestão' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        effectiveRole === item.id
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                          : 'border-[#E8D8D3] bg-white text-[#6E5057] hover:border-[#C4838A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {effectiveRole === 'student' && (
                <select
                  aria-label="Turma"
                  value={turma}
                  onChange={(e) => setTurma(e.target.value)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                >
                  {TURMAS.map((t) => (
                    <option key={t} value={t}>
                      {t} · {TURMA_COURSES[t]}
                    </option>
                  ))}
                </select>
              )}

              <div>
                <input
                  type="text"
                  required
                  list={
                    effectiveRole === 'student'
                      ? 'google-enrolled-turma-students'
                      : effectiveRole === 'teacher'
                        ? 'google-official-teachers'
                        : undefined
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    effectiveRole === 'student' ? 'Nome completo (matrícula 2026)' : 'Nome completo'
                  }
                  aria-label="Nome completo"
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
                {effectiveRole === 'teacher' && (
                  <datalist id="google-official-teachers">
                    {OFFICIAL_STAFF_2026.filter((s) => s.defaultRole === 'teacher').map((t) => (
                      <option key={t.number} value={t.name} />
                    ))}
                  </datalist>
                )}
                {effectiveRole === 'student' && (
                  <>
                    <datalist id="google-enrolled-turma-students">
                      {turmaStudents.map((st) => (
                        <option key={`${st.turma}-${st.number}`} value={st.name} />
                      ))}
                    </datalist>
                    {enrollmentCheck && (
                      <p
                        className={`mt-1.5 text-[11px] font-medium ${
                          enrollmentCheck.state === 'matched'
                            ? 'text-[#1F4A3A]'
                            : enrollmentCheck.state === 'wrong_turma'
                              ? 'text-[#8B1E2B]'
                              : 'text-[#6E5057]'
                        }`}
                      >
                        {enrollmentCheck.message}
                      </p>
                    )}
                  </>
                )}
              </div>

              {effectiveRole === 'student' && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-xs text-[#2B141A]">
                  <input
                    type="checkbox"
                    checked={isLeader}
                    onChange={(e) => setIsLeader(e.target.checked)}
                    className="h-4 w-4 rounded border-[#C4838A] accent-[#6B1D2F]"
                  />
                  <span>Sou líder da turma</span>
                </label>
              )}

              {effectiveRole === 'teacher' && (
                <div className="space-y-3">
                  <input
                    type="text"
                    list="google-official-subjects"
                    value={subjectSpecialty}
                    onChange={(e) => setSubjectSpecialty(e.target.value)}
                    placeholder="Disciplina"
                    aria-label="Disciplina"
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                  <datalist id="google-official-subjects">
                    {SUBJECTS.map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                  </datalist>

                  <div className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3">
                    <p className="mb-2 text-xs font-semibold text-[#5A343E]">
                      Turmas em que dá aula ({teachingTurmas.length})
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {TURMAS.map((t) => {
                        const active = teachingTurmas.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleTeachingTurma(t)}
                            className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                                : 'border-[#E8D8D3] bg-white text-[#5A343E]'
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <select
                    aria-label="Diretor de Turma"
                    value={dtTurma}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDtTurma(val);
                      if (val && !teachingTurmas.includes(val)) {
                        setTeachingTurmas((prev) => [...prev, val]);
                      }
                    }}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  >
                    <option value="">Diretor(a) de Turma? (Opcional)</option>
                    {TURMAS.map((t) => (
                      <option key={t} value={t}>
                        DT do {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {effectiveRole === 'management' && (
                <div className="space-y-2 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5">
                  <select
                    value={managementRole}
                    onChange={(e) => setManagementRole(e.target.value)}
                    aria-label="Função na Gestão"
                    className="w-full rounded-xl border border-[#E8D8D3] bg-white px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                  >
                    {MANAGEMENT_ROLES.map((mRole) => (
                      <option key={mRole} value={mRole}>
                        {mRole}
                      </option>
                    ))}
                    <option value="__other__">Outro cargo</option>
                  </select>
                  {managementRole === '__other__' && (
                    <input
                      type="text"
                      required
                      value={customManagementRole}
                      onChange={(e) => setCustomManagementRole(e.target.value)}
                      placeholder="Cargo"
                      className="w-full rounded-xl border border-[#E8D8D3] bg-white px-3.5 py-2 text-sm text-[#2B141A]"
                    />
                  )}
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-3 text-[11px] leading-relaxed text-[#5A343E]">
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C4838A] accent-[#6B1D2F]"
                />
                <span>Autorizo o uso dos dados escolares conforme a LGPD e a LDB.</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6B1D2F] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
              >
                <span>{loading ? 'Validando...' : 'Concluir entrada'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STEP 2: Minimalist Login / Cadastro ---
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center px-4 py-8 text-[#2B141A]">
      <AmbientBackdrop profile="guest" page="auth" />
      <div className="w-full max-w-[470px]">
        <div className="mb-5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setStep('intro');
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E5057] hover:text-[#6B1D2F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Início</span>
          </button>
          <span className="inline-flex items-center gap-2 font-brand text-lg font-bold text-[#6B1D2F]">
            <BrandLogoMark className="h-7 w-7" />
            <span>Nossos Ritmos</span>
          </span>
          <span className="text-[11px] font-medium text-[#6E5057]">EEEP Adriano Nobre</span>
        </div>

        <div className="rounded-3xl border border-[#E8D8D3] bg-white p-6 sm:p-7">
          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={handleGoogleSignIn}
            className="mb-5 flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[#D8BFC4] bg-[#FBF8F6] px-4 py-2.5 text-sm font-semibold text-[#2B141A] transition-colors hover:border-[#6B1D2F] hover:bg-white disabled:opacity-60"
          >
            <GoogleIcon />
            <span>{googleLoading ? 'Conectando...' : 'Entrar pelo Google'}</span>
          </button>

          <div className="relative mb-5 flex items-center">
            <div className="flex-1 border-t border-[#EFE4E0]" />
            <span className="px-3 text-[11px] font-medium text-[#8C6D73]">ou e-mail</span>
            <div className="flex-1 border-t border-[#EFE4E0]" />
          </div>

          <div
            role="tablist"
            aria-label="Modo de acesso"
            className="mb-6 grid grid-cols-2 gap-1 rounded-2xl bg-[#F6EFEA] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[#6B1D2F] shadow-xs'
                  : 'text-[#6E5057] hover:text-[#2B141A]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-[#6B1D2F] shadow-xs'
                  : 'text-[#6E5057] hover:text-[#2B141A]'
              }`}
            >
              Criar conta
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-[#E6B3BA] bg-[#FDF2F4] px-3.5 py-2.5 text-xs font-medium text-[#8B1E2B]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                {isStudentEmailInput ? (
                  <div className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3.5 py-2 text-xs font-semibold text-[#6B1D2F]">
                    Domínio @aluno.ce.gov.br · Acesso de Estudante
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'student', label: 'Estudante' },
                        { id: 'teacher', label: 'Professor(a)' },
                        { id: 'management', label: 'Gestão' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setRole(item.id)}
                        className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          effectiveRole === item.id
                            ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                            : 'border-[#E8D8D3] bg-white text-[#6E5057] hover:border-[#C4838A]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}

                {effectiveRole === 'student' && (
                  <select
                    id="reg-turma"
                    aria-label="Turma"
                    value={turma}
                    onChange={(e) => setTurma(e.target.value)}
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  >
                    {TURMAS.map((t) => (
                      <option key={t} value={t}>
                        {t} · {TURMA_COURSES[t]}
                      </option>
                    ))}
                  </select>
                )}

                <div>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    list={
                      effectiveRole === 'student'
                        ? 'enrolled-turma-students'
                        : effectiveRole === 'teacher'
                          ? 'reg-official-teachers'
                          : undefined
                    }
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      effectiveRole === 'student'
                        ? 'Nome completo (matrícula 2026)'
                        : 'Nome completo'
                    }
                    aria-label="Nome completo"
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                  />
                  {effectiveRole === 'teacher' && (
                    <datalist id="reg-official-teachers">
                      {OFFICIAL_STAFF_2026.filter((s) => s.defaultRole === 'teacher').map((t) => (
                        <option key={t.number} value={t.name} />
                      ))}
                    </datalist>
                  )}
                  {effectiveRole === 'student' && (
                    <>
                      <datalist id="enrolled-turma-students">
                        {turmaStudents.map((st) => (
                          <option key={`${st.turma}-${st.number}`} value={st.name} />
                        ))}
                      </datalist>
                      {enrollmentCheck && (
                        <p
                          className={`mt-1.5 text-[11px] font-medium ${
                            enrollmentCheck.state === 'matched'
                              ? 'text-[#1F4A3A]'
                              : enrollmentCheck.state === 'wrong_turma'
                                ? 'text-[#8B1E2B]'
                                : 'text-[#6E5057]'
                          }`}
                        >
                          {enrollmentCheck.message}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {effectiveRole === 'management' && (
                  <div className="space-y-2 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5">
                    <select
                      id="reg-management-role"
                      value={managementRole}
                      onChange={(e) => setManagementRole(e.target.value)}
                      className="w-full rounded-xl border border-[#E8D8D3] bg-white px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                    >
                      {MANAGEMENT_ROLES.map((mRole) => (
                        <option key={mRole} value={mRole}>
                          {mRole}
                        </option>
                      ))}
                      <option value="__other__">Outro cargo</option>
                    </select>
                    {managementRole === '__other__' && (
                      <input
                        type="text"
                        required
                        value={customManagementRole}
                        onChange={(e) => setCustomManagementRole(e.target.value)}
                        placeholder="Digite seu cargo"
                        className="w-full rounded-xl border border-[#E8D8D3] bg-white px-3.5 py-2 text-sm text-[#2B141A]"
                      />
                    )}
                  </div>
                )}

                {effectiveRole === 'teacher' && (
                  <div className="space-y-3">
                    <input
                      id="reg-subject"
                      type="text"
                      list="reg-official-subjects"
                      value={subjectSpecialty}
                      onChange={(e) => setSubjectSpecialty(e.target.value)}
                      placeholder="Disciplina"
                      aria-label="Disciplina"
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                    />
                    <datalist id="reg-official-subjects">
                      {SUBJECTS.map((sub) => (
                        <option key={sub} value={sub} />
                      ))}
                    </datalist>
                    <div className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3">
                      <p className="mb-2 text-xs font-semibold text-[#5A343E]">
                        Turmas em que dá aula ({teachingTurmas.length})
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {TURMAS.map((t) => {
                          const active = teachingTurmas.includes(t);
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleTeachingTurma(t)}
                              className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                                  : 'border-[#E8D8D3] bg-white text-[#5A343E]'
                              }`}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <select
                      id="reg-dt-turma"
                      aria-label="Diretor de Turma"
                      value={dtTurma}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDtTurma(val);
                        if (val && !teachingTurmas.includes(val)) {
                          setTeachingTurmas((prev) => [...prev, val]);
                        }
                      }}
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                    >
                      <option value="">Diretor(a) de Turma? (Opcional)</option>
                      {TURMAS.map((t) => (
                        <option key={t} value={t}>
                          DT do {t}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}

            <input
              id="auth-email"
              type="text"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail institucional"
              aria-label="E-mail institucional"
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />

            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 6 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Senha (mín. 6 caracteres)' : 'Senha'}
              aria-label="Senha"
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />

            {mode === 'register' && effectiveRole === 'student' && (
              <div className="space-y-3 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5">
                <p className="text-xs font-semibold text-[#2B141A]">Habilidades</p>
                <SkillSectionsPicker
                  selected={skills}
                  onToggle={toggleSkill}
                  variant="compact"
                />

                <div className="flex gap-1.5">
                  <input
                    id="reg-custom-skill"
                    type="text"
                    value={customSkillInput}
                    onChange={(e) => setCustomSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomSkill();
                      }
                    }}
                    placeholder="Outra habilidade (opcional)"
                    className="flex-1 rounded-xl border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs text-[#2B141A] placeholder:text-[#9A7F85] focus:border-[#6B1D2F] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomSkill}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#C4838A] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#6B1D2F]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {customSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {customSkills.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C4838A] bg-[#FBF3F4] px-2 py-0.5 text-[11px] font-medium text-[#6B1D2F]"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomSkills((prev) => prev.filter((s) => s !== item))
                          }
                          aria-label={`Remover ${item}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <select
                  aria-label="Preferência de colaboração"
                  value={preference}
                  onChange={(e) => setPreference(e.target.value as CollaborationPreference)}
                  className="w-full rounded-xl border border-[#E8D8D3] bg-white px-3 py-2 text-xs text-[#2B141A]"
                >
                  {COLLABORATION_PREFERENCES.map((pref) => (
                    <option key={pref.id} value={pref.id}>
                      {pref.label}
                    </option>
                  ))}
                </select>

                <label className="flex cursor-pointer items-center gap-2.5 border-t border-[#E8D8D3] pt-2.5 text-xs text-[#2B141A]">
                  <input
                    type="checkbox"
                    checked={isLeader}
                    onChange={(e) => setIsLeader(e.target.checked)}
                    className="h-4 w-4 rounded border-[#C4838A] accent-[#6B1D2F]"
                  />
                  <span>Sou líder da turma</span>
                </label>
              </div>
            )}

            {mode === 'register' && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-3 text-[11px] leading-relaxed text-[#5A343E]">
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C4838A] accent-[#6B1D2F]"
                />
                <span>Autorizo o uso dos dados escolares conforme a LGPD e a LDB.</span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6B1D2F] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
            >
              <span>
                {loading ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar conta'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 border-t border-[#EFE4E0] pt-4 text-center">
            <p className="mb-2 text-[11px] font-medium text-[#6E5057]">Acesso rápido</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('student')}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 text-xs font-semibold text-[#2B141A] hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
              >
                Estudante
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('teacher')}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 text-xs font-semibold text-[#2B141A] hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
              >
                Professor
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('teacher_dt')}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 text-xs font-semibold text-[#2B141A] hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
              >
                Prof. DT
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('management')}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 text-xs font-semibold text-[#6B1D2F] hover:border-[#6B1D2F]"
              >
                Milca
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
