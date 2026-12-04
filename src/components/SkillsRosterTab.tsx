import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, Plus, Search, UserPlus, Users, X } from 'lucide-react';
import {
  TURMA_COURSES,
  getEnrolledStudentsByTurma,
} from '../constants/enrolledStudents2026.ts';
import {
  COLLABORATION_PREFERENCES,
  SKILL_MAP,
  SKILLS,
  TURMAS,
} from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  CollaborationPreference,
  EnrolledRosterStatusItem,
  SkillId,
  StudentRosterItem,
  TurmaOverviewItem,
  UserProfile,
} from '../types.ts';

interface SkillsRosterTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  mode?: 'my-skills' | 'classmates' | 'staff-full';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'NR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function StudentAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const [imgError, setImgError] = useState(false);

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={`Foto de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="h-9 w-9 shrink-0 rounded-full border border-[#E8D8D3] object-cover"
      />
    );
  }

  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E8D8D3] bg-[#FBF3F4] text-xs font-bold text-[#6B1D2F]">
      {getInitials(name)}
    </div>
  );
}

export function SkillsRosterTab({
  user,
  onUserUpdated,
  mode = user.role === 'student' ? 'my-skills' : 'staff-full',
}: SkillsRosterTabProps) {
  const isStudent = user.role === 'student';
  const isStaff = user.role === 'teacher' || user.role === 'management';

  const [mySkills, setMySkills] = useState<SkillId[]>(user.skills || []);
  const [myCustomSkills, setMyCustomSkills] = useState<string[]>(
    user.customSkills || []
  );
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [myPreference, setMyPreference] = useState<CollaborationPreference>(
    user.preference || 'equilibrado'
  );
  const [myBio, setMyBio] = useState(user.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Staff sub-menu: Estudantes | Lista 2026 | 12 Turmas | Incluir
  const [staffSubTab, setStaffSubTab] = useState<
    'registered' | 'official' | 'turmas' | 'add'
  >('registered');

  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [officialRoster, setOfficialRoster] = useState<EnrolledRosterStatusItem[]>([]);
  const [turmaOverview, setTurmaOverview] = useState<TurmaOverviewItem[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [turmaFilter, setTurmaFilter] = useState<string>(
    isStudent ? user.turma : user.role === 'management' ? '' : user.turma || '2º A'
  );
  const [skillFilter, setSkillFilter] = useState<SkillId | ''>('');
  const [onlyLeaders, setOnlyLeaders] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Teacher / Management manual student addition
  const [newName, setNewName] = useState('');
  const [newTurma, setNewTurma] = useState(
    user.turma && TURMAS.includes(user.turma) ? user.turma : '2º A'
  );
  const [newSkills, setNewSkills] = useState<SkillId[]>(['roteiro']);
  const [newCustomSkill, setNewCustomSkill] = useState('');
  const [newPref, setNewPref] = useState<CollaborationPreference>('equilibrado');
  const [addingStudent, setAddingStudent] = useState(false);
  const [addStudentError, setAddStudentError] = useState<string | null>(null);
  const [addStudentSuccess, setAddStudentSuccess] = useState<string | null>(null);

  const loadStudents = async () => {
    if (isStudent && mode === 'my-skills') {
      setLoadingRoster(false);
      return;
    }

    setLoadingRoster(true);
    try {
      const effectiveTurma = isStudent ? user.turma : turmaFilter;
      const qs = effectiveTurma ? `?turma=${encodeURIComponent(effectiveTurma)}` : '';
      const [rosterRes, overviewRes, officialRes] = await Promise.all([
        apiRequest<{ students: StudentRosterItem[] }>(`/api/students${qs}`),
        isStaff
          ? apiRequest<{ overview: TurmaOverviewItem[] }>('/api/turmas/overview')
          : Promise.resolve({ overview: [] as TurmaOverviewItem[] }),
        isStaff
          ? apiRequest<{ roster: EnrolledRosterStatusItem[] }>(`/api/enrollment/roster${qs}`)
          : Promise.resolve({ roster: [] as EnrolledRosterStatusItem[] }),
      ]);
      setStudents(rosterRes.students);
      if (overviewRes.overview.length > 0) {
        setTurmaOverview(overviewRes.overview);
      }
      if (isStaff) {
        setOfficialRoster(officialRes.roster);
      }
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [turmaFilter, mode, user.turma]);

  const toggleMySkill = (id: SkillId) => {
    setMySkills((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
    setProfileSavedMsg(null);
  };

  const handleAddCustomSkill = () => {
    const clean = customSkillInput.trim();
    if (clean.length < 2) return;
    if (!myCustomSkills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setMyCustomSkills((prev) => [...prev, clean.slice(0, 40)].slice(0, 10));
      setProfileSavedMsg(null);
    }
    setCustomSkillInput('');
  };

  const handleRemoveCustomSkill = (item: string) => {
    setMyCustomSkills((prev) => prev.filter((s) => s !== item));
    setProfileSavedMsg(null);
  };

  const handleSaveMySkills = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile/skills', {
        method: 'PUT',
        body: JSON.stringify({
          skills: mySkills,
          customSkills: myCustomSkills,
          preference: myPreference,
          bio: myBio,
        }),
      });
      onUserUpdated(res.user);
      setProfileSavedMsg('Suas habilidades foram atualizadas para os próximos sorteios.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddingStudent(true);
    setAddStudentError(null);
    setAddStudentSuccess(null);
    try {
      const extraList = newCustomSkill
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      await apiRequest('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          turma: newTurma,
          skills: newSkills,
          customSkills: extraList,
          preference: newPref,
        }),
      });
      setAddStudentSuccess(`${newName.trim()} incluído(a) no ${newTurma}.`);
      setNewName('');
      setNewSkills(['roteiro']);
      setNewCustomSkill('');
      setTurmaFilter(newTurma);
      setStaffSubTab('registered');
    } catch (err) {
      setAddStudentError(
        err instanceof Error ? err.message : 'Não foi possível incluir o estudante.'
      );
    } finally {
      setAddingStudent(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (isStudent && st.turma !== user.turma) return false;
      if (onlyLeaders && !st.isLeader) return false;
      if (skillFilter && !st.skills.includes(skillFilter)) return false;
      if (q) {
        const matchName = st.name.toLowerCase().includes(q);
        const matchBio = st.bio.toLowerCase().includes(q);
        const matchCustom = (st.customSkills || []).some((cs) =>
          cs.toLowerCase().includes(q)
        );
        if (!matchName && !matchBio && !matchCustom) return false;
      }
      return true;
    });
  }, [students, skillFilter, onlyLeaders, searchQuery, isStudent, user.turma]);

  const prefLabel = (pref: CollaborationPreference) => {
    if (pref === 'apresentacao') return 'Apresentação / Oratória';
    if (pref === 'bastidores') return 'Bastidores / Produção';
    return 'Flexível';
  };

  // --- STUDENT VIEW 1: Minhas Habilidades (clean, zero clutter) ---
  if (isStudent && mode === 'my-skills') {
    return (
      <div className="space-y-6">
        <div className="border-b border-[#E8D8D3] pb-5">
          <p className="text-xs font-semibold text-[#6B1D2F]">
            EEEP Adriano Nobre · {user.turma} ({user.course || TURMA_COURSES[user.turma] || ''})
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Minhas Habilidades
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Marque seus pontos fortes para que o sorteio combine você com colegas de habilidades complementares da sua turma.
          </p>
        </div>

        <form
          onSubmit={handleSaveMySkills}
          className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6"
        >
          <div className="flex flex-col justify-between gap-2 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Talentos de {user.name}
              </h2>
              <p className="text-xs text-[#6E5057]">
                Selecione as áreas em que você manda bem e adicione outros talentos abaixo.
              </p>
            </div>
            <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
              {mySkills.length + myCustomSkills.length} selecionada
              {mySkills.length + myCustomSkills.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {SKILLS.map((skill) => {
              const selected = mySkills.includes(skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => toggleMySkill(skill.id)}
                  className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                      : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#C4838A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{skill.label}</span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-[#6B1D2F]" />}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed opacity-80">
                    {skill.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-5 rounded-2xl border border-[#E8D8D3] bg-[#FBF8F6] p-4">
            <label
              htmlFor="custom-skill-input"
              className="block text-xs font-semibold text-[#5A343E]"
            >
              Outras habilidades suas (opcional)
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                id="custom-skill-input"
                type="text"
                value={customSkillInput}
                onChange={(e) => setCustomSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSkill();
                  }
                }}
                placeholder="Ex.: Libras, Violão, Programação, Maquiagem cênica..."
                className="flex-1 rounded-xl border border-[#E8D8D3] bg-white px-3.5 py-2 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomSkill}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C4838A] bg-white px-4 py-2 text-xs font-semibold text-[#6B1D2F] transition-colors hover:bg-[#FBF3F4]"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar habilidade</span>
              </button>
            </div>

            {myCustomSkills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {myCustomSkills.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4838A] bg-white px-3 py-1 text-xs font-semibold text-[#6B1D2F]"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomSkill(item)}
                      aria-label={`Remover ${item}`}
                      className="text-[#9D7F85] hover:text-[#2B141A]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[#F3E9E5] pt-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="mb-2 text-xs font-semibold text-[#5A343E]">
                Como você prefere colaborar em equipe?
              </p>
              <div className="space-y-2">
                {COLLABORATION_PREFERENCES.map((pref) => (
                  <button
                    key={pref.id}
                    type="button"
                    onClick={() => setMyPreference(pref.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      myPreference === pref.id
                        ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                        : 'border-[#E8D8D3] bg-white text-[#45272F] hover:border-[#C4838A]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{pref.label}</div>
                    <div className="mt-0.5 text-xs opacity-80">{pref.description}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 lg:col-span-6">
              <div>
                <label
                  htmlFor="student-bio"
                  className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
                >
                  Breve apresentação para seus colegas da turma
                </label>
                <textarea
                  id="student-bio"
                  rows={4}
                  value={myBio}
                  onChange={(e) => setMyBio(e.target.value)}
                  placeholder="Ex.: Sou tímido(a) na hora de falar na frente da sala, mas adoro escrever o roteiro e montar os slides."
                  className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                {profileSavedMsg ? (
                  <span className="text-xs font-semibold text-[#6B1D2F]">
                    {profileSavedMsg}
                  </span>
                ) : (
                  <span className="text-xs text-[#6E5057]">
                    Turma: <strong className="text-[#2B141A]">{user.turma}</strong>
                    {user.isLeader && ' · Líder da turma'}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-xl bg-[#6B1D2F] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60 whitespace-nowrap"
                >
                  {savingProfile ? 'Salvando...' : 'Salvar minhas habilidades'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // --- STUDENT VIEW 2: Minha Turma ONLY (zero visibility into other turmas) ---
  if (isStudent && mode === 'classmates') {
    return (
      <div className="space-y-6">
        <div className="border-b border-[#E8D8D3] pb-5">
          <p className="text-xs font-semibold text-[#6B1D2F]">
            EEEP Adriano Nobre · {user.course || TURMA_COURSES[user.turma] || ''}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Minha Turma — {user.turma}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Veja os colegas e habilidades cadastradas apenas na sua turma ({user.turma}).
          </p>
        </div>

        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-[#6B1D2F]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#2B141A]">
                  Colegas do {user.turma}
                </h2>
                <p className="text-xs text-[#6E5057]">
                  <span className="tabular-nums font-semibold text-[#2B141A]">
                    {filteredStudents.length}
                  </span>{' '}
                  estudante{filteredStudents.length === 1 ? '' : 's'} cadastrado
                  {filteredStudents.length === 1 ? '' : 's'} na sua turma
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E5057]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar colega..."
                  className="w-44 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 pr-3 pl-8 text-xs text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                aria-label="Filtrar por habilidade"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value as SkillId | '')}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B1D2F] focus:border-[#6B1D2F] focus:outline-none"
              >
                <option value="">Todas as habilidades</option>
                {SKILLS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingRoster ? (
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-14 animate-pulse rounded-xl bg-[#F3E9E5]" />
              ))}
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6E5057]">
              Nenhum colega encontrado no {user.turma} com esses filtros.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#F3E9E5]">
              {filteredStudents.map((st) => {
                const allLabels = [
                  ...st.skills.map((s) => SKILL_MAP[s]?.shortLabel || s),
                  ...(st.customSkills || []),
                ];
                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <StudentAvatar name={st.name} photoUrl={st.photoUrl} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="text-sm font-semibold text-[#2B141A]">
                            {st.name}
                            {st.isLeader && (
                              <span className="ml-1.5 text-xs font-semibold text-[#6B1D2F]">
                                (Líder da turma)
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-[#6E5057]">
                            {prefLabel(st.preference)}
                          </span>
                        </div>
                        {st.bio && (
                          <p className="mt-0.5 truncate text-xs text-[#6E5057]">{st.bio}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-xs font-medium text-[#6B1D2F] sm:max-w-xs sm:text-right">
                      {allLabels.length > 0
                        ? allLabels.join(' · ')
                        : 'Sem habilidades marcadas ainda'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // --- STAFF VIEW (Teachers & Management): Clean sub-tabs instead of vertical stack ---
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E8D8D3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#6B1D2F]">
            EEEP Adriano Nobre · Visão Institucional 2026
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
            Turmas, Habilidades e Líderes
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
            Navegue pelas abas abaixo para consultar habilidades por turma, lista oficial de 521 alunos ou incluir estudantes.
          </p>
        </div>
      </div>

      {/* Organized horizontal sub-tabs */}
      <div
        role="tablist"
        aria-label="Menus de turmas e estudantes"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E8D8D3] bg-white p-1.5"
      >
        {(
          [
            { id: 'registered', label: `Cadastrados (${filteredStudents.length})` },
            { id: 'official', label: `Lista Oficial 2026 (${officialRoster.length})` },
            { id: 'turmas', label: '12 Turmas e Líderes' },
            { id: 'add', label: 'Incluir Estudante' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={staffSubTab === tab.id}
            onClick={() => setStaffSubTab(tab.id)}
            className={`flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              staffSubTab === tab.id
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {addStudentSuccess && (
        <div className="rounded-2xl border border-[#A7CFC0] bg-[#F2F8F5] px-4 py-2.5 text-xs font-semibold text-[#1F4A3A]">
          {addStudentSuccess}
        </div>
      )}

      {/* SUB-TAB 1: 12 Turmas Overview */}
      {staffSubTab === 'turmas' && (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-2 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 text-[#6B1D2F]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#2B141A]">
                  12 Turmas e Cursos Técnicos (2026)
                </h2>
                <p className="text-xs text-[#6E5057]">
                  Clique em uma turma para abrir os estudantes e habilidades dela.
                </p>
              </div>
            </div>
            <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
              {turmaOverview.filter((t) => t.leaderName).length}/12 turmas com líder
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {turmaOverview.map((item) => (
              <button
                key={item.turma}
                type="button"
                onClick={() => {
                  setTurmaFilter(item.turma);
                  setStaffSubTab('registered');
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  turmaFilter === item.turma
                    ? 'border-[#6B1D2F] bg-[#FBF3F4]'
                    : 'border-[#E8D8D3] bg-[#FBF8F6] hover:border-[#C4838A]'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-base font-bold text-[#2B141A]">
                    {item.turma}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                    {item.studentCount}/{item.enrolledCount}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#5A343E]">
                  {item.course}
                </p>
                <p className="mt-1.5 truncate text-xs font-medium text-[#6E5057]">
                  {item.leaderName ? `Líder: ${item.leaderName}` : 'Sem líder cadastrado'}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* SUB-TAB 2: Incluir Estudante */}
      {staffSubTab === 'add' && (
        <form
          onSubmit={handleAddStudent}
          className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 border-b border-[#F3E9E5] pb-4">
            <UserPlus className="h-5 w-5 text-[#6B1D2F]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Incluir estudante na lista da turma
              </h2>
              <p className="text-xs text-[#6E5057]">
                Útil para incluir alunos matriculados em 2026 que ainda não acessaram o aplicativo no momento do sorteio.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                Nome do(a) estudante (matrícula 2026)
              </label>
              <input
                type="text"
                required
                list="staff-add-enrolled-students"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Selecione ou digite o nome completo..."
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
              />
              <datalist id="staff-add-enrolled-students">
                {getEnrolledStudentsByTurma(newTurma).map((st) => (
                  <option key={`${st.turma}-${st.number}`} value={st.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                Turma
              </label>
              <select
                value={newTurma}
                onChange={(e) => setNewTurma(e.target.value)}
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A]"
              >
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
                Perfil nos trabalhos
              </label>
              <select
                value={newPref}
                onChange={(e) => setNewPref(e.target.value as CollaborationPreference)}
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A]"
              >
                {COLLABORATION_PREFERENCES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-[#5A343E]">
              Habilidades principais
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {SKILLS.map((skill) => {
                const active = newSkills.includes(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() =>
                      setNewSkills((prev) =>
                        prev.includes(skill.id)
                          ? prev.filter((s) => s !== skill.id)
                          : [...prev, skill.id]
                      )
                    }
                    className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-medium ${
                      active
                        ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                        : 'border-[#E8D8D3] bg-white text-[#6E5057]'
                    }`}
                  >
                    <span className="truncate">{skill.shortLabel}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-[#5A343E]">
              Outras habilidades (opcional, separadas por vírgula)
            </label>
            <input
              type="text"
              value={newCustomSkill}
              onChange={(e) => setNewCustomSkill(e.target.value)}
              placeholder="Ex.: Libras, Teatro, Violão..."
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A]"
            />
          </div>

          {addStudentError && (
            <p className="mt-3 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
              {addStudentError}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={addingStudent}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6B1D2F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#521523]"
            >
              <Plus className="h-4 w-4" />
              <span>{addingStudent ? 'Adicionando...' : 'Salvar estudante na turma'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SUB-TABS 3 & 4: Cadastrados OR Lista Oficial 2026 */}
      {(staffSubTab === 'registered' || staffSubTab === 'official') && (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#F3E9E5] pb-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-[#6B1D2F]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#2B141A]">
                  {staffSubTab === 'official'
                    ? `Relação Oficial 2026${turmaFilter ? ` — ${turmaFilter}` : ''}`
                    : `Estudantes e Habilidades${turmaFilter ? ` — ${turmaFilter}` : ''}`}
                </h2>
                <p className="text-xs text-[#6E5057]">
                  {staffSubTab === 'official' ? (
                    <>
                      <span className="tabular-nums font-semibold text-[#2B141A]">
                        {
                          officialRoster.filter(
                            (r) =>
                              !searchQuery.trim() ||
                              r.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
                          ).length
                        }
                      </span>{' '}
                      matriculados · {turmaFilter ? TURMA_COURSES[turmaFilter] : 'Todos os cursos'}
                    </>
                  ) : (
                    <>
                      <span className="tabular-nums font-semibold text-[#2B141A]">
                        {filteredStudents.length}
                      </span>{' '}
                      estudante{filteredStudents.length === 1 ? '' : 's'} cadastrado
                      {filteredStudents.length === 1 ? '' : 's'}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E5057]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar estudante..."
                  className="w-44 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 pr-3 pl-8 text-xs text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none sm:w-52"
                />
              </div>

              <select
                aria-label="Filtrar por turma"
                value={turmaFilter}
                onChange={(e) => setTurmaFilter(e.target.value)}
                className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
              >
                <option value="">Todas as turmas</option>
                {TURMAS.map((t) => (
                  <option key={t} value={t}>
                    {t} · {TURMA_COURSES[t]}
                  </option>
                ))}
              </select>

              {staffSubTab === 'registered' && (
                <>
                  <select
                    aria-label="Filtrar por habilidade"
                    value={skillFilter}
                    onChange={(e) => setSkillFilter(e.target.value as SkillId | '')}
                    className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#6B1D2F] focus:border-[#6B1D2F] focus:outline-none"
                  >
                    <option value="">Todas as habilidades</option>
                    {SKILLS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shortLabel}
                      </option>
                    ))}
                  </select>

                  {user.role === 'management' && (
                    <button
                      type="button"
                      onClick={() => setOnlyLeaders((prev) => !prev)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        onlyLeaders
                          ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                          : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#5A343E] hover:border-[#C4838A]'
                      }`}
                    >
                      Somente líderes
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {loadingRoster ? (
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-14 animate-pulse rounded-xl bg-[#F3E9E5]" />
              ))}
            </div>
          ) : staffSubTab === 'official' ? (
            <div className="mt-4 divide-y divide-[#F3E9E5]">
              {officialRoster
                .filter(
                  (r) =>
                    !searchQuery.trim() ||
                    r.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
                    r.course.toLowerCase().includes(searchQuery.trim().toLowerCase())
                )
                .map((item) => (
                  <div
                    key={`${item.turma}-${item.number}`}
                    className="flex flex-col justify-between gap-1.5 py-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="tabular-nums text-xs font-semibold text-[#9D7F85]">
                        {String(item.number).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-semibold text-[#2B141A]">
                        {item.name}
                      </span>
                      {item.isLeader && (
                        <span className="text-xs font-semibold text-[#6B1D2F]">
                          · Líder
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-[#6E5057]">
                        {item.turma} · {item.course}
                      </span>
                      <span
                        className={`font-semibold ${
                          item.registered ? 'text-[#1F4A3A]' : 'text-[#9D7F85]'
                        }`}
                      >
                        {item.registered ? 'Cadastrado' : 'Aguardando acesso'}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6E5057]">
              Nenhum estudante encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#F3E9E5]">
              {filteredStudents.map((st) => {
                const allLabels = [
                  ...st.skills.map((s) => SKILL_MAP[s]?.shortLabel || s),
                  ...(st.customSkills || []),
                ];
                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <StudentAvatar name={st.name} photoUrl={st.photoUrl} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="text-sm font-semibold text-[#2B141A]">
                            {st.name}
                            {st.isLeader && (
                              <span className="ml-1.5 text-xs font-semibold text-[#6B1D2F]">
                                (Líder da turma)
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-[#6E5057]">
                            {st.turma} · {st.course || TURMA_COURSES[st.turma] || ''} · {prefLabel(st.preference)}
                          </span>
                        </div>
                        {st.bio && (
                          <p className="mt-0.5 truncate text-xs text-[#6E5057]">{st.bio}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-xs font-medium text-[#6B1D2F] sm:max-w-xs sm:text-right">
                      {allLabels.length > 0
                        ? allLabels.join(' · ')
                        : 'Sem habilidades marcadas ainda'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
