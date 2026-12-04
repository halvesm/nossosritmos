import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { getEnrolledStudentsByTurma } from '../constants/enrolledStudents2026.ts';
import {
  COLLABORATION_PREFERENCES,
  MOODS,
  SKILL_MAP,
  SKILLS,
} from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type {
  CollaborationPreference,
  DirectorNotice,
  EnrolledRosterStatusItem,
  MoodId,
  NoticeAudience,
  SkillId,
  StudentRosterItem,
  TurmaDailyMoodSummary,
  TurmaTeacherItem,
  UserProfile,
} from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';

interface ClassDirectorTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function formatReadablePtBr(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

export function ClassDirectorTab({ user }: ClassDirectorTabProps) {
  const dtTurma = user.dtTurma || '2º A';
  const [subTab, setSubTab] = useState<'overview' | 'turma-summary' | 'calendar' | 'notices'>(
    'overview'
  );

  // Summary data
  const [notices, setNotices] = useState<DirectorNotice[]>([]);
  const [dailySummaries, setDailySummaries] = useState<TurmaDailyMoodSummary[]>([]);
  const [overallByMood, setOverallByMood] = useState<Record<MoodId, number>>({
    acolhido: 0,
    animado: 0,
    tranquilo: 0,
    focado: 0,
    neutro: 0,
    cansado: 0,
    excluido: 0,
    sobrecarregado: 0,
  });
  const [totalEntries, setTotalEntries] = useState<number>(0);
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [courseName, setCourseName] = useState<string>('');
  const [enrolledCount, setEnrolledCount] = useState<number>(0);
  const [studentCount, setStudentCount] = useState<number>(0);
  const [leaderName, setLeaderName] = useState<string | null>(null);
  const [activeAlertsCount, setActiveAlertsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  // Full turma access (students + official roster + add student)
  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [officialRoster, setOfficialRoster] = useState<EnrolledRosterStatusItem[]>([]);
  const [rosterView, setRosterView] = useState<'registered' | 'official' | 'add'>('registered');
  const [studentSearch, setStudentSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newPref, setNewPref] = useState<CollaborationPreference>('equilibrado');
  const [newSkills, setNewSkills] = useState<SkillId[]>(['roteiro']);
  const [addingStudent, setAddingStudent] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Calendar state for "Resumo" tab
  const today = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [selectedCalDate, setSelectedCalDate] = useState<string>('');

  // Targeted notifications state for "Avisos do DT" tab
  const [turmaTeachers, setTurmaTeachers] = useState<TurmaTeacherItem[]>([]);
  const [recipientStudents, setRecipientStudents] = useState<
    { id: string; name: string; email: string; isLeader: boolean }[]
  >([]);
  const [targetAudience, setTargetAudience] = useState<NoticeAudience>('students');
  const [useSpecificRecipients, setUseSpecificRecipients] = useState(false);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [kind, setKind] = useState<'aviso' | 'recado'>('aviso');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  const loadDirectorData = async (targetMonth = monthFilter) => {
    setLoading(true);
    try {
      const monthQs = targetMonth ? `&month=${encodeURIComponent(targetMonth)}` : '';
      const [noticesRes, summaryRes, studentsRes, rosterRes, recipientsRes] = await Promise.all([
        apiRequest<{ notices: DirectorNotice[] }>(
          `/api/director-notices?turma=${encodeURIComponent(dtTurma)}&scope=dt&authored=true`
        ),
        apiRequest<{
          turma: string;
          course: string;
          enrolledCount: number;
          studentCount: number;
          leaderName: string | null;
          totalEntries: number;
          overallByMood: Record<MoodId, number>;
          dailySummaries: TurmaDailyMoodSummary[];
          activeAlertsCount: number;
        }>(`/api/director/summary?turma=${encodeURIComponent(dtTurma)}${monthQs}`),
        apiRequest<{ students: StudentRosterItem[] }>(
          `/api/students?turma=${encodeURIComponent(dtTurma)}`
        ),
        apiRequest<{ roster: EnrolledRosterStatusItem[] }>(
          `/api/enrollment/roster?turma=${encodeURIComponent(dtTurma)}`
        ),
        apiRequest<{
          students: { id: string; name: string; email: string; isLeader: boolean }[];
          teachers: TurmaTeacherItem[];
        }>(`/api/director/recipients?turma=${encodeURIComponent(dtTurma)}`),
      ]);
      setNotices(noticesRes.notices.filter((n) => n.turma === dtTurma));
      setDailySummaries(summaryRes.dailySummaries);
      setOverallByMood(summaryRes.overallByMood);
      setTotalEntries(summaryRes.totalEntries || 0);
      setCourseName(summaryRes.course || '');
      setEnrolledCount(summaryRes.enrolledCount || 0);
      setStudentCount(summaryRes.studentCount);
      setLeaderName(summaryRes.leaderName);
      setActiveAlertsCount(summaryRes.activeAlertsCount || 0);
      setStudents(studentsRes.students);
      setOfficialRoster(rosterRes.roster);
      setRecipientStudents(recipientsRes.students);
      setTurmaTeachers(recipientsRes.teachers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectorData(monthFilter);
  }, [dtTurma, monthFilter]);

  const dailyByDate = useMemo(() => {
    const map = new Map<string, TurmaDailyMoodSummary>();
    for (const d of dailySummaries) {
      map.set(d.date, d);
    }
    return map;
  }, [dailySummaries]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: { day: number | null; ymd: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(calMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, ymd: `${calYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const selectedDaySummary = selectedCalDate ? dailyByDate.get(selectedCalDate) || null : null;

  const ringSegments = useMemo(() => {
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    if (totalEntries === 0) return [];
    let offset = 0;
    return MOODS.map((m) => {
      const count = overallByMood[m.id] ?? 0;
      const fraction = count / totalEntries;
      const length = fraction * circumference;
      const seg = {
        id: m.id,
        color: m.colorHex,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
        count,
      };
      offset += length;
      return seg;
    }).filter((s) => s.count > 0);
  }, [overallByMood, totalEntries]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => s.name.toLowerCase().includes(q));
  }, [students, studentSearch]);

  const filteredOfficial = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return officialRoster;
    return officialRoster.filter((s) => s.name.toLowerCase().includes(q));
  }, [officialRoster, studentSearch]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddingStudent(true);
    setAddError(null);
    setAddSuccess(null);
    try {
      await apiRequest('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          turma: dtTurma,
          skills: newSkills,
          preference: newPref,
        }),
      });
      setAddSuccess(`${newName.trim()} incluído(a) no ${dtTurma}.`);
      setNewName('');
      setNewSkills(['roteiro']);
      setRosterView('registered');
      loadDirectorData(monthFilter);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Erro ao incluir estudante.');
    } finally {
      setAddingStudent(false);
    }
  };

  const toggleRecipient = (id: string) => {
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostError(null);
    setPostFeedback(null);
    if (useSpecificRecipients && selectedRecipientIds.length === 0) {
      setPostError('Selecione ao menos um destinatário.');
      return;
    }
    setPosting(true);
    try {
      const res = await apiRequest<{ notice: DirectorNotice }>('/api/director-notices', {
        method: 'POST',
        body: JSON.stringify({
          turma: dtTurma,
          scope: 'dt',
          targetAudience,
          recipientIds: useSpecificRecipients ? selectedRecipientIds : undefined,
          kind,
          title,
          message,
        }),
      });
      setNotices((prev) => [res.notice, ...prev]);
      setTitle('');
      setMessage('');
      setSelectedRecipientIds([]);
      setPostFeedback('Notificação enviada.');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Erro ao enviar notificação.');
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    await apiRequest(`/api/director-notices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setNotices((prev) => prev.filter((n) => n.id !== id));
  };

  const audienceBadge = (n: DirectorNotice) => {
    if (n.recipientNames && n.recipientNames.length > 0) {
      return `Para: ${n.recipientNames.slice(0, 2).join(', ')}${
        n.recipientNames.length > 2 ? ` +${n.recipientNames.length - 2}` : ''
      }`;
    }
    if (n.targetAudience === 'teachers') return 'Para: Professores';
    if (n.targetAudience === 'both') return 'Para: Estudantes e Professores';
    return 'Para: Estudantes';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#E8D8D3] pb-4">
        <p className="text-xs font-semibold text-[#6B1D2F]">{courseName || 'Diretoria de Turma'}</p>
        <h1 className="font-display mt-0.5 text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Turma DT — {dtTurma}
        </h1>
      </div>

      {/* 4 Top Tabs: Visão Geral | Resumo da Turma | Resumo | Avisos do DT */}
      <div
        role="tablist"
        aria-label="Menus da Turma DT"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E8D8D3] bg-white p-1.5 sm:grid-cols-4"
      >
        {(
          [
            { id: 'overview', label: 'Visão Geral' },
            { id: 'turma-summary', label: 'Resumo da Turma' },
            { id: 'calendar', label: 'Resumo' },
            { id: 'notices', label: `Avisos do DT (${notices.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-[#6B1D2F] text-white'
                : 'text-[#5A343E] hover:bg-[#FBF3F4] hover:text-[#6B1D2F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VISÃO GERAL (KPIs + Full Turma Roster) */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <Users className="h-4 w-4 text-[#6B1D2F]" />
                <span>Estudantes</span>
              </div>
              <p className="font-display tabular-nums mt-1 text-2xl font-bold text-[#2B141A]">
                {studentCount}
                {enrolledCount > 0 && (
                  <span className="ml-1 font-sans text-xs font-medium text-[#6E5057]">
                    / {enrolledCount}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8D8D3] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <UserCheck className="h-4 w-4 text-[#6B1D2F]" />
                <span>Líder</span>
              </div>
              <p className="font-display mt-1 truncate text-lg font-bold text-[#2B141A]">
                {leaderName || 'Pendente'}
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${
                activeAlertsCount > 0
                  ? 'border-[#E6B3BA] bg-[#FDF2F4]'
                  : 'border-[#E8D8D3] bg-white'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[#6E5057]">
                <ShieldAlert
                  className={`h-4 w-4 ${activeAlertsCount > 0 ? 'text-[#9B1C1C]' : 'text-[#6B1D2F]'}`}
                />
                <span>Alertas ativos (sigilosos)</span>
              </div>
              <p
                className={`font-display tabular-nums mt-1 text-2xl font-bold ${
                  activeAlertsCount > 0 ? 'text-[#9B1C1C]' : 'text-[#2B141A]'
                }`}
              >
                {activeAlertsCount}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5">
            <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'registered', label: `Cadastrados (${students.length})` },
                    { id: 'official', label: `Matrícula 2026 (${officialRoster.length})` },
                    { id: 'add', label: '+ Incluir' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRosterView(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      rosterView === t.id
                        ? 'bg-[#FBF3F4] text-[#6B1D2F]'
                        : 'text-[#6E5057] hover:text-[#2B141A]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {rosterView !== 'add' && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E5057]" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Buscar aluno..."
                    className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-1.5 pr-3 pl-8 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none sm:w-52"
                  />
                </div>
              )}
            </div>

            {addSuccess && (
              <p className="mt-3 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-3 py-2 text-xs font-semibold text-[#1F4A3A]">
                {addSuccess}
              </p>
            )}

            {rosterView === 'add' ? (
              <form onSubmit={handleAddStudent} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <input
                      type="text"
                      required
                      list="dt-enrolled-list"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nome completo (matrícula 2026)"
                      className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                    />
                    <datalist id="dt-enrolled-list">
                      {getEnrolledStudentsByTurma(dtTurma).map((st) => (
                        <option key={`${st.turma}-${st.number}`} value={st.name} />
                      ))}
                    </datalist>
                  </div>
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

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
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

                {addError && (
                  <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
                    {addError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={addingStudent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6B1D2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#521523]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{addingStudent ? 'Salvando...' : 'Incluir na turma'}</span>
                </button>
              </form>
            ) : rosterView === 'registered' ? (
              filteredStudents.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6E5057]">
                  Nenhum estudante cadastrado.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[#F3E9E5]">
                  {filteredStudents.map((st) => (
                    <div
                      key={st.id}
                      className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-[#2B141A]">{st.name}</span>
                        {st.isLeader && (
                          <span className="ml-2 text-xs font-semibold text-[#6B1D2F]">Líder</span>
                        )}
                      </div>
                      <span className="text-xs text-[#6B1D2F] sm:text-right">
                        {[
                          ...st.skills.map((s) => SKILL_MAP[s]?.shortLabel || s),
                          ...(st.customSkills || []),
                        ].join(' · ') || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="mt-3 divide-y divide-[#F3E9E5]">
                {filteredOfficial.map((item) => (
                  <div
                    key={`${item.turma}-${item.number}`}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <span className="text-[#2B141A]">
                      <span className="mr-2 tabular-nums text-[#9D7F85]">
                        {String(item.number).padStart(2, '0')}
                      </span>
                      <span className="font-medium">{item.name}</span>
                    </span>
                    <span
                      className={`font-semibold ${
                        item.registered ? 'text-[#1F4A3A]' : 'text-[#9D7F85]'
                      }`}
                    >
                      {item.registered ? 'Ativo' : 'Pendente'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: RESUMO DA TURMA (Panorama Emocional Geral — Ring + Distribution) */}
      {subTab === 'turma-summary' && (
        <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <h2 className="font-display text-lg font-bold text-[#2B141A]">
              Situação emocional — {dtTurma}
            </h2>
            <div className="flex items-center gap-2">
              <input
                type="month"
                aria-label="Filtrar mês"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="tabular-nums rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
              />
              {monthFilter && (
                <button
                  type="button"
                  onClick={() => setMonthFilter('')}
                  className="text-xs font-semibold text-[#6B1D2F] hover:underline"
                >
                  Todos
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-32 w-32 -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="#F3E9E5"
                  strokeWidth="11"
                />
                {ringSegments.map((seg) => (
                  <circle
                    key={seg.id}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="11"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display tabular-nums text-2xl font-bold text-[#2B141A]">
                  {totalEntries}
                </span>
                <span className="text-[11px] text-[#6E5057]">registros</span>
              </div>
            </div>

            <div className="w-full flex-1">
              {totalEntries === 0 ? (
                <p className="text-sm text-[#6E5057]">Sem registros no período.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {MOODS.map((m) => {
                    const count = overallByMood[m.id] ?? 0;
                    const pct =
                      totalEntries === 0 ? 0 : Math.round((count / totalEntries) * 100);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#2B141A]">
                          <MoodSticker moodId={m.id} size="xs" />
                          <span className="truncate">{m.shortLabel}</span>
                        </span>
                        <span className="tabular-nums shrink-0 text-xs font-bold text-[#6B1D2F]">
                          {count} <span className="font-normal text-[#6E5057]">({pct}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: RESUMO (Compact Monthly Calendar with 1, 2, 3 count badge on each day) */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                {MONTH_NAMES[calMonth]} <span className="tabular-nums">{calYear}</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonth(11);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonth(0);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="rounded-xl border border-[#E8D8D3] p-1.5 text-[#5A343E] hover:border-[#6B1D2F]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold text-[#6E5057]">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            {loading ? (
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 35 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-[#F3E9E5]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.ymd) {
                    return <div key={`empty_${idx}`} className="h-14" />;
                  }
                  const summary = dailyByDate.get(cell.ymd);
                  const isSelected = selectedCalDate === cell.ymd;
                  const hasAlertDay = Boolean(summary && summary.badCount >= 2);

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedCalDate(cell.ymd!)}
                      className={`relative flex h-14 flex-col items-center justify-center rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-[#6B1D2F] bg-[#FBF3F4] ring-2 ring-[#6B1D2F]/20'
                          : summary
                            ? hasAlertDay
                              ? 'border-[#E6B3BA] bg-[#FDF2F4]/70 hover:border-[#9B1C1C]'
                              : 'border-[#C4838A]/60 bg-[#FBF8F6] hover:border-[#6B1D2F]'
                            : 'border-[#F3E9E5] bg-white text-[#9D7F85] hover:border-[#E8D8D3]'
                      }`}
                    >
                      {summary && (
                        <span
                          className={`tabular-nums absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white shadow-xs ${
                            hasAlertDay ? 'bg-[#9B1C1C]' : 'bg-[#6B1D2F]'
                          }`}
                        >
                          {summary.totalCount}
                        </span>
                      )}
                      <span
                        className={`tabular-nums text-xs font-semibold ${
                          summary ? 'text-[#2B141A]' : 'text-[#8C6D73]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {summary && (
                        <span className="mt-1 flex items-center gap-0.5">
                          {summary.goodCount > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#2F6B55]" />
                          )}
                          {summary.neutralCount > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#B7791F]" />
                          )}
                          {summary.badCount > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#9B1C1C]" />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-5">
            {selectedDaySummary ? (
              <div className="space-y-4">
                <div className="border-b border-[#F3E9E5] pb-3">
                  <p className="text-xs font-semibold text-[#6B1D2F]">{dtTurma}</p>
                  <h3 className="font-display mt-0.5 text-lg font-bold text-[#2B141A]">
                    {formatReadablePtBr(selectedDaySummary.date)}
                  </h3>
                  <p className="tabular-nums text-xs text-[#6E5057]">
                    {selectedDaySummary.totalCount} registro
                    {selectedDaySummary.totalCount === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] p-3 text-center">
                    <div className="tabular-nums font-mono text-lg font-bold text-[#1F4A3A]">
                      {selectedDaySummary.goodCount}
                    </div>
                    <div className="text-[11px] font-medium text-[#1F4A3A]">Bom</div>
                  </div>
                  <div className="rounded-xl border border-[#E9CFA0] bg-[#FDF8EE] p-3 text-center">
                    <div className="tabular-nums font-mono text-lg font-bold text-[#6D4710]">
                      {selectedDaySummary.neutralCount}
                    </div>
                    <div className="text-[11px] font-medium text-[#6D4710]">Neutro</div>
                  </div>
                  <div className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-3 text-center">
                    <div className="tabular-nums font-mono text-lg font-bold text-[#8B1E2B]">
                      {selectedDaySummary.badCount}
                    </div>
                    <div className="text-[11px] font-medium text-[#8B1E2B]">Atenção</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[#6E5057]">
                {selectedCalDate
                  ? `Sem registros em ${formatReadablePtBr(selectedCalDate)}.`
                  : 'Toque em um dia com número no calendário para ver o resumo.'}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: AVISOS DO DT (Targeted notifications to Students & Teachers of this Turma) */}
      {subTab === 'notices' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePostNotice}
            className="space-y-4 rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6"
          >
            <h2 className="font-display text-lg font-bold text-[#2B141A]">
              Nova notificação · {dtTurma}
            </h2>

            {/* Audience selector */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#5A343E]">Destinatários</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'students', label: 'Estudantes' },
                    { id: 'teachers', label: 'Professores' },
                    { id: 'both', label: 'Ambos' },
                  ] as const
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
                        : 'border-[#E8D8D3] bg-white text-[#6E5057]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional specific user targeting */}
            <div className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#5A343E]">
                <input
                  type="checkbox"
                  checked={useSpecificRecipients}
                  onChange={(e) => {
                    setUseSpecificRecipients(e.target.checked);
                    setSelectedRecipientIds([]);
                  }}
                  className="h-3.5 w-3.5 rounded accent-[#6B1D2F]"
                />
                <span>Escolher pessoas específicas</span>
              </label>

              {useSpecificRecipients && (
                <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {(targetAudience === 'students' || targetAudience === 'both') &&
                    recipientStudents.map((st) => {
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
                          <span className="truncate">{st.name} (Aluno)</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />}
                        </button>
                      );
                    })}
                  {(targetAudience === 'teachers' || targetAudience === 'both') &&
                    turmaTeachers.map((prof) => {
                      const active = selectedRecipientIds.includes(prof.id);
                      return (
                        <button
                          key={prof.id}
                          type="button"
                          onClick={() => toggleRecipient(prof.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                            active
                              ? 'border-[#6B1D2F] bg-[#FBF3F4] font-semibold text-[#521523]'
                              : 'border-[#E8D8D3] bg-white text-[#45272F]'
                          }`}
                        >
                          <span className="truncate">
                            {prof.name} (Prof. · {prof.subject})
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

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
              placeholder="Título"
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />

            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mensagem..."
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />

            {postError && (
              <p className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs text-[#8B1E2B]">
                {postError}
              </p>
            )}
            {postFeedback && (
              <p className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
                {postFeedback}
              </p>
            )}

            <button
              type="submit"
              disabled={posting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#521523] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{posting ? 'Enviando...' : 'Enviar notificação'}</span>
            </button>
          </form>

          <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6">
            <h3 className="font-display text-base font-bold text-[#2B141A]">
              Enviadas · {dtTurma}
            </h3>
            {notices.length === 0 ? (
              <p className="mt-4 text-xs text-[#6E5057]">Nenhuma notificação enviada.</p>
            ) : (
              <div className="mt-3 divide-y divide-[#F3E9E5]">
                {notices.map((n) => (
                  <article key={n.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[#6B1D2F]">
                          {audienceBadge(n)} ·{' '}
                          <span className="tabular-nums font-normal text-[#6E5057]">
                            {new Date(n.createdAt).toLocaleDateString('pt-BR')}
                          </span>
                        </span>
                        <h4 className="text-sm font-bold text-[#2B141A]">{n.title}</h4>
                      </div>
                      <button
                        type="button"
                        aria-label="Excluir"
                        onClick={() => handleDeleteNotice(n.id)}
                        className="rounded-lg p-1.5 text-[#9D7F85] hover:bg-[#FDF2F4] hover:text-[#9B1C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#45272F]">{n.message}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
