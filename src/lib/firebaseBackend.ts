import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { generateInclusiveTeams } from '../../server/matcher.ts';
import {
  ENROLLED_STUDENTS_2026,
  TURMA_COURSES,
  findEnrolledStudent,
  getEnrolledStudentsByTurma,
  normalizeStudentName,
} from '../constants/enrolledStudents2026.ts';
import {
  ALERT_CATEGORIES,
  COLLABORATION_PREFERENCES,
  MOODS,
  SKILLS,
  TURMAS,
} from '../constants/schoolData.ts';
import {
  OFFICIAL_STAFF_2026,
  SUPPORT_DEFAULT_EMAIL,
  SUPPORT_LEAD_NAME,
  findOfficialStaffByName,
} from '../constants/staff2026.ts';
import type {
  AlertCalendarDay,
  AlertCategory,
  AlertMessage,
  AlertStatus,
  CollaborationPreference,
  DirectorNotice,
  EnrolledRosterStatusItem,
  MoodEntry,
  MoodId,
  MoodSticker,
  NoticeAudience,
  RedAlert,
  SchoolMoodAggregate,
  SkillId,
  StaffDirectoryEntry,
  StudentRosterItem,
  SupportConfig,
  TeacherDayNote,
  TeamDraw,
  TeamFeedbackRating,
  TurmaAlertSummary,
  TurmaDailyMoodSummary,
  TurmaOverviewItem,
  TurmaRhythmPreview,
  TurmaTeacherItem,
  UserProfile,
  UserRole,
} from '../types.ts';
import { app, auth } from './firebaseAuth.ts';

export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });

const DEMO_STORAGE_KEY = 'nossos_ritmos_demo_role';
const DEMO_SANDBOX_STORAGE_KEY = 'nossos_ritmos_demo_sandbox_v1';

type DemoRoleKey = 'student' | 'teacher' | 'teacher_dt' | 'management';

const VALID_SKILLS = new Set<SkillId>(SKILLS.map((s) => s.id));
const VALID_MOODS = new Set<MoodId>(MOODS.map((m) => m.id));
const GOOD_MOODS = new Set<MoodId>(['acolhido', 'animado', 'tranquilo', 'focado']);
const NEUTRAL_MOODS = new Set<MoodId>(['neutro']);
const VALID_PREFERENCES = new Set<CollaborationPreference>(
  COLLABORATION_PREFERENCES.map((p) => p.id)
);
const VALID_ALERT_CATEGORIES = new Set<AlertCategory>(ALERT_CATEGORIES.map((c) => c.id));
const VALID_ALERT_STATUS = new Set<AlertStatus>(['recebido', 'em_acolhimento', 'resolvido']);
const VALID_TEAM_FEEDBACK = new Set<TeamFeedbackRating>(['worked', 'partial', 'did_not_work']);

interface StoredMoodDailyStat {
  turma: string;
  date: string;
  totalCount: number;
  goodCount: number;
  neutralCount: number;
  badCount: number;
  byMood: Record<MoodId, number>;
  factors?: Record<string, number>;
  updatedAt?: string;
}

interface StoredAlertCalendarDoc {
  turma: string;
  date: string;
  count: number;
  openCount: number;
  resolvedCount: number;
  updatedAt?: string;
}

function emptyMoodCounts(): Record<MoodId, number> {
  return {
    acolhido: 0,
    animado: 0,
    tranquilo: 0,
    focado: 0,
    neutro: 0,
    cansado: 0,
    excluido: 0,
    sobrecarregado: 0,
  };
}

function toTurmaSlug(turma: string): string {
  return turma
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function makeMoodStatDocId(turma: string, date: string): string {
  return `${toTurmaSlug(turma)}__${date}`;
}

function makeAlertCalendarDocId(turma: string, date: string): string {
  return `${toTurmaSlug(turma)}__${date}`;
}

function normalizeAuthEmail(rawEmail: string): string {
  const clean = rawEmail.trim().toLowerCase();
  if (!clean.includes('@')) {
    return `${clean.replace(/[^a-z0-9._-]/g, '')}@aluno.ce.gov.br`;
  }
  return clean;
}

function isStudentDomainEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@aluno.ce.gov.br');
}

function isStaff(role: UserRole): boolean {
  return role === 'teacher' || role === 'management';
}

function isStudentOrLeader(role: UserRole): boolean {
  return role === 'student';
}

function sanitizeSkills(input: unknown): SkillId[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(input.filter((s): s is SkillId => typeof s === 'string' && VALID_SKILLS.has(s as SkillId)))
  ).slice(0, 14);
}

function sanitizeCustomSkills(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 40);
    if (clean.length < 1) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

function sanitizePreference(input: unknown): CollaborationPreference {
  if (typeof input === 'string' && VALID_PREFERENCES.has(input as CollaborationPreference)) {
    return input as CollaborationPreference;
  }
  return 'equilibrado';
}

function sanitizeTeachingTurmas(input: unknown, dtTurma?: string): string[] {
  const valid = new Set<string>();
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string' && TURMAS.includes(item.trim())) {
        valid.add(item.trim());
      }
    }
  }
  if (dtTurma && TURMAS.includes(dtTurma)) {
    valid.add(dtTurma);
  }
  return TURMAS.filter((t) => valid.has(t));
}

function getTeacherAllowedTurmas(user: UserProfile): string[] {
  if (user.role !== 'teacher') return TURMAS;
  const set = new Set<string>();
  if (user.dtTurma && TURMAS.includes(user.dtTurma)) set.add(user.dtTurma);
  for (const t of user.teachingTurmas || []) {
    if (TURMAS.includes(t)) set.add(t);
  }
  if (set.size === 0 && TURMAS.includes(user.turma)) set.add(user.turma);
  if (set.size === 0) return TURMAS;
  return TURMAS.filter((t) => set.has(t));
}

function isSupportCoordinatorEmail(email: string, supportEmail?: string): boolean {
  const lower = email.trim().toLowerCase();
  if (!lower) return false;
  if (lower === SUPPORT_DEFAULT_EMAIL.toLowerCase()) return true;
  if (supportEmail && lower === supportEmail.trim().toLowerCase()) return true;
  return false;
}

function formatUserProfile(raw: DocumentData, uid: string, supportEmail?: string): UserProfile {
  const email = typeof raw.email === 'string' ? raw.email : '';
  const role: UserRole =
    raw.role === 'teacher' || raw.role === 'management' ? raw.role : 'student';
  const turma = typeof raw.turma === 'string' && raw.turma ? raw.turma : '2º A';
  const course =
    typeof raw.course === 'string' && raw.course
      ? raw.course
      : role === 'student'
        ? TURMA_COURSES[turma] || ''
        : undefined;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid,
    name: typeof raw.name === 'string' ? raw.name : 'Usuário',
    email,
    photoUrl: typeof raw.photoUrl === 'string' && raw.photoUrl ? raw.photoUrl : undefined,
    role,
    isLeader: Boolean(raw.isLeader),
    managementRole: typeof raw.managementRole === 'string' ? raw.managementRole : undefined,
    isSupportCoordinator: isSupportCoordinatorEmail(email, supportEmail),
    turma,
    course,
    dtTurma: typeof raw.dtTurma === 'string' && raw.dtTurma ? raw.dtTurma : undefined,
    teachingTurmas: Array.isArray(raw.teachingTurmas) ? raw.teachingTurmas : undefined,
    subjectSpecialty:
      typeof raw.subjectSpecialty === 'string' && raw.subjectSpecialty
        ? raw.subjectSpecialty
        : undefined,
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    customSkills: Array.isArray(raw.customSkills) ? raw.customSkills : [],
    preference: sanitizePreference(raw.preference),
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    lgpdAcceptedAt: typeof raw.lgpdAcceptedAt === 'string' ? raw.lgpdAcceptedAt : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function toStudentRosterItem(
  user: Pick<
    UserProfile,
    'id' | 'name' | 'isLeader' | 'turma' | 'course' | 'skills' | 'customSkills' | 'preference' | 'bio' | 'photoUrl'
  >
): StudentRosterItem {
  return {
    id: user.id,
    name: user.name,
    role: 'student',
    isLeader: Boolean(user.isLeader),
    turma: user.turma,
    course: user.course || TURMA_COURSES[user.turma] || '',
    skills: user.skills || [],
    customSkills: user.customSkills || [],
    preference: user.preference || 'equilibrado',
    bio: user.bio || '',
    photoUrl: user.photoUrl,
  };
}

// =========================================================================
// Isolated Demo Sandbox (Never touches live student/school Firestore data!)
// =========================================================================

interface DemoSandboxState {
  currentUser: UserProfile;
  roster: StudentRosterItem[];
  moods: MoodEntry[];
  moodStats: StoredMoodDailyStat[];
  draws: TeamDraw[];
  alerts: RedAlert[];
  teacherNotes: TeacherDayNote[];
  notices: DirectorNotice[];
  stickers: MoodSticker[];
}

function createDemoSandbox(demoRole: DemoRoleKey): DemoSandboxState {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const yDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const demoStudents: StudentRosterItem[] = [
    ...ENROLLED_STUDENTS_2026.filter((_, i) => i % 9 === 0).map((e, idx) => ({
      id: `demo_stu_${idx}`,
      name: e.name,
      role: 'student' as const,
      isLeader: idx === 0,
      turma: e.turma,
      course: e.course,
      skills: (['lideranca', 'roteiro', 'design', 'oratoria', 'pesquisa', 'tecnologia'] as SkillId[])
        .slice(idx % 3, (idx % 3) + 2),
      customSkills: idx % 2 === 0 ? ['Organização'] : [],
      preference: (['apresentacao', 'bastidores', 'equilibrado'] as CollaborationPreference[])[idx % 3],
      bio: 'Estudante participante da turma (demonstração).',
    })),
  ];

  const userProfiles: Record<DemoRoleKey, UserProfile> = {
    student: {
      id: 'demo_stu_0',
      name: demoStudents[0]?.name || 'ANA KLIVYA GOMES PEREIRA',
      email: 'estudante.demo@aluno.ce.gov.br',
      role: 'student',
      isLeader: true,
      isSupportCoordinator: false,
      turma: demoStudents[0]?.turma || '1º A',
      course: demoStudents[0]?.course || TURMA_COURSES['1º A'],
      skills: ['lideranca', 'roteiro', 'oratoria'],
      customSkills: ['Apoio aos colegas'],
      preference: 'equilibrado',
      bio: 'Conta de demonstração estudantil.',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
    teacher: {
      id: 'demo_teacher_1',
      name: 'Prof. Demonstração (Linguagens)',
      email: 'professor.demo@prof.ce.gov.br',
      role: 'teacher',
      isLeader: false,
      isSupportCoordinator: false,
      turma: '1º A',
      teachingTurmas: ['1º A', '2º A', '2º B', '2º D'],
      subjectSpecialty: 'Língua Portuguesa',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração docente.',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
    teacher_dt: {
      id: 'demo_dt_1',
      name: 'Horácio Alves Moura (Demonstração DT)',
      email: 'horacio.demo@prof.ce.gov.br',
      role: 'teacher',
      isLeader: false,
      isSupportCoordinator: false,
      turma: '2º D',
      dtTurma: '2º D',
      teachingTurmas: ['1º A', '2º D', '2º C'],
      subjectSpecialty: 'Biologia',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração do Diretor de Turma (2º D).',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
    management: {
      id: 'demo_mgmt_1',
      name: 'Milca Verônica (Demonstração)',
      email: 'apoio.demo@prof.ce.gov.br',
      role: 'management',
      isLeader: false,
      managementRole: 'Rede de Apoio',
      isSupportCoordinator: true,
      turma: 'Rede de Apoio',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração da Rede de Apoio e Gestão.',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
  };

  const sampleStats: StoredMoodDailyStat[] = TURMAS.map((t, i) => {
    const moodOrder: MoodId[] = ['acolhido', 'focado', 'tranquilo', 'cansado', 'animado', 'neutro'];
    const m = moodOrder[i % moodOrder.length];
    const counts = emptyMoodCounts();
    counts[m] = 14 + (i % 5);
    counts.tranquilo += 4;
    const total = counts[m] + 4;
    const isGood = GOOD_MOODS.has(m);
    const isNeutral = NEUTRAL_MOODS.has(m);
    return {
      turma: t,
      date: today,
      totalCount: total,
      goodCount: (isGood ? counts[m] : 0) + 4,
      neutralCount: isNeutral ? counts[m] : 0,
      badCount: !isGood && !isNeutral ? counts[m] : 0,
      byMood: counts,
      factors: { 'Trabalho em grupo': 8, 'Ritmo das aulas': 5 },
    };
  });

  const sampleAlerts: RedAlert[] = [
    {
      id: 'demo_alert_1',
      protocol: 'AV-2026-001',
      reporterId: 'demo_stu_0',
      reporterName: userProfiles.student.name,
      reporterEmail: userProfiles.student.email,
      reporterTurma: userProfiles.student.turma,
      directorName: 'Márcio',
      category: 'exclusao_bullying',
      location: 'Pátio / Recreio',
      incidentDate: yDay,
      description: 'Registro de demonstração de pedido de escuta confidencial na Rede de Apoio.',
      formattedSupportMessage: 'Registro de demonstração · Protocolo AV-2026-001',
      supportTargetEmail: SUPPORT_DEFAULT_EMAIL,
      emailDeliveryStatus: 'queued_no_smtp',
      emailDeliveryNote: 'Modo demonstração interativo.',
      status: 'em_acolhimento',
      managementNote: 'Acolhimento inicial agendado em ambiente sigiloso.',
      messages: [
        {
          id: 'demo_msg_1',
          senderRole: 'support',
          senderName: `${SUPPORT_LEAD_NAME} (Rede de Apoio)`,
          body: 'Recebemos seu relato com sigilo. Podemos conversar no intervalo de hoje?',
          createdAt: nowIso,
        },
      ],
      updatedByName: SUPPORT_LEAD_NAME,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const sampleNotices: DirectorNotice[] = [
    {
      id: 'demo_notice_1',
      teacherId: 'demo_dt_1',
      teacherName: 'Horácio Alves Moura',
      turma: '2º D',
      scope: 'dt',
      targetAudience: 'students',
      kind: 'aviso',
      title: 'Feira de Ciências — Organização de Grupos',
      message: 'Nesta semana formaremos os grupos integrados pelo Nossos Ritmos.',
      createdAt: nowIso,
    },
    {
      id: 'demo_notice_2',
      teacherId: 'demo_mgmt_1',
      teacherName: SUPPORT_LEAD_NAME,
      turma: 'GERAL',
      scope: 'geral',
      targetAudience: 'both',
      kind: 'recado',
      title: 'Escuta Acolhedora e Bem-Estar Escolar',
      message: 'Lembramos que a Rede de Apoio está disponível de segunda a sexta com total sigilo.',
      createdAt: nowIso,
    },
  ];

  const sampleMoods: MoodEntry[] =
    demoRole === 'student'
      ? [
          {
            id: 'demo_mood_1',
            userId: 'demo_stu_0',
            date: today,
            mood: 'acolhido',
            factors: ['Trabalho em grupo'],
            note: 'Dia tranquilo com os colegas.',
            updatedAt: nowIso,
          },
        ]
      : [];

  return {
    currentUser: userProfiles[demoRole],
    roster: demoStudents,
    moods: sampleMoods,
    moodStats: sampleStats,
    draws: [],
    alerts: sampleAlerts,
    teacherNotes: [],
    notices: sampleNotices,
    stickers: [],
  };
}

function getDemoUserProfiles(): Record<DemoRoleKey, UserProfile> {
  const fresh = createDemoSandbox('student');
  const nowIso = new Date().toISOString();
  return {
    student: fresh.currentUser,
    teacher: {
      id: 'demo_teacher_1',
      name: 'Prof. Demonstração (Linguagens)',
      email: 'professor.demo@prof.ce.gov.br',
      role: 'teacher',
      isLeader: false,
      isSupportCoordinator: false,
      turma: '1º A',
      teachingTurmas: ['1º A', '2º A', '2º B', '2º D'],
      subjectSpecialty: 'Língua Portuguesa',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração docente.',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
    teacher_dt: {
      id: 'demo_dt_1',
      name: 'Horácio Alves Moura (Demonstração DT)',
      email: 'horacio.demo@prof.ce.gov.br',
      role: 'teacher',
      isLeader: false,
      isSupportCoordinator: false,
      turma: '2º D',
      dtTurma: '2º D',
      teachingTurmas: ['1º A', '2º D', '2º C'],
      subjectSpecialty: 'Biologia',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração do Diretor de Turma (2º D).',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
    management: {
      id: 'demo_mgmt_1',
      name: 'Milca Verônica (Demonstração)',
      email: 'apoio.demo@prof.ce.gov.br',
      role: 'management',
      isLeader: false,
      managementRole: 'Rede de Apoio',
      isSupportCoordinator: true,
      turma: 'Rede de Apoio',
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: 'Visualização de demonstração da Rede de Apoio e Gestão.',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    },
  };
}

function loadOrInitDemoSandbox(demoRole: DemoRoleKey): DemoSandboxState {
  const base = createDemoSandbox(demoRole);
  try {
    const raw = localStorage.getItem(DEMO_SANDBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoSandboxState>;
      const profiles = getDemoUserProfiles();
      return {
        currentUser: profiles[demoRole],
        roster: Array.isArray(parsed.roster) ? parsed.roster : base.roster,
        moods: Array.isArray(parsed.moods) ? parsed.moods : base.moods,
        moodStats: Array.isArray(parsed.moodStats) ? parsed.moodStats : base.moodStats,
        draws: Array.isArray(parsed.draws) ? parsed.draws : base.draws,
        alerts: Array.isArray(parsed.alerts) ? parsed.alerts : base.alerts,
        teacherNotes: Array.isArray(parsed.teacherNotes) ? parsed.teacherNotes : base.teacherNotes,
        notices: Array.isArray(parsed.notices) ? parsed.notices : base.notices,
        stickers: Array.isArray(parsed.stickers) ? parsed.stickers : base.stickers,
      };
    }
  } catch {
    // Fallback to clean sandbox
  }
  return base;
}

function persistDemoSandbox(state: DemoSandboxState): void {
  try {
    localStorage.setItem(
      DEMO_SANDBOX_STORAGE_KEY,
      JSON.stringify({
        roster: state.roster,
        moods: state.moods,
        moodStats: state.moodStats,
        draws: state.draws,
        alerts: state.alerts,
        teacherNotes: state.teacherNotes,
        notices: state.notices,
        stickers: state.stickers,
      })
    );
  } catch {
    // Ignore quota/storage errors
  }
}

let activeDemoRole: DemoRoleKey | null = null;
let demoSandbox: DemoSandboxState | null = null;

try {
  const savedDemo = sessionStorage.getItem(DEMO_STORAGE_KEY) as DemoRoleKey | null;
  if (
    savedDemo === 'student' ||
    savedDemo === 'teacher' ||
    savedDemo === 'teacher_dt' ||
    savedDemo === 'management'
  ) {
    activeDemoRole = savedDemo;
    demoSandbox = loadOrInitDemoSandbox(savedDemo);
  }
} catch {
  // Ignore storage errors
}

export function isDemoSession(): boolean {
  return activeDemoRole !== null;
}

export function clearDemoSession(): void {
  activeDemoRole = null;
  demoSandbox = null;
  try {
    sessionStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function handleDemoRoute(
  method: string,
  pathname: string,
  params: URLSearchParams,
  body: Record<string, unknown>
): unknown {
  const state = demoSandbox!;
  const user = state.currentUser;
  const staffDir = getOfficialDirectoryDefaults();

  if (pathname === '/api/auth/me' && method === 'GET') {
    return { user };
  }
  if (pathname === '/api/profile' || pathname === '/api/profile/skills') {
    if (Array.isArray(body.skills)) user.skills = sanitizeSkills(body.skills);
    if (Array.isArray(body.customSkills)) user.customSkills = sanitizeCustomSkills(body.customSkills);
    if (body.preference !== undefined) user.preference = sanitizePreference(body.preference);
    if (typeof body.bio === 'string') user.bio = body.bio.trim().slice(0, 220);
    if (user.role !== 'student' && typeof body.name === 'string' && body.name.trim()) {
      user.name = body.name.trim();
    }
    return { user: { ...user } };
  }
  if (pathname === '/api/students' && method === 'GET') {
    const reqTurma = params.get('turma') || (user.role === 'student' ? user.turma : '');
    const includeEnrolled = params.get('includeEnrolled') === 'true';
    const filtered = reqTurma
      ? state.roster.filter((s) => s.turma === reqTurma)
      : state.roster;
    if (includeEnrolled && reqTurma && isStaff(user.role)) {
      const seen = new Set(filtered.map((s) => normalizeStudentName(s.name)));
      const merged = [...filtered];
      for (const e of getEnrolledStudentsByTurma(reqTurma)) {
        if (!seen.has(normalizeStudentName(e.name))) {
          merged.push({
            id: `enrolled_${e.turma}_${e.number}`,
            name: e.name,
            role: 'student',
            isLeader: false,
            turma: e.turma,
            course: e.course,
            skills: [],
            customSkills: [],
            preference: 'equilibrado',
            bio: '',
          });
        }
      }
      return { students: merged.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) };
    }
    return { students: filtered };
  }
  if (pathname === '/api/students' && method === 'POST') {
    const name = typeof body.name === 'string' ? body.name.trim() : 'Estudante Demo';
    const turma = typeof body.turma === 'string' ? body.turma : '2º A';
    const stu: StudentRosterItem = {
      id: `demo_stu_${Date.now()}`,
      name,
      role: 'student',
      isLeader: Boolean(body.isLeader),
      turma,
      course: TURMA_COURSES[turma] || '',
      skills: sanitizeSkills(body.skills),
      customSkills: sanitizeCustomSkills(body.customSkills),
      preference: sanitizePreference(body.preference),
      bio: '',
    };
    state.roster.push(stu);
    return { student: stu };
  }
  if (pathname === '/api/enrollment/roster' && method === 'GET') {
    const reqTurma = params.get('turma') || '';
    const targetTurmas = reqTurma
      ? [reqTurma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;
    const roster: EnrolledRosterStatusItem[] = [];
    for (const t of targetTurmas) {
      for (const e of getEnrolledStudentsByTurma(t)) {
        const match = state.roster.find(
          (r) => r.turma === t && normalizeStudentName(r.name) === normalizeStudentName(e.name)
        );
        roster.push({
          number: e.number,
          name: e.name,
          turma: t,
          course: e.course,
          registered: Boolean(match),
          isLeader: Boolean(match?.isLeader),
        });
      }
    }
    return { roster };
  }
  if (pathname === '/api/turmas/overview' && method === 'GET') {
    const allowed = isStudentOrLeader(user.role)
      ? [user.turma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;
    const overview: TurmaOverviewItem[] = allowed.map((t) => {
      const members = state.roster.filter((s) => s.turma === t);
      const leader = members.find((m) => m.isLeader);
      const st = state.moodStats.find((m) => m.turma === t);
      let topMood = MOODS[0];
      let topCount = 0;
      if (st) {
        for (const m of MOODS) {
          if ((st.byMood[m.id] ?? 0) > topCount) {
            topCount = st.byMood[m.id] ?? 0;
            topMood = m;
          }
        }
      }
      const pct = st && st.totalCount > 0 ? Math.round((topCount / st.totalCount) * 100) : 0;
      return {
        turma: t,
        course: TURMA_COURSES[t] || '',
        enrolledCount: getEnrolledStudentsByTurma(t).length,
        studentCount: members.length,
        leaderName: leader ? leader.name : null,
        directorName: resolveDirectorForTurmaFromDirectory(t, staffDir),
        activeAlertsCount:
          user.isSupportCoordinator || (user.role === 'teacher' && user.dtTurma === t)
            ? state.alerts.filter((a) => a.reporterTurma === t && a.status !== 'resolvido').length
            : 0,
        rhythmSummary: isStaff(user.role)
          ? {
              totalEntries: st?.totalCount || 0,
              dominantMoodId: st && st.totalCount > 0 ? topMood.id : null,
              dominantMoodLabel: st && st.totalCount > 0 ? topMood.shortLabel : null,
              dominantMoodPercent: pct,
              polarity: st && st.totalCount > 0 ? topMood.polarity : null,
              summaryText:
                st && st.totalCount > 0
                  ? `${topMood.shortLabel} (${pct}%)`
                  : 'Sem registros emocionais',
            }
          : undefined,
      };
    });
    return { overview };
  }
  if (pathname === '/api/support-config') {
    return {
      supportConfig: {
        supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
        supportEmail: user.isSupportCoordinator ? SUPPORT_DEFAULT_EMAIL : '',
      },
      coordinatorName: user.isSupportCoordinator
        ? SUPPORT_LEAD_NAME
        : 'Coordenação de Acolhimento',
    };
  }
  if (pathname === '/api/staff-directory') {
    return { staff: staffDir };
  }
  if (pathname === '/api/notifications/bell') {
    return {
      notices: state.notices.filter((n) => isNoticeVisibleToUser(n, user, true)),
      redAlerts: user.isSupportCoordinator
        ? state.alerts
        : isStudentOrLeader(user.role)
          ? state.alerts.filter((a) => a.reporterId === user.id).map(sanitizeAlertForStudent)
          : [],
    };
  }
  if (pathname === '/api/messages/context' && method === 'GET') {
    const allowedTurmas = isStudentOrLeader(user.role)
      ? [user.turma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;
    const directorsByTurma: Record<string, string> = {};
    for (const t of TURMAS) {
      const dir = resolveDirectorForTurmaFromDirectory(t, staffDir);
      if (dir) directorsByTurma[t] = dir;
    }
    return { allowedTurmas, directorsByTurma };
  }
  if (pathname === '/api/director-notices' && method === 'GET') {
    const turmaFilter = params.get('turma') || '';
    const scopeFilter = params.get('scope') || '';
    const box = params.get('box') || 'received';
    const authoredOnly = params.get('authored') === 'true';

    let list = [...state.notices];
    if (box === 'sent') {
      list = list.filter((n) => n.teacherId === user.id);
    } else if (authoredOnly && (user.role === 'management' || (user.role === 'teacher' && user.dtTurma))) {
      const targetTurma = turmaFilter || user.dtTurma || '';
      list = list.filter((n) => n.scope === 'dt' && (!targetTurma || n.turma === targetTurma));
    } else {
      list = list.filter((n) => isNoticeVisibleToUser(n, user));
      if (turmaFilter && !isStudentOrLeader(user.role)) {
        list = list.filter((n) => n.scope === 'geral' || n.turma === turmaFilter);
      }
    }
    if (scopeFilter) list = list.filter((n) => n.scope === scopeFilter);
    return { notices: list };
  }
  if (pathname === '/api/director-notices' && method === 'POST') {
    if (isStudentOrLeader(user.role)) {
      throw new Error('Estudantes apenas recebem mensagens. Para pedir ajuda, use a Rede de Apoio.');
    }
    const staffMap = new Map<string, string>();
    for (const t of TURMAS) {
      const dir = resolveDirectorForTurmaFromDirectory(t, staffDir);
      if (dir) staffMap.set(t, dir);
    }
    const notice = buildNoticeDocument({
      user,
      body,
      rosterPool: state.roster,
      directorsByTurma: staffMap,
      idPrefix: 'demo_notice',
    });
    state.notices.unshift(notice);
    return { notice };
  }
  if (pathname.startsWith('/api/director-notices/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.replace('/api/director-notices/', ''));
    state.notices = state.notices.filter((n) => n.id !== id);
    return { ok: true };
  }
  if (pathname === '/api/director/recipients') {
    const reqTurma = params.get('turma') || user.dtTurma || '2º D';
    return {
      turma: reqTurma,
      students: state.roster
        .filter((s) => s.turma === reqTurma)
        .map((s) => ({ id: s.id, name: s.name, email: '', isLeader: s.isLeader })),
      teachers: staffDir
        .filter((s) => s.role === 'teacher' && (s.teachingTurmas || []).includes(reqTurma))
        .map((s) => ({
          id: s.id,
          name: s.name,
          email: '',
          subject: s.subject,
          dtTurma: s.dtTurma,
        })),
    };
  }
  if (pathname === '/api/director/summary') {
    const reqTurma = params.get('turma') || user.dtTurma || '2º A';
    const stats = state.moodStats.filter((m) => m.turma === reqTurma);
    const overallByMood = emptyMoodCounts();
    let totalEntries = 0;
    for (const st of stats) {
      totalEntries += st.totalCount;
      for (const m of MOODS) overallByMood[m.id] += st.byMood[m.id] ?? 0;
    }
    return {
      turma: reqTurma,
      course: TURMA_COURSES[reqTurma] || '',
      enrolledCount: getEnrolledStudentsByTurma(reqTurma).length,
      studentCount: state.roster.filter((s) => s.turma === reqTurma).length,
      leaderName: state.roster.find((s) => s.turma === reqTurma && s.isLeader)?.name || null,
      totalEntries,
      overallByMood,
      dailySummaries: stats.map((st) => ({
        date: st.date,
        totalCount: st.totalCount,
        goodCount: st.goodCount,
        neutralCount: st.neutralCount,
        badCount: st.badCount,
      })),
      activeAlertsCount: state.alerts.filter(
        (a) => a.reporterTurma === reqTurma && a.status !== 'resolvido'
      ).length,
      totalAlertsCount: state.alerts.filter((a) => a.reporterTurma === reqTurma).length,
    };
  }
  if (pathname === '/api/teacher-notes' && method === 'GET') {
    return { notes: state.teacherNotes };
  }
  if (pathname === '/api/teacher-notes' && method === 'POST') {
    const note: TeacherDayNote = {
      id: `demo_note_${Date.now()}`,
      teacherId: user.id,
      teacherName: user.name,
      turma: String(body.turma || user.turma),
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      subject: String(body.subject || user.subjectSpecialty || 'Docência'),
      message: String(body.message || body.text || ''),
      createdAt: new Date().toISOString(),
    };
    state.teacherNotes.unshift(note);
    return { note };
  }
  if (pathname === '/api/stickers' && method === 'GET') {
    return { stickers: state.stickers };
  }
  if (pathname === '/api/moods' && method === 'GET') {
    const turmaFilter = params.get('turma') || '';
    const stats = turmaFilter
      ? state.moodStats.filter((s) => s.turma === turmaFilter)
      : state.moodStats;
    const byMood = emptyMoodCounts();
    let totalEntries = 0;
    for (const st of stats) {
      totalEntries += st.totalCount;
      for (const m of MOODS) byMood[m.id] += st.byMood[m.id] ?? 0;
    }
    return {
      moods: state.moods,
      aggregate: isStaff(user.role)
        ? {
            totalEntries,
            byMood,
            recentDays: stats.slice(0, 14).map((s) => ({
              date: s.date,
              total: s.totalCount,
              positiveCount: s.goodCount,
              attentionCount: s.badCount,
            })),
            topFactors: [
              { factor: 'Trabalho em grupo', count: 8 },
              { factor: 'Ritmo das aulas', count: 5 },
            ],
          }
        : null,
    };
  }
  if (pathname === '/api/moods' && method === 'POST') {
    const date = String(body.date || '');
    const entry: MoodEntry = {
      id: `demo_mood_${date}`,
      userId: user.id,
      date,
      mood: body.mood as MoodId,
      factors: Array.isArray(body.factors) ? (body.factors as string[]) : [],
      note: String(body.note || ''),
      updatedAt: new Date().toISOString(),
    };
    state.moods = [entry, ...state.moods.filter((m) => m.date !== date)];
    return { entry };
  }
  if (pathname.startsWith('/api/moods/') && method === 'DELETE') {
    const date = decodeURIComponent(pathname.replace('/api/moods/', ''));
    state.moods = state.moods.filter((m) => m.date !== date);
    return { ok: true };
  }
  if (pathname === '/api/draws' && method === 'GET') {
    const t = params.get('turma') || '';
    return { draws: t ? state.draws.filter((d) => d.turma === t) : state.draws };
  }
  if (pathname === '/api/draws/generate' && method === 'POST') {
    const cleanTurma = String(body.turma || '2º A');
    const cleanSubject = String(body.subject || 'Projeto Integrador');
    const requestedIds = Array.isArray(body.studentIds) ? (body.studentIds as string[]) : [];
    const registered = state.roster.filter((s) => s.turma === cleanTurma);
    const seen = new Set(registered.map((s) => normalizeStudentName(s.name)));
    const fullPool = [...registered];
    for (const e of getEnrolledStudentsByTurma(cleanTurma)) {
      if (!seen.has(normalizeStudentName(e.name))) {
        fullPool.push({
          id: `enrolled_${e.turma}_${e.number}`,
          name: e.name,
          role: 'student',
          isLeader: false,
          turma: e.turma,
          course: e.course,
          skills: [],
          customSkills: [],
          preference: 'equilibrado',
          bio: '',
        });
      }
    }
    const pool =
      requestedIds.length > 0 ? fullPool.filter((s) => requestedIds.includes(s.id)) : fullPool;
    const draw = generateInclusiveTeams({
      students: pool,
      pastDraws: state.draws.filter((d) => d.turma === cleanTurma),
      teamCount: Math.max(1, Math.min(Number(body.teamCount) || 2, pool.length)),
      subject: cleanSubject,
      turma: cleanTurma,
      createdById: user.id,
      createdByName: user.name,
    });
    return { draw };
  }
  if (pathname === '/api/draws' && method === 'POST') {
    const record = { ...(body.draw as TeamDraw), id: `demo_draw_${Date.now()}` };
    state.draws.unshift(record);
    return { draw: record };
  }
  if (pathname.startsWith('/api/draws/') && pathname.endsWith('/share') && method === 'POST') {
    const parts = pathname.split('/');
    const drawId = decodeURIComponent(parts[3] || '');
    let draw = state.draws.find((x) => x.id === drawId);
    if (!draw && body.draw) {
      draw = { ...(body.draw as TeamDraw), id: `demo_draw_${Date.now()}` };
      state.draws.unshift(draw);
    }
    if (!draw) throw new Error('Sorteio não encontrado.');
    const teamNumber = typeof body.teamNumber === 'number' ? body.teamNumber : undefined;
    const nowIso = new Date().toISOString();
    const { updatedDraw, groupNotices } = buildGroupShareResult(draw, user, nowIso, teamNumber, 'demo_group');
    Object.assign(draw, updatedDraw);
    state.notices.unshift(...groupNotices);
    return { draw: updatedDraw, sentCount: groupNotices.length };
  }
  if (pathname.startsWith('/api/draws/') && pathname.endsWith('/feedback') && method === 'PATCH') {
    const parts = pathname.split('/');
    const drawId = decodeURIComponent(parts[3] || '');
    const teamNumber = Number(parts[5]);
    const d = state.draws.find((x) => x.id === drawId);
    if (!d) throw new Error('Sorteio não encontrado.');
    const t = d.teams.find((x) => x.teamNumber === teamNumber);
    if (t) {
      if (body.rating === null) delete t.feedback;
      else {
        t.feedback = {
          rating: body.rating as TeamFeedbackRating,
          updatedAt: new Date().toISOString(),
        };
      }
    }
    return { draw: { ...d } };
  }
  if (pathname === '/api/alerts/summary') {
    return {
      totalActive: user.isSupportCoordinator
        ? state.alerts.filter((a) => a.status !== 'resolvido').length
        : 0,
      turmaSummaries: TURMAS.map((t) => ({
        turma: t,
        course: TURMA_COURSES[t] || '',
        directorName: resolveDirectorForTurmaFromDirectory(t, staffDir),
        activeCount: state.alerts.filter((a) => a.reporterTurma === t && a.status !== 'resolvido')
          .length,
        totalCount: state.alerts.filter((a) => a.reporterTurma === t).length,
      })),
      myDtTurma: user.dtTurma || null,
      myDtActiveCount: 0,
      myDtTotalCount: 0,
      supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
      isSupportCoordinator: Boolean(user.isSupportCoordinator),
    };
  }
  if (pathname === '/api/alerts/calendar') {
    const date = state.alerts[0]?.incidentDate || new Date().toISOString().slice(0, 10);
    return {
      isCoordinator: Boolean(user.isSupportCoordinator),
      turma: params.get('turma') || user.dtTurma || '',
      days: [{ date, count: state.alerts.length, openCount: state.alerts.length, resolvedCount: 0 }],
      alerts: user.isSupportCoordinator ? state.alerts : [],
    };
  }
  if (pathname === '/api/alerts' && method === 'GET') {
    return {
      alerts: user.isSupportCoordinator
        ? state.alerts
        : state.alerts.filter((a) => a.reporterId === user.id).map(sanitizeAlertForStudent),
      supportConfig: user.isSupportCoordinator
        ? { supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre', supportEmail: SUPPORT_DEFAULT_EMAIL }
        : undefined,
      isSupportCoordinator: Boolean(user.isSupportCoordinator),
    };
  }
  if (pathname === '/api/alerts' && method === 'POST') {
    const nowIso = new Date().toISOString();
    const alert: RedAlert = {
      id: `demo_alert_${Date.now()}`,
      protocol: `AV-2026-${String(state.alerts.length + 1).padStart(3, '0')}`,
      reporterId: user.id,
      reporterName: user.name,
      reporterEmail: user.email,
      reporterTurma: user.turma,
      directorName: resolveDirectorForTurmaFromDirectory(user.turma, staffDir) || 'Diretor(a)',
      category: body.category as AlertCategory,
      location: String(body.location || ''),
      incidentDate: String(body.incidentDate || nowIso.slice(0, 10)),
      description: String(body.description || ''),
      formattedSupportMessage: String(body.description || ''),
      supportTargetEmail: '',
      emailDeliveryStatus: 'queued_no_smtp',
      emailDeliveryNote: 'Modo demonstração interativo.',
      status: 'recebido',
      managementNote: '',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.alerts.unshift(alert);
    return { alert: sanitizeAlertForStudent(alert) };
  }
  if (pathname.startsWith('/api/alerts/') && pathname.endsWith('/messages') && method === 'POST') {
    const alertId = decodeURIComponent(pathname.replace('/api/alerts/', '').replace('/messages', ''));
    const existing = state.alerts.find((a) => a.id === alertId);
    if (!existing) throw new Error('Protocolo não encontrado.');
    const msg: AlertMessage = {
      id: `demo_msg_${Date.now()}`,
      senderRole: user.isSupportCoordinator ? 'support' : 'student',
      senderName: user.isSupportCoordinator ? `${user.name} (Rede de Apoio)` : user.name,
      body: String(body.body || ''),
      createdAt: new Date().toISOString(),
    };
    existing.messages = [...(existing.messages || []), msg];
    existing.updatedAt = new Date().toISOString();
    return { alert: user.isSupportCoordinator ? existing : sanitizeAlertForStudent(existing) };
  }
  if (pathname.startsWith('/api/alerts/') && method === 'PATCH') {
    const alertId = decodeURIComponent(pathname.replace('/api/alerts/', ''));
    const existing = state.alerts.find((a) => a.id === alertId);
    if (!existing) throw new Error('Protocolo não encontrado.');
    if (typeof body.status === 'string' && VALID_ALERT_STATUS.has(body.status as AlertStatus)) {
      existing.status = body.status as AlertStatus;
    }
    if (typeof body.managementNote === 'string') existing.managementNote = body.managementNote;
    existing.updatedByName = user.name;
    existing.updatedAt = new Date().toISOString();
    return { alert: { ...existing } };
  }

  return {};
}

// =========================================================================
// Firebase Auth + Firestore Real Production Layer
// =========================================================================

let authReadyPromise: Promise<FirebaseUser | null> | null = null;

export function waitForAuthReady(): Promise<FirebaseUser | null> {
  if (isDemoSession()) return Promise.resolve(null);
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!authReadyPromise) {
    authReadyPromise = new Promise<FirebaseUser | null>((resolve) => {
      const unsub = onAuthStateChanged(auth, (fbUser) => {
        unsub();
        resolve(fbUser);
      });
    });
  }
  return authReadyPromise;
}

export async function signOutFirebaseSession(): Promise<void> {
  clearDemoSession();
  authReadyPromise = null;
  await signOut(auth);
}

async function readSupportConfigInternal(
  userRole?: UserRole,
  userEmail?: string
): Promise<SupportConfig> {
  let supportName = 'Rede de Apoio Escolar · EEEP Adriano Nobre';
  let supportEmail = SUPPORT_DEFAULT_EMAIL;

  try {
    const publicSnap = await getDoc(doc(db, 'config', 'publicSupport'));
    if (publicSnap.exists()) {
      const data = publicSnap.data();
      if (typeof data.supportName === 'string' && data.supportName.trim()) {
        supportName = data.supportName.trim();
      }
    }
  } catch {
    // Fallback to default display name
  }

  const mayBeCoord =
    userRole === 'management' ||
    (userEmail ? isSupportCoordinatorEmail(userEmail) : false);

  if (mayBeCoord) {
    try {
      const privSnap = await getDoc(doc(db, 'config', 'support'));
      if (privSnap.exists()) {
        const data = privSnap.data();
        if (typeof data.supportName === 'string' && data.supportName.trim()) {
          supportName = data.supportName.trim();
        }
        if (typeof data.supportEmail === 'string' && data.supportEmail.trim()) {
          supportEmail = data.supportEmail.trim();
        }
      }
    } catch {
      // Non-coordinator cleanly ignored
    }
  }

  return { supportName, supportEmail };
}

async function requireCurrentUser(): Promise<{
  fbUser: FirebaseUser;
  user: UserProfile;
  supportConfig: SupportConfig;
}> {
  const fbUser = await waitForAuthReady();
  if (!fbUser) {
    throw new Error('Sessão não autenticada. Faça login para continuar.');
  }
  const snap = await getDoc(doc(db, 'users', fbUser.uid));
  if (!snap.exists()) {
    throw new Error('Conclua seu cadastro na escola antes de continuar.');
  }
  const raw = snap.data();
  const supportConfig = await readSupportConfigInternal(
    raw.role as UserRole,
    fbUser.email || raw.email
  );
  const user = formatUserProfile(raw, fbUser.uid, supportConfig.supportEmail);
  return { fbUser, user, supportConfig };
}

async function syncRosterDoc(user: UserProfile, ownerUid: string): Promise<void> {
  if (user.role !== 'student') return;
  const item: Record<string, unknown> = {
    ...toStudentRosterItem(user),
  };
  if (ownerUid) {
    item.ownerUid = ownerUid;
  }
  await setDoc(doc(db, 'roster', user.id), item, { merge: true });
}

function getOfficialDirectoryDefaults(): StaffDirectoryEntry[] {
  return OFFICIAL_STAFF_2026.map((s) => ({
    id: `staff_${s.number}`,
    number: s.number,
    name: s.name,
    role: s.defaultRole,
    subject: s.defaultSubject,
    dtTurma: s.defaultDtTurma || '',
    teachingTurmas: s.defaultDtTurma ? [s.defaultDtTurma] : [],
    email: s.defaultRole === 'support' ? SUPPORT_DEFAULT_EMAIL : '',
    isSupportLead: s.defaultRole === 'support',
  }));
}

async function readStaffDirectory(): Promise<StaffDirectoryEntry[]> {
  const defaults = getOfficialDirectoryDefaults();
  try {
    const snap = await getDocs(collection(db, 'staffDirectory'));
    if (snap.empty) return defaults;
    const byNum = new Map<number, StaffDirectoryEntry>();
    for (const d of defaults) byNum.set(d.number, d);
    snap.forEach((docSnap) => {
      const data = docSnap.data() as StaffDirectoryEntry;
      if (typeof data.number === 'number') {
        byNum.set(data.number, { ...data, id: docSnap.id });
      }
    });
    return Array.from(byNum.values()).sort((a, b) => a.number - b.number);
  } catch {
    return defaults;
  }
}

function resolveDirectorForTurmaFromDirectory(
  turma: string,
  staffDir: StaffDirectoryEntry[],
  teacherUsers?: UserProfile[]
): string | null {
  const dtUser = teacherUsers?.find((u) => u.role === 'teacher' && u.dtTurma === turma);
  if (dtUser) return dtUser.name;
  const dtDir = staffDir.find((s) => s.dtTurma === turma);
  if (dtDir) return dtDir.name;
  const off = OFFICIAL_STAFF_2026.find((s) => s.defaultDtTurma === turma);
  return off ? off.name : null;
}

async function queryRosterForUser(
  user: UserProfile,
  turmaFilter?: string
): Promise<StudentRosterItem[]> {
  let docsData: (StudentRosterItem & { ownerUid?: string })[] = [];

  if (isStudentOrLeader(user.role)) {
    const q = query(collection(db, 'roster'), where('turma', '==', user.turma));
    const snap = await getDocs(q);
    docsData = snap.docs.map((d) => ({
      ...(d.data() as StudentRosterItem & { ownerUid?: string }),
      id: d.id,
    }));
  } else if (user.role === 'teacher') {
    const allowed = getTeacherAllowedTurmas(user);
    if (turmaFilter && !allowed.includes(turmaFilter)) {
      throw new Error('Você só tem acesso às turmas em que dá aula.');
    }
    const targetTurmas = turmaFilter ? [turmaFilter] : allowed;
    const chunks: string[][] = [];
    for (let i = 0; i < targetTurmas.length; i += 10) {
      chunks.push(targetTurmas.slice(i, i + 10));
    }
    for (const chunk of chunks) {
      const q =
        chunk.length === 1
          ? query(collection(db, 'roster'), where('turma', '==', chunk[0]))
          : query(collection(db, 'roster'), where('turma', 'in', chunk));
      const snap = await getDocs(q);
      snap.forEach((d) =>
        docsData.push({ ...(d.data() as StudentRosterItem & { ownerUid?: string }), id: d.id })
      );
    }
  } else {
    const q = turmaFilter
      ? query(collection(db, 'roster'), where('turma', '==', turmaFilter))
      : collection(db, 'roster');
    const snap = await getDocs(q);
    docsData = snap.docs.map((d) => ({
      ...(d.data() as StudentRosterItem & { ownerUid?: string }),
      id: d.id,
    }));
  }

  const deduped = new Map<string, StudentRosterItem>();
  for (const item of docsData) {
    const key = `${item.turma}__${normalizeStudentName(item.name)}`;
    const existing = deduped.get(key);
    const clean = toStudentRosterItem(item);
    if (!existing) {
      deduped.set(key, clean);
    } else if (existing.id.startsWith('stu_') && !clean.id.startsWith('stu_')) {
      const cleanCustom = clean.customSkills || [];
      const existingCustom = existing.customSkills || [];
      deduped.set(key, {
        ...clean,
        skills: clean.skills.length > 0 ? clean.skills : existing.skills,
        customSkills: cleanCustom.length > 0 ? cleanCustom : existingCustom,
        isLeader: clean.isLeader || existing.isLeader,
      });
    }
  }

  return Array.from(deduped.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

async function queryMoodDailyStats(
  user: UserProfile,
  turmaFilter?: string
): Promise<StoredMoodDailyStat[]> {
  const results: StoredMoodDailyStat[] = [];
  if (user.role === 'teacher') {
    const allowed = getTeacherAllowedTurmas(user);
    if (turmaFilter && !allowed.includes(turmaFilter)) {
      throw new Error('Você só tem acesso às turmas em que dá aula.');
    }
    const targetTurmas = turmaFilter ? [turmaFilter] : allowed;
    const chunks: string[][] = [];
    for (let i = 0; i < targetTurmas.length; i += 10) {
      chunks.push(targetTurmas.slice(i, i + 10));
    }
    for (const chunk of chunks) {
      const q =
        chunk.length === 1
          ? query(collection(db, 'moodDailyStats'), where('turma', '==', chunk[0]))
          : query(collection(db, 'moodDailyStats'), where('turma', 'in', chunk));
      const snap = await getDocs(q);
      snap.forEach((d) => results.push(d.data() as StoredMoodDailyStat));
    }
    return results;
  }

  const q = turmaFilter
    ? query(collection(db, 'moodDailyStats'), where('turma', '==', turmaFilter))
    : collection(db, 'moodDailyStats');
  const snap = await getDocs(q);
  snap.forEach((d) => results.push(d.data() as StoredMoodDailyStat));
  return results;
}

function sanitizeAlertForStudent(alert: RedAlert): RedAlert {
  const hasSupportReply =
    Boolean(alert.managementNote?.trim()) ||
    (Array.isArray(alert.messages) && alert.messages.some((m) => m.senderRole === 'support'));
  return {
    ...alert,
    supportTargetEmail: '',
    formattedSupportMessage: '',
    emailDeliveryNote: hasSupportReply
      ? 'Em acompanhamento direto neste canal pela Rede de Apoio Escolar.'
      : 'Protocolo registrado com sigilo para atendimento da Rede de Apoio Escolar.',
  };
}

function buildMilkaAlertMessage(params: {
  studentName: string;
  studentEmail: string;
  turma: string;
  course: string;
  directorName: string;
  category: AlertCategory;
  location: string;
  incidentDate: string;
  description: string;
}): string {
  const categoryLabel =
    ALERT_CATEGORIES.find((c) => c.id === params.category)?.label || params.category;
  return [
    'ALERTA VERMELHO · CANAL DE ACOLHIMENTO',
    `Estudante: ${params.studentName} (${params.studentEmail})`,
    `Turma: ${params.turma}${params.course ? ` — ${params.course}` : ''}`,
    `Diretor de Turma: ${params.directorName}`,
    `Tipo de situação: ${categoryLabel}`,
    `Local: ${params.location}`,
    `Data da ocorrência: ${params.incidentDate}`,
    '',
    'Relato:',
    params.description,
  ].join('\n');
}

function studentMatchesRecipient(n: DirectorNotice, user: UserProfile): boolean {
  const hasIdList = Boolean(n.recipientIds && n.recipientIds.length > 0);
  const hasNameList = Boolean(n.recipientNames && n.recipientNames.length > 0);
  if (!hasIdList && !hasNameList) return true;
  if (hasIdList && n.recipientIds!.includes(user.id)) return true;
  if (hasNameList) {
    const myNorm = normalizeStudentName(user.name);
    if (n.recipientNames!.some((rName) => normalizeStudentName(rName) === myNorm)) return true;
  }
  return false;
}

function isNoticeVisibleToUser(n: DirectorNotice, user: UserProfile, forBell = false): boolean {
  const scope = n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt');
  if (scope === 'geral' || n.turma === 'GERAL') {
    if (forBell && n.teacherId === user.id) return false;
    return true;
  }

  if (scope === 'group') {
    if (!isStudentOrLeader(user.role)) return false;
    if (user.turma !== n.turma) return false;
    return studentMatchesRecipient(n, user);
  }

  if (n.targetAudience === 'dt') {
    if (isStudentOrLeader(user.role)) return false;
    if (forBell && n.teacherId === user.id) return false;
    if (user.role === 'teacher') {
      return user.dtTurma === n.turma;
    }
    return user.role === 'management' && !forBell;
  }

  if (n.targetAudience === 'both') {
    if (isStudentOrLeader(user.role)) {
      return user.turma === n.turma && studentMatchesRecipient(n, user);
    }
    if (forBell && n.teacherId === user.id) return false;
    if (user.role === 'management') return !forBell;
    if (scope === 'teacher') {
      return user.dtTurma === n.turma || Boolean(n.recipientIds?.includes(user.id));
    }
    return getTeacherAllowedTurmas(user).includes(n.turma);
  }

  if (n.targetAudience === 'teachers') {
    if (isStudentOrLeader(user.role)) return false;
    if (forBell && n.teacherId === user.id) return false;
    if (user.role === 'management') return !forBell;
    if (n.recipientIds && n.recipientIds.length > 0) {
      return n.recipientIds.includes(user.id);
    }
    return getTeacherAllowedTurmas(user).includes(n.turma);
  }

  if (!isStudentOrLeader(user.role)) {
    if (forBell) return false;
    return user.role === 'management';
  }
  return user.turma === n.turma && studentMatchesRecipient(n, user);
}

function buildNoticeDocument(params: {
  user: UserProfile;
  body: Record<string, unknown>;
  rosterPool: StudentRosterItem[];
  directorsByTurma: Map<string, string>;
  idPrefix?: string;
}): DirectorNotice {
  const { user, body, rosterPool, directorsByTurma, idPrefix = 'notice' } = params;
  const requestedScope = body.scope;
  const scope: 'geral' | 'dt' | 'teacher' =
    requestedScope === 'geral'
      ? 'geral'
      : requestedScope === 'teacher'
        ? 'teacher'
        : 'dt';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
  const kind: 'aviso' | 'recado' = body.kind === 'recado' ? 'recado' : 'aviso';

  if (title.length < 3 || message.length < 4) {
    throw new Error('Informe título (mín. 3 letras) e mensagem (mín. 4 letras).');
  }

  let targetTurma = 'GERAL';
  let targetAudience: NoticeAudience = 'students';
  let recipientIds: string[] = [];
  let recipientNames: string[] = [];
  let publicTurmaKey = '';

  if (scope === 'geral') {
    if (user.role !== 'management' && !user.isSupportCoordinator) {
      throw new Error('Apenas a Gestão Escolar pode publicar avisos gerais.');
    }
    targetAudience = 'both';
  } else {
    targetTurma =
      typeof body.turma === 'string' && TURMAS.includes(body.turma.trim())
        ? body.turma.trim()
        : user.dtTurma || getTeacherAllowedTurmas(user)[0] || '';

    const isAllowedDtScope =
      user.role === 'management' ||
      Boolean(user.isSupportCoordinator) ||
      (user.role === 'teacher' && user.dtTurma === targetTurma);
    const isAllowedTeacherScope =
      user.role === 'management' ||
      Boolean(user.isSupportCoordinator) ||
      (user.role === 'teacher' && getTeacherAllowedTurmas(user).includes(targetTurma));

    if (!targetTurma || (scope === 'dt' && !isAllowedDtScope) || (scope === 'teacher' && !isAllowedTeacherScope)) {
      throw new Error('Você só pode enviar mensagens para as turmas em que atua.');
    }

    targetAudience =
      body.targetAudience === 'teachers' ||
      body.targetAudience === 'dt' ||
      body.targetAudience === 'both'
        ? body.targetAudience
        : 'students';

    if (Array.isArray(body.recipientIds) && body.recipientIds.length > 0) {
      recipientIds = body.recipientIds.filter((x): x is string => typeof x === 'string').slice(0, 60);
      recipientNames = recipientIds
        .map((id) => rosterPool.find((r) => r.id === id)?.name)
        .filter((n): n is string => Boolean(n));
    } else if (targetAudience === 'dt') {
      const dtName = directorsByTurma.get(targetTurma);
      recipientNames = [dtName ? `DT · ${dtName}` : `DT · ${targetTurma}`];
    }

    const isStudentBroadcast =
      recipientIds.length === 0 && (targetAudience === 'students' || targetAudience === 'both');
    if (isStudentBroadcast) {
      publicTurmaKey = targetTurma;
    }
  }

  const id = `${idPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    turma: targetTurma,
    scope,
    targetAudience,
    recipientIds: recipientIds.length > 0 ? recipientIds : undefined,
    recipientNames: recipientNames.length > 0 ? recipientNames : undefined,
    publicTurmaKey: publicTurmaKey || undefined,
    senderRole: user.role === 'management' ? 'management' : 'teacher',
    senderSubject: user.subjectSpecialty || user.managementRole || undefined,
    kind,
    title,
    message,
    teacherId: user.id,
    teacherName: user.name,
    createdAt: new Date().toISOString(),
  };
}

function buildGroupShareResult(
  draw: TeamDraw,
  user: UserProfile,
  nowIso: string,
  teamNumber?: number,
  idPrefix = 'notice_grp'
): { updatedDraw: TeamDraw; groupNotices: DirectorNotice[] } {
  const targetTeams =
    typeof teamNumber === 'number'
      ? draw.teams.filter((t) => t.teamNumber === teamNumber)
      : draw.teams;
  if (targetTeams.length === 0) {
    throw new Error('Grupo não encontrado para compartilhamento.');
  }

  const sharedTeamSet = new Set(targetTeams.map((t) => t.teamNumber));
  const groupNotices: DirectorNotice[] = targetTeams.map((team) => {
    const memberNames = team.members.map((m) => m.name);
    const memberIds = team.members.map((m) => m.id);
    const id = `${idPrefix}_${team.teamNumber}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const memberLines = memberNames.map((n) => `• ${n}`).join('\n');
    return {
      id,
      turma: draw.turma,
      scope: 'group',
      targetAudience: 'students',
      recipientIds: memberIds,
      recipientNames: memberNames,
      senderRole: 'teacher',
      senderSubject: draw.subject,
      groupMeta: {
        drawId: draw.id,
        subject: draw.subject,
        turma: draw.turma,
        teamNumber: team.teamNumber,
        teamName: team.teamName,
        memberNames,
      },
      kind: 'aviso',
      title: `${team.teamName} · ${draw.subject} (${draw.turma})`,
      message: `Você integra o ${team.teamName} na disciplina de ${draw.subject} (${draw.turma}).\nComponentes do grupo:\n${memberLines}`,
      teacherId: user.id,
      teacherName: user.name,
      createdAt: nowIso,
    };
  });

  const updatedDraw: TeamDraw = {
    ...draw,
    teams: draw.teams.map((t) =>
      sharedTeamSet.has(t.teamNumber) ? { ...t, sharedAt: nowIso } : t
    ),
  };

  return { updatedDraw, groupNotices };
}

function mapFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Já existe uma conta cadastrada com este e-mail.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um e-mail válido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'permission-denied':
      return 'Sem permissão para acessar estes dados.';
    default:
      return err instanceof Error ? err.message : 'Erro ao processar solicitação.';
  }
}

async function resolveGoogleOnboardingHints(
  fbUser: FirebaseUser,
  staffDir: StaffDirectoryEntry[]
) {
  const emailLower = (fbUser.email || '').trim().toLowerCase();
  const displayName = fbUser.displayName || '';
  const forcedStudent = isStudentDomainEmail(emailLower);
  const isMilcaEmail = emailLower === SUPPORT_DEFAULT_EMAIL.toLowerCase();

  const staffMatch = forcedStudent
    ? undefined
    : staffDir.find((s) => s.email && s.email.toLowerCase() === emailLower) ||
      (displayName
        ? (() => {
            const off = findOfficialStaffByName(displayName);
            return off ? staffDir.find((s) => s.number === off.number) : undefined;
          })()
        : undefined);

  const enrolledHint = displayName ? findEnrolledStudent(displayName) : null;
  const suggestedRole: UserRole = forcedStudent
    ? 'student'
    : isMilcaEmail
      ? 'management'
      : staffMatch
        ? staffMatch.role === 'management' || staffMatch.role === 'support'
          ? 'management'
          : 'teacher'
        : 'student';

  return {
    googleProfile: {
      name: displayName,
      email: emailLower,
      photoUrl: fbUser.photoURL || '',
    },
    hints: {
      lockedRole: forcedStudent ? ('student' as UserRole) : undefined,
      suggestedRole,
      suggestedManagementRole: isMilcaEmail ? 'Rede de Apoio' : undefined,
      suggestedTurma: enrolledHint?.turma || staffMatch?.dtTurma || '2º A',
      suggestedName:
        (isMilcaEmail ? SUPPORT_LEAD_NAME : '') ||
        enrolledHint?.name ||
        staffMatch?.name ||
        displayName ||
        '',
      suggestedSubject: staffMatch?.subject || '',
      suggestedDtTurma: staffMatch?.dtTurma || '',
      suggestedTeachingTurmas: staffMatch?.teachingTurmas || [],
    },
  };
}

function buildStudentUserData(params: {
  uid: string;
  email: string;
  candidateName: string;
  turma: string;
  photoUrl?: string;
  skills?: unknown;
  customSkills?: unknown;
  preference?: unknown;
  bio?: unknown;
  isLeader?: boolean;
}): UserProfile {
  if (!TURMAS.includes(params.turma)) {
    throw new Error('Selecione uma turma oficial de 1º A a 3º D.');
  }
  const enrolledInTurma = findEnrolledStudent(params.candidateName, params.turma);
  if (!enrolledInTurma) {
    const enrolledAnywhere = findEnrolledStudent(params.candidateName);
    if (enrolledAnywhere) {
      throw new Error(
        `${enrolledAnywhere.name} está matriculado(a) no ${enrolledAnywhere.turma} (${enrolledAnywhere.course}). Selecione a turma correta para continuar.`
      );
    }
    throw new Error(
      'Acesso estudantil disponível apenas para estudantes matriculados em 2026 na EEEP Adriano Nobre. Confira seu nome completo exatamente como consta na matrícula.'
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: params.uid,
    name: enrolledInTurma.name,
    email: params.email,
    photoUrl: params.photoUrl || undefined,
    role: 'student',
    isLeader: Boolean(params.isLeader),
    isSupportCoordinator: false,
    turma: enrolledInTurma.turma,
    course: enrolledInTurma.course || TURMA_COURSES[enrolledInTurma.turma] || '',
    skills: sanitizeSkills(params.skills),
    customSkills: sanitizeCustomSkills(params.customSkills),
    preference: sanitizePreference(params.preference),
    bio: typeof params.bio === 'string' ? params.bio.trim().slice(0, 220) : '',
    lgpdAcceptedAt: nowIso,
    createdAt: nowIso,
  };
}

function buildStaffUserData(params: {
  uid: string;
  email: string;
  name: string;
  role: 'teacher' | 'management';
  photoUrl?: string;
  managementRole?: string;
  turma: string;
  dtTurma?: string;
  teachingTurmas?: unknown;
  subjectSpecialty?: string;
  bio?: string;
  staffDir: StaffDirectoryEntry[];
  supportEmail?: string;
}): UserProfile {
  const isMilcaEmail = params.email.toLowerCase() === SUPPORT_DEFAULT_EMAIL.toLowerCase();
  const isCoord = isSupportCoordinatorEmail(params.email, params.supportEmail);
  const nowIso = new Date().toISOString();

  if (params.role === 'management') {
    const cleanMgmtRole = isMilcaEmail
      ? 'Rede de Apoio'
      : params.managementRole?.trim().slice(0, 60) || 'Gestão Escolar';
    return {
      id: params.uid,
      name: isMilcaEmail ? SUPPORT_LEAD_NAME : params.name.trim().slice(0, 80),
      email: params.email,
      photoUrl: params.photoUrl || undefined,
      role: 'management',
      isLeader: false,
      managementRole: cleanMgmtRole,
      isSupportCoordinator: isCoord,
      turma: cleanMgmtRole,
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: params.bio?.trim().slice(0, 220) || '',
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    };
  }

  const matchedStaff =
    params.staffDir.find((s) => s.email && s.email.toLowerCase() === params.email.toLowerCase()) ||
    findOfficialStaffByName(params.name);

  let resolvedDtTurma =
    params.dtTurma && TURMAS.includes(params.dtTurma.trim()) ? params.dtTurma.trim() : undefined;
  if (!resolvedDtTurma && matchedStaff) {
    const staffDt =
      'dtTurma' in matchedStaff ? matchedStaff.dtTurma : matchedStaff.defaultDtTurma;
    if (staffDt && TURMAS.includes(staffDt)) {
      resolvedDtTurma = staffDt;
    }
  }

  let resolvedTeaching = sanitizeTeachingTurmas(params.teachingTurmas, resolvedDtTurma);
  if (resolvedTeaching.length === 0 && matchedStaff && 'teachingTurmas' in matchedStaff) {
    resolvedTeaching = sanitizeTeachingTurmas(matchedStaff.teachingTurmas, resolvedDtTurma);
  }
  if (resolvedTeaching.length === 0) {
    resolvedTeaching = TURMAS.includes(params.turma) ? [params.turma] : ['2º A'];
  }

  const resolvedSubject =
    params.subjectSpecialty?.trim().slice(0, 60) ||
    (matchedStaff
      ? 'subject' in matchedStaff
        ? matchedStaff.subject
        : matchedStaff.defaultSubject
      : undefined);

  const primaryTurma = resolvedDtTurma || resolvedTeaching[0] || params.turma || '2º A';

  return {
    id: params.uid,
    name: params.name.trim().slice(0, 80),
    email: params.email,
    photoUrl: params.photoUrl || undefined,
    role: 'teacher',
    isLeader: false,
    isSupportCoordinator: isCoord,
    turma: primaryTurma,
    dtTurma: resolvedDtTurma,
    teachingTurmas: resolvedTeaching,
    subjectSpecialty: resolvedSubject,
    skills: [],
    customSkills: [],
    preference: 'equilibrado',
    bio: params.bio?.trim().slice(0, 220) || '',
    lgpdAcceptedAt: nowIso,
    createdAt: nowIso,
  };
}

async function adjustMoodDailyStats(params: {
  turma: string;
  date: string;
  remove?: { mood: MoodId; factors: string[] } | null;
  add?: { mood: MoodId; factors: string[] } | null;
}): Promise<void> {
  const ref = doc(db, 'moodDailyStats', makeMoodStatDocId(params.turma, params.date));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current: StoredMoodDailyStat = snap.exists()
      ? (snap.data() as StoredMoodDailyStat)
      : {
          turma: params.turma,
          date: params.date,
          totalCount: 0,
          goodCount: 0,
          neutralCount: 0,
          badCount: 0,
          byMood: emptyMoodCounts(),
          factors: {},
        };

    const byMood: Record<MoodId, number> = { ...emptyMoodCounts(), ...(current.byMood || {}) };
    const factors: Record<string, number> = { ...(current.factors || {}) };
    let totalCount = current.totalCount || 0;
    let goodCount = current.goodCount || 0;
    let neutralCount = current.neutralCount || 0;
    let badCount = current.badCount || 0;

    if (params.remove) {
      totalCount = Math.max(0, totalCount - 1);
      byMood[params.remove.mood] = Math.max(0, (byMood[params.remove.mood] ?? 0) - 1);
      if (GOOD_MOODS.has(params.remove.mood)) goodCount = Math.max(0, goodCount - 1);
      else if (NEUTRAL_MOODS.has(params.remove.mood)) neutralCount = Math.max(0, neutralCount - 1);
      else badCount = Math.max(0, badCount - 1);
      for (const f of params.remove.factors || []) {
        const nextVal = Math.max(0, (factors[f] ?? 0) - 1);
        if (nextVal === 0) delete factors[f];
        else factors[f] = nextVal;
      }
    }

    if (params.add) {
      totalCount += 1;
      byMood[params.add.mood] = (byMood[params.add.mood] ?? 0) + 1;
      if (GOOD_MOODS.has(params.add.mood)) goodCount += 1;
      else if (NEUTRAL_MOODS.has(params.add.mood)) neutralCount += 1;
      else badCount += 1;
      for (const f of params.add.factors || []) {
        factors[f] = (factors[f] ?? 0) + 1;
      }
    }

    tx.set(ref, {
      turma: params.turma,
      date: params.date,
      totalCount,
      goodCount,
      neutralCount,
      badCount,
      byMood,
      factors,
      updatedAt: new Date().toISOString(),
    });
  });
}

async function adjustAlertCalendarDay(params: {
  turma: string;
  date: string;
  deltaCount: number;
  deltaOpen: number;
  deltaResolved: number;
}): Promise<void> {
  const ref = doc(db, 'alertCalendar', makeAlertCalendarDocId(params.turma, params.date));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const cur: StoredAlertCalendarDoc = snap.exists()
      ? (snap.data() as StoredAlertCalendarDoc)
      : {
          turma: params.turma,
          date: params.date,
          count: 0,
          openCount: 0,
          resolvedCount: 0,
        };
    tx.set(ref, {
      turma: params.turma,
      date: params.date,
      count: Math.max(0, (cur.count || 0) + params.deltaCount),
      openCount: Math.max(0, (cur.openCount || 0) + params.deltaOpen),
      resolvedCount: Math.max(0, (cur.resolvedCount || 0) + params.deltaResolved),
      updatedAt: new Date().toISOString(),
    });
  });
}

function buildTurmaAlertSummaries(
  turmas: string[],
  calendarDocs: StoredAlertCalendarDoc[],
  staffDir: StaffDirectoryEntry[],
  teacherUsers?: UserProfile[]
): TurmaAlertSummary[] {
  return turmas.map((turma) => {
    const matching = calendarDocs.filter((c) => c.turma === turma);
    const activeCount = matching.reduce((acc, d) => acc + (d.openCount || 0), 0);
    const totalCount = matching.reduce((acc, d) => acc + (d.count || 0), 0);
    return {
      turma,
      course: TURMA_COURSES[turma] || '',
      directorName: resolveDirectorForTurmaFromDirectory(turma, staffDir, teacherUsers),
      activeCount,
      totalCount,
    };
  });
}

export async function dispatchApiRequest<T>(
  rawPath: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    return (await handleRoute(rawPath, options)) as T;
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorMessage(err));
  }
}

async function handleRoute(rawPath: string, options: RequestInit): Promise<unknown> {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryString = ''] = rawPath.split('?');
  const params = new URLSearchParams(queryString);
  const body =
    typeof options.body === 'string' && options.body.trim()
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : {};

  if (pathname === '/api/auth/demo' && method === 'POST') {
    const demoRole = (body.role as DemoRoleKey) || 'student';
    const validRole: DemoRoleKey =
      demoRole === 'teacher' || demoRole === 'teacher_dt' || demoRole === 'management'
        ? demoRole
        : 'student';
    activeDemoRole = validRole;
    demoSandbox = loadOrInitDemoSandbox(validRole);
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, validRole);
    } catch {
      // Ignore
    }
    return { token: `demo:${validRole}`, user: demoSandbox.currentUser };
  }

  if (isDemoSession() && demoSandbox) {
    const res = handleDemoRoute(method, pathname, params, body);
    if (method !== 'GET') {
      persistDemoSandbox(demoSandbox);
    }
    return res;
  }

  // --- AUTH ---
  if (pathname === '/api/auth/me' && method === 'GET') {
    const { user } = await requireCurrentUser();
    return { user };
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    clearDemoSession();
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!rawEmail.trim() || !password) {
      throw new Error('Informe e-mail e senha.');
    }
    const email = normalizeAuthEmail(rawEmail);
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (!snap.exists()) {
      throw new Error('Perfil não encontrado. Conclua o cadastro primeiro.');
    }
    const supportConfig = await readSupportConfigInternal(snap.data().role as UserRole, email);
    const user = formatUserProfile(snap.data(), cred.user.uid, supportConfig.supportEmail);
    if (user.role === 'student') await syncRosterDoc(user, cred.user.uid);
    return { token: cred.user.uid, user };
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    clearDemoSession();
    const name = typeof body.name === 'string' ? body.name : '';
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.trim().length < 2) throw new Error('Informe seu nome completo.');
    if (rawEmail.trim().length < 3) throw new Error('Informe um e-mail ou matrícula válida.');
    if (password.length < 6) {
      throw new Error('A senha deve ter pelo menos 6 caracteres.');
    }
    if (body.lgpdAccepted !== true) {
      throw new Error(
        'É necessário autorizar o uso dos dados conforme a LGPD/LDB para concluir o cadastro.'
      );
    }

    const email = normalizeAuthEmail(rawEmail);
    const forcedStudent = isStudentDomainEmail(email);
    const cleanRole: UserRole = forcedStudent
      ? 'student'
      : body.role === 'teacher' || body.role === 'management'
        ? body.role
        : 'student';

    if (
      cleanRole === 'management' &&
      (typeof body.managementRole !== 'string' || body.managementRole.trim().length < 2)
    ) {
      throw new Error('Selecione sua função na gestão.');
    }

    const turma = typeof body.turma === 'string' && body.turma.trim() ? body.turma.trim() : '2º A';
    const staffDir = await readStaffDirectory();

    const preBuiltStudent =
      cleanRole === 'student'
        ? buildStudentUserData({
            uid: 'pending',
            email,
            candidateName: name,
            turma,
            skills: body.skills,
            customSkills: body.customSkills,
            preference: body.preference,
            bio: body.bio,
            isLeader: Boolean(body.isLeader),
          })
        : null;

    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const uid = cred.user.uid;
    const userData: UserProfile =
      cleanRole === 'student' && preBuiltStudent
        ? { ...preBuiltStudent, id: uid }
        : buildStaffUserData({
            uid,
            email,
            name,
            role: cleanRole as 'teacher' | 'management',
            managementRole:
              typeof body.managementRole === 'string' ? body.managementRole : undefined,
            turma,
            dtTurma: typeof body.dtTurma === 'string' ? body.dtTurma : undefined,
            teachingTurmas: body.teachingTurmas,
            subjectSpecialty:
              typeof body.subjectSpecialty === 'string' ? body.subjectSpecialty : undefined,
            bio: typeof body.bio === 'string' ? body.bio : undefined,
            staffDir,
          });

    await setDoc(doc(db, 'users', uid), userData);
    if (userData.role === 'student') {
      await syncRosterDoc(userData, uid);
    }
    return { token: uid, user: userData };
  }

  if (pathname === '/api/auth/google' && method === 'POST') {
    clearDemoSession();
    const fbUser = auth.currentUser || (await waitForAuthReady());
    if (!fbUser || !fbUser.email) {
      throw new Error('Sessão Google não encontrada. Tente entrar novamente.');
    }
    const uid = fbUser.uid;
    const emailLower = fbUser.email.trim().toLowerCase();
    const existingSnap = await getDoc(doc(db, 'users', uid));

    if (existingSnap.exists()) {
      const supportConfig = await readSupportConfigInternal(
        existingSnap.data().role as UserRole,
        emailLower
      );
      const user = formatUserProfile(existingSnap.data(), uid, supportConfig.supportEmail);
      if (user.role === 'student') await syncRosterDoc(user, uid);
      return { status: 'authenticated', token: uid, user };
    }

    const staffDir = await readStaffDirectory();
    const onboarding = body.onboarding as Record<string, unknown> | undefined;
    if (!onboarding || typeof onboarding !== 'object') {
      const resolved = await resolveGoogleOnboardingHints(fbUser, staffDir);
      return {
        status: 'needs_onboarding',
        ...resolved,
      };
    }

    if (onboarding.lgpdAccepted !== true) {
      throw new Error(
        'É necessário autorizar o uso dos dados conforme a LGPD/LDB para concluir o acesso.'
      );
    }

    const forcedStudent = isStudentDomainEmail(emailLower);
    const isMilcaEmail = emailLower === SUPPORT_DEFAULT_EMAIL.toLowerCase();
    const role: UserRole = forcedStudent
      ? 'student'
      : isMilcaEmail
        ? 'management'
        : onboarding.role === 'teacher' || onboarding.role === 'management'
          ? onboarding.role
          : 'student';

    const candidateName =
      typeof onboarding.name === 'string' && onboarding.name.trim().length >= 2
        ? onboarding.name.trim()
        : (fbUser.displayName || '').trim();
    if (candidateName.length < 2) {
      throw new Error('Informe seu nome completo.');
    }

    const turma =
      typeof onboarding.turma === 'string' && onboarding.turma.trim()
        ? onboarding.turma.trim()
        : '2º A';

    const userData: UserProfile =
      role === 'student'
        ? buildStudentUserData({
            uid,
            email: emailLower,
            candidateName,
            turma,
            photoUrl: fbUser.photoURL || undefined,
            isLeader: Boolean(onboarding.isLeader),
          })
        : buildStaffUserData({
            uid,
            email: emailLower,
            name: candidateName,
            role,
            photoUrl: fbUser.photoURL || undefined,
            managementRole:
              typeof onboarding.managementRole === 'string'
                ? onboarding.managementRole
                : undefined,
            turma,
            dtTurma: typeof onboarding.dtTurma === 'string' ? onboarding.dtTurma : undefined,
            teachingTurmas: onboarding.teachingTurmas,
            subjectSpecialty:
              typeof onboarding.subjectSpecialty === 'string'
                ? onboarding.subjectSpecialty
                : undefined,
            staffDir,
          });

    await setDoc(doc(db, 'users', uid), userData);
    if (userData.role === 'student') {
      await syncRosterDoc(userData, uid);
    }
    return { status: 'authenticated', token: uid, user: userData };
  }

  // --- PROFILE ---
  if ((pathname === '/api/profile' || pathname === '/api/profile/skills') && method === 'PUT') {
    const { fbUser, user, supportConfig } = await requireCurrentUser();
    const updated: UserProfile = { ...user };
    if (Array.isArray(body.skills)) updated.skills = sanitizeSkills(body.skills);
    if (Array.isArray(body.customSkills)) updated.customSkills = sanitizeCustomSkills(body.customSkills);
    if (body.preference !== undefined) updated.preference = sanitizePreference(body.preference);
    if (typeof body.bio === 'string') updated.bio = body.bio.trim().slice(0, 220);

    if (user.role !== 'student') {
      if (typeof body.turma === 'string' && body.turma.trim()) {
        updated.turma = body.turma.trim().slice(0, 40);
      }
      if (typeof body.name === 'string' && body.name.trim().length >= 2) {
        updated.name = body.name.trim().slice(0, 80);
      }
    }
    if (user.role === 'teacher') {
      if (typeof body.dtTurma === 'string') {
        updated.dtTurma =
          body.dtTurma.trim() && TURMAS.includes(body.dtTurma.trim())
            ? body.dtTurma.trim()
            : '';
      }
      if (Array.isArray(body.teachingTurmas)) {
        const cleaned = sanitizeTeachingTurmas(body.teachingTurmas, updated.dtTurma);
        if (cleaned.length > 0) updated.teachingTurmas = cleaned;
      } else if (updated.dtTurma) {
        updated.teachingTurmas = sanitizeTeachingTurmas(updated.teachingTurmas || [], updated.dtTurma);
      }
    }
    if (typeof body.subjectSpecialty === 'string') {
      updated.subjectSpecialty = body.subjectSpecialty.trim().slice(0, 60);
    }
    if (typeof body.managementRole === 'string' && user.role === 'management') {
      updated.managementRole = body.managementRole.trim().slice(0, 60);
    }

    await updateDoc(doc(db, 'users', fbUser.uid), {
      name: updated.name,
      bio: updated.bio,
      skills: updated.skills,
      customSkills: updated.customSkills,
      preference: updated.preference,
      turma: updated.turma,
      dtTurma: updated.dtTurma || '',
      teachingTurmas: updated.teachingTurmas ?? [],
      subjectSpecialty: updated.subjectSpecialty ?? '',
      managementRole: updated.managementRole ?? '',
    });

    if (updated.role === 'student') {
      await syncRosterDoc(updated, fbUser.uid);
    }
    return {
      user: formatUserProfile(updated, fbUser.uid, supportConfig.supportEmail),
    };
  }

  // --- STUDENTS & ENROLLMENT ---
  if (pathname === '/api/students' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const requestedTurma = params.get('turma') || '';
    const includeEnrolled = params.get('includeEnrolled') === 'true';

    const registered = await queryRosterForUser(user, requestedTurma || undefined);
    if (includeEnrolled && requestedTurma && isStaff(user.role)) {
      const byNormalizedName = new Set(registered.map((st) => normalizeStudentName(st.name)));
      const merged: StudentRosterItem[] = [...registered];
      for (const e of getEnrolledStudentsByTurma(requestedTurma)) {
        if (!byNormalizedName.has(normalizeStudentName(e.name))) {
          merged.push({
            id: `enrolled_${e.turma}_${e.number}`,
            name: e.name,
            role: 'student',
            isLeader: false,
            turma: e.turma,
            course: e.course,
            skills: [],
            customSkills: [],
            preference: 'equilibrado',
            bio: '',
          });
        }
      }
      return { students: merged.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) };
    }
    return { students: registered };
  }

  if (pathname === '/api/students' && method === 'POST') {
    const { user } = await requireCurrentUser();
    const rawName = typeof body.name === 'string' ? body.name : '';
    const cleanTurma =
      typeof body.turma === 'string' && body.turma.trim() ? body.turma.trim() : '2º A';

    const canAdd =
      user.role === 'management' ||
      user.isSupportCoordinator ||
      (user.role === 'teacher' && user.dtTurma === cleanTurma);
    if (!canAdd) {
      throw new Error('Apenas a Gestão ou o Diretor desta turma pode cadastrar estudantes.');
    }
    if (rawName.trim().length < 2) {
      throw new Error('Informe o nome completo do(a) estudante.');
    }
    if (!TURMAS.includes(cleanTurma)) {
      throw new Error('Selecione uma turma oficial de 1º A a 3º D.');
    }

    const enrolled = findEnrolledStudent(rawName, cleanTurma);
    if (!enrolled) {
      const enrolledAnywhere = findEnrolledStudent(rawName);
      if (enrolledAnywhere) {
        throw new Error(
          `${enrolledAnywhere.name} está matriculado(a) no ${enrolledAnywhere.turma} (${enrolledAnywhere.course}). Selecione a turma correta.`
        );
      }
      throw new Error(
        'Apenas estudantes matriculados em 2026 na EEEP Adriano Nobre podem ser incluídos.'
      );
    }

    const existing = await queryRosterForUser(user, enrolled.turma);
    const normalizedMatch = normalizeStudentName(enrolled.name);
    if (existing.some((st) => normalizeStudentName(st.name) === normalizedMatch)) {
      throw new Error('Este(a) estudante já está cadastrado(a) na turma.');
    }

    const stuId = `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const studentUser: UserProfile = {
      id: stuId,
      name: enrolled.name,
      email: `${normalizedMatch.replace(/[^a-z0-9]+/g, '.')}@aluno.ce.gov.br`,
      role: 'student',
      isLeader: Boolean(body.isLeader) && (user.role === 'management' || Boolean(user.isSupportCoordinator)),
      isSupportCoordinator: false,
      turma: enrolled.turma,
      course: enrolled.course || TURMA_COURSES[enrolled.turma] || '',
      skills: sanitizeSkills(body.skills),
      customSkills: sanitizeCustomSkills(body.customSkills),
      preference: sanitizePreference(body.preference),
      bio: typeof body.bio === 'string' ? body.bio.trim().slice(0, 220) : '',
      createdAt: nowIso,
    };

    await setDoc(doc(db, 'users', stuId), studentUser);
    await syncRosterDoc(studentUser, '');
    return { student: toStudentRosterItem(studentUser) };
  }

  if (pathname === '/api/enrollment/roster' && method === 'GET') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const requestedTurma = params.get('turma') || '';
    const allowed = user.role === 'teacher' ? getTeacherAllowedTurmas(user) : TURMAS;
    if (requestedTurma && user.role === 'teacher' && !allowed.includes(requestedTurma)) {
      throw new Error('Você só tem acesso às turmas em que dá aula.');
    }
    const targetTurmas = requestedTurma ? [requestedTurma] : allowed;
    const registered = await queryRosterForUser(user, requestedTurma || undefined);
    const byTurmaName = new Map<string, StudentRosterItem>();
    for (const r of registered) {
      byTurmaName.set(`${r.turma}__${normalizeStudentName(r.name)}`, r);
    }

    const roster: EnrolledRosterStatusItem[] = [];
    for (const t of targetTurmas) {
      for (const e of getEnrolledStudentsByTurma(t)) {
        const match = byTurmaName.get(`${t}__${normalizeStudentName(e.name)}`);
        roster.push({
          number: e.number,
          name: e.name,
          turma: e.turma,
          course: e.course,
          registered: Boolean(match),
          isLeader: Boolean(match?.isLeader),
        });
      }
    }
    return { roster };
  }

  // --- TURMAS OVERVIEW ---
  if (pathname === '/api/turmas/overview' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const allowedTurmas = isStudentOrLeader(user.role)
      ? [user.turma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;

    const [roster, staffDir, moodStats, calendarSnap] = await Promise.all([
      queryRosterForUser(user),
      readStaffDirectory(),
      isStaff(user.role) ? queryMoodDailyStats(user) : Promise.resolve([]),
      user.isSupportCoordinator
        ? getDocs(collection(db, 'alertCalendar'))
        : user.role === 'teacher' && user.dtTurma
          ? getDocs(query(collection(db, 'alertCalendar'), where('turma', '==', user.dtTurma)))
          : Promise.resolve(null),
    ]);

    const calendarDocs: StoredAlertCalendarDoc[] = calendarSnap
      ? calendarSnap.docs.map((d) => d.data() as StoredAlertCalendarDoc)
      : [];

    const overview: TurmaOverviewItem[] = allowedTurmas.map((turma) => {
      const members = roster.filter((s) => s.turma === turma);
      const leader = members.find((m) => Boolean(m.isLeader));
      const directorName = resolveDirectorForTurmaFromDirectory(turma, staffDir);
      const canSeeAlertCount =
        Boolean(user.isSupportCoordinator) || (user.role === 'teacher' && user.dtTurma === turma);
      const activeAlertsCount = canSeeAlertCount
        ? calendarDocs
            .filter((c) => c.turma === turma)
            .reduce((acc, d) => acc + (d.openCount || 0), 0)
        : 0;

      let rhythmSummary: TurmaRhythmPreview | undefined;
      if (isStaff(user.role)) {
        const turmaStats = moodStats.filter((m) => m.turma === turma);
        const totalEntries = turmaStats.reduce((acc, d) => acc + (d.totalCount || 0), 0);
        if (totalEntries === 0) {
          rhythmSummary = {
            totalEntries: 0,
            dominantMoodId: null,
            dominantMoodLabel: null,
            dominantMoodPercent: 0,
            polarity: null,
            summaryText: 'Sem registros emocionais',
          };
        } else {
          const counts = emptyMoodCounts();
          for (const st of turmaStats) {
            for (const m of MOODS) {
              counts[m.id] += st.byMood?.[m.id] ?? 0;
            }
          }
          let topMood = MOODS[0];
          let topCount = -1;
          for (const m of MOODS) {
            if (counts[m.id] > topCount) {
              topCount = counts[m.id];
              topMood = m;
            }
          }
          const pct = Math.round((topCount / totalEntries) * 100);
          rhythmSummary = {
            totalEntries,
            dominantMoodId: topMood.id,
            dominantMoodLabel: topMood.shortLabel,
            dominantMoodPercent: pct,
            polarity: topMood.polarity,
            summaryText: `${topMood.shortLabel} (${pct}%)`,
          };
        }
      }

      return {
        turma,
        course: TURMA_COURSES[turma] || '',
        enrolledCount: getEnrolledStudentsByTurma(turma).length,
        studentCount: members.length,
        leaderName: leader ? leader.name : null,
        directorName,
        activeAlertsCount,
        rhythmSummary,
      };
    });

    return { overview };
  }

  // --- SUPPORT CONFIG ---
  if (pathname === '/api/support-config' && method === 'GET') {
    const { user, supportConfig } = await requireCurrentUser();
    const isMilca = Boolean(user.isSupportCoordinator);
    return {
      supportConfig: {
        supportName: supportConfig.supportName,
        supportEmail: isMilca ? supportConfig.supportEmail || SUPPORT_DEFAULT_EMAIL : '',
      },
      coordinatorName: isMilca ? SUPPORT_LEAD_NAME : 'Coordenação de Acolhimento',
    };
  }

  if (pathname === '/api/support-config' && method === 'PUT') {
    const { user } = await requireCurrentUser();
    if (!user.isSupportCoordinator) {
      throw new Error(
        'Apenas a Coordenadora da Rede de Apoio (Milca Verônica) pode editar esta configuração.'
      );
    }
    const supportName =
      typeof body.supportName === 'string' && body.supportName.trim()
        ? body.supportName.trim().slice(0, 80)
        : 'Rede de Apoio Escolar · EEEP Adriano Nobre';
    const supportEmail =
      typeof body.supportEmail === 'string' && body.supportEmail.trim()
        ? body.supportEmail.trim().slice(0, 120)
        : SUPPORT_DEFAULT_EMAIL;
    const nowIso = new Date().toISOString();

    await Promise.all([
      setDoc(doc(db, 'config', 'support'), { supportName, supportEmail, updatedAt: nowIso }),
      setDoc(doc(db, 'config', 'publicSupport'), { supportName, updatedAt: nowIso }),
    ]);
    return { supportConfig: { supportName, supportEmail } };
  }

  // --- STAFF DIRECTORY ---
  if (pathname === '/api/staff-directory' && method === 'GET') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const staff = await readStaffDirectory();
    return { staff };
  }

  // --- TEACHER NOTES ---
  if (pathname === '/api/teacher-notes' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const turmaFilter = params.get('turma') || '';
    const mineOnly = params.get('mine') === 'true';

    let notes: TeacherDayNote[] = [];
    if (isStudentOrLeader(user.role)) {
      const snap = await getDocs(
        query(collection(db, 'teacherNotes'), where('turma', '==', user.turma))
      );
      notes = snap.docs.map((d) => ({ ...(d.data() as TeacherDayNote), id: d.id }));
    } else {
      const q = turmaFilter
        ? query(collection(db, 'teacherNotes'), where('turma', '==', turmaFilter))
        : collection(db, 'teacherNotes');
      const snap = await getDocs(q);
      notes = snap.docs.map((d) => ({ ...(d.data() as TeacherDayNote), id: d.id }));
      if (mineOnly) notes = notes.filter((n) => n.teacherId === user.id);
    }
    notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { notes };
  }

  if (pathname === '/api/teacher-notes' && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const targetTurma =
      typeof body.turma === 'string' && TURMAS.includes(body.turma.trim())
        ? body.turma.trim()
        : user.turma;
    const rawMsg = typeof body.message === 'string' ? body.message : typeof body.text === 'string' ? body.text : '';
    const message = rawMsg.trim().slice(0, 1000);
    const date =
      typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
        ? body.date
        : new Date().toISOString().slice(0, 10);
    if (message.length < 4) throw new Error('Escreva uma observação com pelo menos 4 caracteres.');

    const id = `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const note: TeacherDayNote = {
      id,
      turma: targetTurma,
      date,
      teacherId: user.id,
      teacherName: user.name,
      subject:
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim().slice(0, 80)
          : user.subjectSpecialty || 'Docência',
      message,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'teacherNotes', id), note);
    return { note };
  }

  if (pathname.startsWith('/api/teacher-notes/') && method === 'DELETE') {
    await requireCurrentUser();
    const id = decodeURIComponent(pathname.replace('/api/teacher-notes/', ''));
    await deleteDoc(doc(db, 'teacherNotes', id));
    return { ok: true };
  }

  // --- DIRECTOR RECIPIENTS, NOTICES, BELL, SUMMARY ---
  if (pathname === '/api/director/recipients' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const reqTurma = params.get('turma') || user.dtTurma || '';
    const canAccess =
      user.role === 'management' ||
      user.isSupportCoordinator ||
      (user.role === 'teacher' && user.dtTurma === reqTurma);
    if (!canAccess || !reqTurma) {
      throw new Error('Acesso restrito ao Diretor desta turma.');
    }

    const [roster, staffDir, usersSnap] = await Promise.all([
      queryRosterForUser(user, reqTurma),
      readStaffDirectory(),
      getDocs(query(collection(db, 'users'), where('role', '==', 'teacher'))),
    ]);

    const students = roster.map((s) => ({
      id: s.id,
      name: s.name,
      email: '',
      isLeader: Boolean(s.isLeader),
    }));

    const teachersMap = new Map<string, TurmaTeacherItem>();
    usersSnap.forEach((d) => {
      const u = formatUserProfile(d.data(), d.id);
      if (u.id === user.id) return;
      if (getTeacherAllowedTurmas(u).includes(reqTurma)) {
        teachersMap.set(u.id, {
          id: u.id,
          name: u.name,
          email: u.email,
          subject: u.subjectSpecialty || 'Docência',
          dtTurma: u.dtTurma,
        });
      }
    });
    for (const s of staffDir) {
      if (s.role === 'teacher' && (s.teachingTurmas || []).includes(reqTurma)) {
        if (
          !Array.from(teachersMap.values()).some(
            (t) => normalizeStudentName(t.name) === normalizeStudentName(s.name)
          )
        ) {
          teachersMap.set(s.id, {
            id: s.id,
            name: s.name,
            email: s.email || '',
            subject: s.subject,
            dtTurma: s.dtTurma,
          });
        }
      }
    }

    return {
      turma: reqTurma,
      students,
      teachers: Array.from(teachersMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR')
      ),
    };
  }

async function fetchStudentVisibleNotices(user: UserProfile): Promise<DirectorNotice[]> {
  const queries = [
    getDocs(query(collection(db, 'directorNotices'), where('scope', '==', 'geral'))),
    getDocs(query(collection(db, 'directorNotices'), where('publicTurmaKey', '==', user.turma))),
    getDocs(query(collection(db, 'directorNotices'), where('recipientIds', 'array-contains', user.id))),
    getDocs(query(collection(db, 'directorNotices'), where('recipientNames', 'array-contains', user.name))),
  ];
  const results = await Promise.allSettled(queries);
  const merged = new Map<string, DirectorNotice>();
  for (const r of results) {
    if (r.status === 'fulfilled') {
      r.value.forEach((d) =>
        merged.set(d.id, {
          ...(d.data() as DirectorNotice),
          id: d.id,
          scope: d.data().scope || (d.data().turma === 'GERAL' ? 'geral' : 'dt'),
        })
      );
    } else {
      console.warn('Falha parcial ao consultar avisos do estudante:', r.reason);
    }
  }
  return Array.from(merged.values());
}

  if (pathname === '/api/notifications/bell' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const rawNotices: DirectorNotice[] = [];

    if (isStaff(user.role)) {
      const snap = await getDocs(collection(db, 'directorNotices'));
      snap.forEach((d) =>
        rawNotices.push({
          ...(d.data() as DirectorNotice),
          id: d.id,
          scope: d.data().scope || (d.data().turma === 'GERAL' ? 'geral' : 'dt'),
        })
      );
    } else {
      rawNotices.push(...(await fetchStudentVisibleNotices(user)));
    }

    const notices = rawNotices
      .filter((n) => isNoticeVisibleToUser(n, user, true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let redAlerts: RedAlert[] = [];
    if (user.isSupportCoordinator) {
      const alertSnap = await getDocs(collection(db, 'alerts'));
      redAlerts = alertSnap.docs
        .map((d) => ({ ...(d.data() as RedAlert), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20);
    } else if (isStudentOrLeader(user.role)) {
      const alertSnap = await getDocs(
        query(collection(db, 'alerts'), where('reporterId', '==', user.id))
      );
      redAlerts = alertSnap.docs
        .map((d) => sanitizeAlertForStudent({ ...(d.data() as RedAlert), id: d.id }))
        .filter(
          (a) =>
            Boolean(a.managementNote?.trim()) ||
            (Array.isArray(a.messages) && a.messages.some((m) => m.senderRole === 'support')) ||
            a.status !== 'recebido'
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 10);
    }

    return { notices, redAlerts };
  }

  if (pathname === '/api/messages/context' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const staffDir = await readStaffDirectory();
    const allowedTurmas = isStudentOrLeader(user.role)
      ? [user.turma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;
    const directorsByTurma: Record<string, string> = {};
    for (const t of TURMAS) {
      const dir = resolveDirectorForTurmaFromDirectory(t, staffDir);
      if (dir) directorsByTurma[t] = dir;
    }
    return { allowedTurmas, directorsByTurma };
  }

  if (pathname === '/api/director-notices' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const turmaFilter = params.get('turma') || '';
    const scopeParam = params.get('scope') || '';
    const scopeFilter =
      scopeParam === 'geral' || scopeParam === 'dt' || scopeParam === 'teacher' || scopeParam === 'group'
        ? scopeParam
        : '';
    const box = params.get('box') || 'received';
    const authoredOnly = params.get('authored') === 'true';
    const forBell = params.get('forBell') === 'true';

    let notices: DirectorNotice[] = [];
    if (isStaff(user.role)) {
      const q =
        box === 'sent'
          ? query(collection(db, 'directorNotices'), where('teacherId', '==', user.id))
          : collection(db, 'directorNotices');
      const snap = await getDocs(q);
      notices = snap.docs.map((d) => ({
        ...(d.data() as DirectorNotice),
        id: d.id,
        scope: d.data().scope || (d.data().turma === 'GERAL' ? 'geral' : 'dt'),
      }));
    } else {
      notices = await fetchStudentVisibleNotices(user);
    }

    if (box === 'sent') {
      notices = notices.filter((n) => n.teacherId === user.id);
    } else if (authoredOnly && (user.role === 'management' || (user.role === 'teacher' && user.dtTurma))) {
      const targetTurma = turmaFilter || user.dtTurma || '';
      notices = notices.filter(
        (n) => n.scope === 'dt' && (!targetTurma || n.turma === targetTurma)
      );
    } else {
      notices = notices.filter((n) => isNoticeVisibleToUser(n, user, forBell));
      if (turmaFilter && !isStudentOrLeader(user.role)) {
        notices = notices.filter(
          (n) => n.scope === 'geral' || n.turma === 'GERAL' || n.turma === turmaFilter
        );
      }
    }

    if (scopeFilter) notices = notices.filter((n) => n.scope === scopeFilter);
    notices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { notices };
  }

  if (pathname === '/api/director-notices' && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (isStudentOrLeader(user.role)) {
      throw new Error('Estudantes apenas recebem mensagens. Para pedir ajuda, use a Rede de Apoio.');
    }

    const staffDir = await readStaffDirectory();
    const directorsMap = new Map<string, string>();
    for (const t of TURMAS) {
      const dir = resolveDirectorForTurmaFromDirectory(t, staffDir);
      if (dir) directorsMap.set(t, dir);
    }

    const reqTurma =
      typeof body.turma === 'string' && TURMAS.includes(body.turma.trim())
        ? body.turma.trim()
        : user.dtTurma || getTeacherAllowedTurmas(user)[0] || '';
    const hasIds = Array.isArray(body.recipientIds) && body.recipientIds.length > 0;
    const rosterPool = hasIds && reqTurma ? await queryRosterForUser(user, reqTurma) : [];

    const notice = buildNoticeDocument({
      user,
      body,
      rosterPool,
      directorsByTurma: directorsMap,
      idPrefix: 'notice',
    });
    await setDoc(doc(db, 'directorNotices', notice.id), notice);
    return { notice };
  }

  if (pathname.startsWith('/api/director-notices/') && method === 'DELETE') {
    await requireCurrentUser();
    const id = decodeURIComponent(pathname.replace('/api/director-notices/', ''));
    await deleteDoc(doc(db, 'directorNotices', id));
    return { ok: true };
  }

  if (pathname === '/api/director/summary' && method === 'GET') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito a professores e gestão.');

    const allowedTurmas = getTeacherAllowedTurmas(user);
    const reqTurma = params.get('turma')?.trim() || user.dtTurma || allowedTurmas[0] || '2º A';
    if (user.role === 'teacher' && !allowedTurmas.includes(reqTurma)) {
      throw new Error('Você só tem acesso às turmas em que dá aula.');
    }

    const monthParam = params.get('month') || '';
    const monthFilter = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : '';
    const isMilca = Boolean(user.isSupportCoordinator);
    const isDt = user.role === 'teacher' && user.dtTurma === reqTurma;
    const canSeeAlertCount = isMilca || isDt;

    const [roster, stats, alertSnap] = await Promise.all([
      queryRosterForUser(user, reqTurma),
      queryMoodDailyStats(user, reqTurma),
      canSeeAlertCount
        ? getDocs(query(collection(db, 'alertCalendar'), where('turma', '==', reqTurma)))
        : Promise.resolve(null),
    ]);

    const leader = roster.find((s) => Boolean(s.isLeader));
    const overallByMood = emptyMoodCounts();
    let totalEntries = 0;
    const dailySummaries: TurmaDailyMoodSummary[] = [];

    for (const st of stats) {
      if (monthFilter && !st.date.startsWith(monthFilter)) continue;
      totalEntries += st.totalCount || 0;
      for (const m of MOODS) {
        overallByMood[m.id] += st.byMood?.[m.id] ?? 0;
      }
      dailySummaries.push({
        date: st.date,
        totalCount: st.totalCount || 0,
        goodCount: st.goodCount || 0,
        neutralCount: st.neutralCount || 0,
        badCount: st.badCount || 0,
      });
    }
    dailySummaries.sort((a, b) => b.date.localeCompare(a.date));

    const alertDocs = alertSnap ? alertSnap.docs.map((d) => d.data() as StoredAlertCalendarDoc) : [];
    const activeAlertsCount = alertDocs.reduce((acc, d) => acc + (d.openCount || 0), 0);
    const totalAlertsCount = alertDocs.reduce((acc, d) => acc + (d.count || 0), 0);

    return {
      turma: reqTurma,
      course: TURMA_COURSES[reqTurma] || '',
      enrolledCount: getEnrolledStudentsByTurma(reqTurma).length,
      studentCount: roster.length,
      leaderName: leader ? leader.name : null,
      totalEntries,
      overallByMood,
      dailySummaries,
      activeAlertsCount,
      totalAlertsCount,
    };
  }

  // --- STICKERS ---
  if (pathname === '/api/stickers' && method === 'GET') {
    await requireCurrentUser();
    const snap = await getDocs(collection(db, 'stickers'));
    const stickers = snap.docs.map((d) => d.data() as MoodSticker);
    return { stickers };
  }

  if (pathname.startsWith('/api/stickers/') && method === 'PUT') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const moodId = decodeURIComponent(pathname.replace('/api/stickers/', '')) as MoodId;
    if (!VALID_MOODS.has(moodId)) throw new Error('Humor inválido.');
    const imageUrl =
      typeof body.imageUrl === 'string'
        ? body.imageUrl
        : typeof body.imageDataUrl === 'string'
          ? body.imageDataUrl
          : '';
    const sticker: MoodSticker = {
      moodId,
      imageUrl,
      teacherName: typeof body.teacherName === 'string' ? body.teacherName.slice(0, 60) : user.name.slice(0, 60),
      updatedByName: user.name.slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'stickers', moodId), sticker);
    return { sticker };
  }

  if (pathname.startsWith('/api/stickers/') && method === 'DELETE') {
    const { user } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const moodId = decodeURIComponent(pathname.replace('/api/stickers/', ''));
    await deleteDoc(doc(db, 'stickers', moodId));
    return { ok: true };
  }

  // --- MOODS (PRIVATE DIARY + ANONYMOUS DAILY STATS) ---
  if (pathname === '/api/moods' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const mySnap = await getDocs(query(collection(db, 'moods'), where('userId', '==', user.id)));
    const moods = mySnap.docs
      .map((d) => ({ ...(d.data() as MoodEntry), id: d.id }))
      .sort((a, b) => b.date.localeCompare(a.date));

    let aggregate: SchoolMoodAggregate | null = null;
    if (isStaff(user.role)) {
      const turmaFilter = params.get('turma') || '';
      const stats = await queryMoodDailyStats(user, turmaFilter || undefined);

      const byMood = emptyMoodCounts();
      const factorCounts = new Map<string, number>();
      const dayMap = new Map<
        string,
        { date: string; total: number; positiveCount: number; attentionCount: number }
      >();
      let totalEntries = 0;

      for (const st of stats) {
        totalEntries += st.totalCount || 0;
        for (const m of MOODS) {
          byMood[m.id] += st.byMood?.[m.id] ?? 0;
        }
        if (st.factors) {
          for (const [f, cnt] of Object.entries(st.factors)) {
            factorCounts.set(f, (factorCounts.get(f) ?? 0) + cnt);
          }
        }
        const day = dayMap.get(st.date) ?? {
          date: st.date,
          total: 0,
          positiveCount: 0,
          attentionCount: 0,
        };
        day.total += st.totalCount || 0;
        day.positiveCount += st.goodCount || 0;
        day.attentionCount += st.badCount || 0;
        dayMap.set(st.date, day);
      }

      aggregate = {
        totalEntries,
        byMood,
        recentDays: Array.from(dayMap.values())
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 14),
        topFactors: Array.from(factorCounts.entries())
          .map(([factor, count]) => ({ factor, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6),
      };
    }

    return { moods, aggregate };
  }

  if (pathname === '/api/moods' && method === 'POST') {
    const { user } = await requireCurrentUser();
    const date = typeof body.date === 'string' ? body.date : '';
    const mood = typeof body.mood === 'string' ? (body.mood as MoodId) : null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Data inválida. Use o formato AAAA-MM-DD.');
    }
    if (!mood || !VALID_MOODS.has(mood)) {
      throw new Error('Selecione como você se sentiu nesse dia.');
    }
    const cleanFactors = Array.isArray(body.factors)
      ? body.factors.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 8)
      : [];
    const cleanNote = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

    const moodDocId = `${user.id}_${date}`;
    const moodRef = doc(db, 'moods', moodDocId);
    const prevSnap = await getDoc(moodRef);
    const prevData = prevSnap.exists() ? (prevSnap.data() as MoodEntry) : null;

    const entryToSave: Record<string, unknown> = {
      id: moodDocId,
      userId: user.id,
      date,
      mood,
      factors: cleanFactors,
      note: cleanNote,
      updatedAt: new Date().toISOString(),
    };
    if (isStudentOrLeader(user.role) && TURMAS.includes(user.turma)) {
      entryToSave.turma = user.turma;
    }

    await setDoc(moodRef, entryToSave);
    if (isStudentOrLeader(user.role)) {
      await adjustMoodDailyStats({
        turma: user.turma,
        date,
        remove: prevData ? { mood: prevData.mood, factors: prevData.factors || [] } : null,
        add: { mood, factors: cleanFactors },
      });
    }
    return { entry: entryToSave as unknown as MoodEntry };
  }

  if (pathname.startsWith('/api/moods/') && method === 'DELETE') {
    const { user } = await requireCurrentUser();
    const date = decodeURIComponent(pathname.replace('/api/moods/', ''));
    const moodDocId = `${user.id}_${date}`;
    const moodRef = doc(db, 'moods', moodDocId);
    const prevSnap = await getDoc(moodRef);
    if (prevSnap.exists()) {
      const prevData = prevSnap.data() as MoodEntry & { turma?: string };
      await deleteDoc(moodRef);
      if (isStudentOrLeader(user.role)) {
        await adjustMoodDailyStats({
          turma: prevData.turma || user.turma,
          date,
          remove: { mood: prevData.mood, factors: prevData.factors || [] },
          add: null,
        });
      }
    }
    return { ok: true };
  }

  // --- TEAM DRAWS ---
  if (pathname === '/api/draws' && method === 'GET') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'teacher') return { draws: [] };
    const turmaFilter = params.get('turma') || '';
    const snap = await getDocs(query(collection(db, 'draws'), where('createdById', '==', user.id)));
    let draws = snap.docs.map((d) => ({ ...(d.data() as TeamDraw), id: d.id }));
    if (turmaFilter) draws = draws.filter((d) => d.turma === turmaFilter);
    draws.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { draws };
  }

  if (pathname === '/api/draws/generate' && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'teacher') {
      throw new Error('Apenas professores podem gerar sorteios de grupos.');
    }
    const cleanTurma =
      typeof body.turma === 'string' && body.turma.trim()
        ? body.turma.trim()
        : user.dtTurma || '2º A';
    const cleanSubject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 80)
        : 'Projeto Integrador';
    const requestedIds = Array.isArray(body.studentIds)
      ? body.studentIds.filter((x): x is string => typeof x === 'string')
      : [];

    const registered = await queryRosterForUser(user, cleanTurma);
    const byNorm = new Set(registered.map((st) => normalizeStudentName(st.name)));
    const fullPool: StudentRosterItem[] = [...registered];
    for (const e of getEnrolledStudentsByTurma(cleanTurma)) {
      if (!byNorm.has(normalizeStudentName(e.name))) {
        fullPool.push({
          id: `enrolled_${e.turma}_${e.number}`,
          name: e.name,
          role: 'student',
          isLeader: false,
          turma: e.turma,
          course: e.course,
          skills: [],
          customSkills: [],
          preference: 'equilibrado',
          bio: '',
        });
      }
    }
    const pool =
      requestedIds.length > 0 ? fullPool.filter((st) => requestedIds.includes(st.id)) : fullPool;

    if (pool.length < 2) {
      throw new Error('Selecione ao menos 2 estudantes para sortear grupos.');
    }

    const pastSnap = await getDocs(
      query(collection(db, 'draws'), where('createdById', '==', user.id))
    );
    const pastDraws = pastSnap.docs
      .map((d) => d.data() as TeamDraw)
      .filter((d) => d.turma === cleanTurma);

    const safeCount = Math.max(1, Math.min(Math.round(Number(body.teamCount) || 2), pool.length));

    const draw = generateInclusiveTeams({
      students: pool,
      pastDraws,
      teamCount: safeCount,
      subject: cleanSubject,
      turma: cleanTurma,
      createdById: user.id,
      createdByName: user.name,
    });
    return { draw };
  }

  if (pathname === '/api/draws' && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'teacher') {
      throw new Error('Apenas professores podem salvar sorteios.');
    }
    const drawInput = body.draw as TeamDraw | undefined;
    if (!drawInput || !Array.isArray(drawInput.teams) || drawInput.teams.length === 0) {
      throw new Error('Sorteio inválido.');
    }
    const id = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: TeamDraw = {
      ...drawInput,
      id,
      createdById: user.id,
      createdByName: user.name,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'draws', id), record);
    return { draw: record };
  }

  if (pathname.startsWith('/api/draws/') && pathname.endsWith('/share') && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'teacher') {
      throw new Error('Apenas professores podem compartilhar grupos.');
    }
    const parts = pathname.split('/');
    const drawId = decodeURIComponent(parts[3] || '');
    const teamNumber = typeof body.teamNumber === 'number' ? body.teamNumber : undefined;

    let draw: TeamDraw | null = null;
    if (drawId && drawId !== 'unsaved') {
      const snap = await getDoc(doc(db, 'draws', drawId));
      if (snap.exists()) {
        draw = { ...(snap.data() as TeamDraw), id: snap.id };
      }
    }

    if (!draw && body.draw) {
      const drawInput = body.draw as TeamDraw;
      const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      draw = {
        ...drawInput,
        id: newId,
        createdById: user.id,
        createdByName: user.name,
        createdAt: new Date().toISOString(),
      };
    }

    if (!draw) throw new Error('Sorteio não encontrado.');
    if (draw.createdById !== user.id) {
      throw new Error('Você só pode compartilhar os seus próprios sorteios.');
    }

    const nowIso = new Date().toISOString();
    const { updatedDraw, groupNotices } = buildGroupShareResult(
      draw,
      user,
      nowIso,
      teamNumber,
      'notice_grp'
    );

    await setDoc(doc(db, 'draws', updatedDraw.id), updatedDraw);
    await Promise.all(
      groupNotices.map((notice) => setDoc(doc(db, 'directorNotices', notice.id), notice))
    );
    return { draw: updatedDraw, sentCount: groupNotices.length };
  }

  if (pathname.startsWith('/api/draws/') && pathname.endsWith('/feedback') && method === 'PATCH') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'teacher') throw new Error('Apenas professores podem avaliar grupos.');
    const parts = pathname.split('/');
    const drawId = decodeURIComponent(parts[3] || '');
    const teamNumber = Number(parts[5]);
    const ref = doc(db, 'draws', drawId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Sorteio não encontrado.');
    const draw = { ...(snap.data() as TeamDraw), id: snap.id };
    if (draw.createdById !== user.id) {
      throw new Error('Você só pode avaliar os grupos dos seus próprios sorteios.');
    }
    const teamIdx = draw.teams.findIndex((t) => t.teamNumber === teamNumber);
    if (teamIdx < 0) throw new Error('Grupo não encontrado neste sorteio.');

    const rating = body.rating;
    const teamsCopy = draw.teams.map((t, i) => {
      if (i !== teamIdx) return t;
      if (rating === null) {
        const clone = { ...t };
        delete clone.feedback;
        return clone;
      }
      if (typeof rating === 'string' && VALID_TEAM_FEEDBACK.has(rating as TeamFeedbackRating)) {
        return {
          ...t,
          feedback: {
            rating: rating as TeamFeedbackRating,
            note:
              typeof body.note === 'string' && body.note.trim()
                ? body.note.trim().slice(0, 200)
                : undefined,
            updatedAt: new Date().toISOString(),
          },
        };
      }
      throw new Error('Avaliação de grupo inválida.');
    });

    const updatedDraw: TeamDraw = { ...draw, teams: teamsCopy };
    await updateDoc(ref, { teams: teamsCopy });
    return { draw: updatedDraw };
  }

  // --- RED ALERTS & HELP CHANNEL ---
  if (pathname === '/api/alerts/summary' && method === 'GET') {
    const { user, supportConfig } = await requireCurrentUser();
    if (!isStaff(user.role)) throw new Error('Acesso restrito.');
    const isMilca = Boolean(user.isSupportCoordinator);
    const myDtTurma = user.role === 'teacher' && user.dtTurma ? user.dtTurma : null;
    const staffDir = await readStaffDirectory();

    let calDocs: StoredAlertCalendarDoc[] = [];
    if (isMilca) {
      const snap = await getDocs(collection(db, 'alertCalendar'));
      calDocs = snap.docs.map((d) => d.data() as StoredAlertCalendarDoc);
    } else if (myDtTurma) {
      const snap = await getDocs(
        query(collection(db, 'alertCalendar'), where('turma', '==', myDtTurma))
      );
      calDocs = snap.docs.map((d) => d.data() as StoredAlertCalendarDoc);
    }

    const turmaSummaries = buildTurmaAlertSummaries(
      isMilca ? TURMAS : myDtTurma ? [myDtTurma] : [],
      calDocs,
      staffDir
    );
    const totalActive = isMilca ? calDocs.reduce((acc, d) => acc + (d.openCount || 0), 0) : 0;
    const myDtSummary = myDtTurma
      ? turmaSummaries.find((t) => t.turma === myDtTurma) || null
      : null;

    return {
      totalActive,
      turmaSummaries,
      myDtTurma,
      myDtActiveCount: myDtSummary?.activeCount ?? 0,
      myDtTotalCount: myDtSummary?.totalCount ?? 0,
      supportName: supportConfig.supportName,
      isSupportCoordinator: isMilca,
    };
  }

  if (pathname === '/api/alerts/calendar' && method === 'GET') {
    const { user } = await requireCurrentUser();
    const isMilca = Boolean(user.isSupportCoordinator);
    const isDt = user.role === 'teacher' && Boolean(user.dtTurma);
    if (!isMilca && !isDt) {
      throw new Error('Acesso restrito ao Diretor de Turma e à Rede de Apoio Escolar.');
    }

    const requestedTurma = params.get('turma')?.trim() || '';
    if (!isMilca && requestedTurma && requestedTurma !== user.dtTurma) {
      throw new Error('Você só pode consultar o calendário da sua própria turma de Diretoria.');
    }
    const effectiveTurma = isMilca ? requestedTurma : user.dtTurma || '';

    const calQuery = effectiveTurma
      ? query(collection(db, 'alertCalendar'), where('turma', '==', effectiveTurma))
      : collection(db, 'alertCalendar');
    const calSnap = await getDocs(calQuery);

    const dayMap = new Map<string, AlertCalendarDay>();
    calSnap.docs.forEach((docSnap) => {
      const d = docSnap.data() as StoredAlertCalendarDoc;
      if ((d.count || 0) <= 0) return;
      const prev = dayMap.get(d.date);
      if (!prev) {
        dayMap.set(d.date, {
          date: d.date,
          count: d.count || 0,
          openCount: d.openCount || 0,
          resolvedCount: d.resolvedCount || 0,
          ...(isMilca ? { byTurma: { [d.turma]: d.count || 0 } } : {}),
        });
      } else {
        prev.count += d.count || 0;
        prev.openCount += d.openCount || 0;
        prev.resolvedCount += d.resolvedCount || 0;
        if (isMilca && prev.byTurma) {
          prev.byTurma[d.turma] = (prev.byTurma[d.turma] ?? 0) + (d.count || 0);
        }
      }
    });

    let coordinatorAlerts: RedAlert[] = [];
    if (isMilca) {
      const alertsSnap = await getDocs(collection(db, 'alerts'));
      coordinatorAlerts = alertsSnap.docs
        .map((d) => ({ ...(d.data() as RedAlert), id: d.id }))
        .filter((a) => !effectiveTurma || a.reporterTurma === effectiveTurma)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return {
      isCoordinator: isMilca,
      turma: effectiveTurma,
      days: Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
      alerts: coordinatorAlerts,
    };
  }

  if (pathname === '/api/alerts' && method === 'GET') {
    const { user, supportConfig } = await requireCurrentUser();
    if (isStudentOrLeader(user.role)) {
      const snap = await getDocs(
        query(collection(db, 'alerts'), where('reporterId', '==', user.id))
      );
      const mine = snap.docs
        .map((d) => sanitizeAlertForStudent({ ...(d.data() as RedAlert), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { alerts: mine };
    }

    if (user.isSupportCoordinator) {
      const [alertSnap, calSnap, staffDir] = await Promise.all([
        getDocs(collection(db, 'alerts')),
        getDocs(collection(db, 'alertCalendar')),
        readStaffDirectory(),
      ]);
      const all = alertSnap.docs
        .map((d) => ({ ...(d.data() as RedAlert), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const calDocs = calSnap.docs.map((d) => d.data() as StoredAlertCalendarDoc);
      return {
        alerts: all,
        supportConfig,
        turmaSummaries: buildTurmaAlertSummaries(TURMAS, calDocs, staffDir),
        isSupportCoordinator: true,
      };
    }

    throw new Error('Acesso exclusivo da Coordenadora Milca Verônica (Rede de Apoio).');
  }

  if (pathname === '/api/alerts' && method === 'POST') {
    const { user } = await requireCurrentUser();
    if (user.role !== 'student') {
      throw new Error('Apenas estudantes podem enviar Alerta Vermelho.');
    }
    const category = body.category as AlertCategory;
    const location = typeof body.location === 'string' ? body.location.trim().slice(0, 80) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : '';
    const incidentDate =
      typeof body.incidentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.incidentDate)
        ? body.incidentDate
        : new Date().toISOString().slice(0, 10);

    if (!VALID_ALERT_CATEGORIES.has(category)) {
      throw new Error('Selecione o tipo de situação ocorrida.');
    }
    if (location.length < 2) throw new Error('Informe o local onde aconteceu.');
    if (description.length < 10) {
      throw new Error('Descreva a situação com pelo menos 10 caracteres.');
    }

    const staffDir = await readStaffDirectory();
    const directorName =
      resolveDirectorForTurmaFromDirectory(user.turma, staffDir) || 'Não definido na plataforma';
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const randomCode = String(Math.floor(100 + Math.random() * 900));
    const id = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const formattedSupportMessage = buildMilkaAlertMessage({
      studentName: user.name,
      studentEmail: user.email,
      turma: user.turma,
      course: user.course || TURMA_COURSES[user.turma] || '',
      directorName,
      category,
      location,
      incidentDate,
      description,
    });

    const alert: RedAlert = {
      id,
      protocol: `AV-${year}-${randomCode}`,
      reporterId: user.id,
      reporterName: user.name,
      reporterEmail: user.email,
      reporterTurma: user.turma,
      directorName,
      category,
      location,
      incidentDate,
      description,
      formattedSupportMessage,
      supportTargetEmail: '',
      emailDeliveryStatus: 'queued_no_smtp',
      emailDeliveryNote:
        'Protocolo registrado com sigilo para atendimento da Rede de Apoio Escolar.',
      status: 'recebido',
      managementNote: '',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'alerts', id), alert);
    await adjustAlertCalendarDay({
      turma: user.turma,
      date: incidentDate,
      deltaCount: 1,
      deltaOpen: 1,
      deltaResolved: 0,
    });
    return { alert: sanitizeAlertForStudent(alert) };
  }

  if (pathname.startsWith('/api/alerts/') && pathname.endsWith('/messages') && method === 'POST') {
    const { user } = await requireCurrentUser();
    const alertId = decodeURIComponent(
      pathname.replace('/api/alerts/', '').replace('/messages', '')
    );
    const bodyText = typeof body.body === 'string' ? body.body.trim().slice(0, 1000) : '';
    if (bodyText.length < 2) {
      throw new Error('Escreva pelo menos 2 caracteres para enviar.');
    }

    const ref = doc(db, 'alerts', alertId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Protocolo não encontrado.');
    const existing = { ...(snap.data() as RedAlert), id: snap.id };
    const isMilca = Boolean(user.isSupportCoordinator);
    const isReporter = existing.reporterId === user.id;
    if (!isMilca && !isReporter) {
      throw new Error('Sem permissão para responder a este protocolo.');
    }

    const msg: AlertMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderRole: isMilca ? 'support' : 'student',
      senderName: isMilca ? `${user.name} (Rede de Apoio)` : user.name,
      body: bodyText,
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...(existing.messages || []), msg];
    const nowIso = new Date().toISOString();

    await updateDoc(ref, {
      messages: nextMessages,
      updatedAt: nowIso,
    });

    const updated: RedAlert = { ...existing, messages: nextMessages, updatedAt: nowIso };
    return { alert: isMilca ? updated : sanitizeAlertForStudent(updated) };
  }

  if (pathname.startsWith('/api/alerts/') && method === 'PATCH') {
    const { user } = await requireCurrentUser();
    if (!user.isSupportCoordinator) {
      throw new Error(
        'Apenas a Coordenadora Milca Verônica (Rede de Apoio) pode responder aos alertas.'
      );
    }
    const alertId = decodeURIComponent(pathname.replace('/api/alerts/', ''));
    const ref = doc(db, 'alerts', alertId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Protocolo não encontrado.');
    const existing = { ...(snap.data() as RedAlert), id: snap.id };

    const nextStatus: AlertStatus =
      typeof body.status === 'string' && VALID_ALERT_STATUS.has(body.status as AlertStatus)
        ? (body.status as AlertStatus)
        : existing.status;
    const nextNote =
      typeof body.managementNote === 'string'
        ? body.managementNote.trim().slice(0, 1000)
        : existing.managementNote;
    const nowIso = new Date().toISOString();

    await updateDoc(ref, {
      status: nextStatus,
      managementNote: nextNote,
      updatedByName: user.name,
      updatedAt: nowIso,
    });

    if (existing.status !== nextStatus) {
      const wasResolved = existing.status === 'resolvido';
      const nowResolved = nextStatus === 'resolvido';
      if (wasResolved !== nowResolved) {
        const calDate = /^\d{4}-\d{2}-\d{2}$/.test(existing.incidentDate)
          ? existing.incidentDate
          : existing.createdAt.slice(0, 10);
        await adjustAlertCalendarDay({
          turma: existing.reporterTurma,
          date: calDate,
          deltaCount: 0,
          deltaOpen: nowResolved ? -1 : 1,
          deltaResolved: nowResolved ? 1 : -1,
        });
      }
    }

    return {
      alert: {
        ...existing,
        status: nextStatus,
        managementNote: nextNote,
        updatedByName: user.name,
        updatedAt: nowIso,
      },
    };
  }

  throw new Error(`Rota não suportada: ${method} ${pathname}`);
}
