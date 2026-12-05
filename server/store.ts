import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { TURMA_COURSES } from '../src/constants/enrolledStudents2026.ts';
import { ALERT_CATEGORIES, TURMAS } from '../src/constants/schoolData.ts';
import {
  OFFICIAL_STAFF_2026,
  SUPPORT_DEFAULT_EMAIL,
  SUPPORT_INSTITUTIONAL_NAME,
} from '../src/constants/staff2026.ts';
import type {
  AlertCategory,
  DirectorNotice,
  MoodEntry,
  MoodSticker,
  RedAlert,
  SkillId,
  StaffDirectoryEntry,
  StudentRosterItem,
  SupportConfig,
  TeacherDayNote,
  TeamDraw,
  UserProfile,
} from '../src/types.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface DatabaseState {
  users: StoredUser[];
  moods: MoodEntry[];
  draws: TeamDraw[];
  alerts: RedAlert[];
  teacherNotes: TeacherDayNote[];
  directorNotices: DirectorNotice[];
  stickers: MoodSticker[];
  staffDirectory: StaffDirectoryEntry[];
  supportConfig: SupportConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'nossos-ritmos-db.json');
const SECRET_PATH = path.join(DATA_DIR, 'session.secret');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSigningSecret(): string {
  ensureDataDir();
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (fs.existsSync(SECRET_PATH)) {
    return fs.readFileSync(SECRET_PATH, 'utf-8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf-8');
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createAuthToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, iat: Date.now() }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAuthToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return typeof parsed.sub === 'string' ? parsed.sub : null;
  } catch {
    return null;
  }
}

export function isSupportCoordinatorUser(
  u: Pick<StoredUser, 'id' | 'email' | 'role'>,
  supportEmail?: string
): boolean {
  if (u.role !== 'management') return false;
  const email = (u.email || '').trim().toLowerCase();
  const configured = (supportEmail || SUPPORT_DEFAULT_EMAIL).trim().toLowerCase();
  return (
    u.id === 'gestao_milka' ||
    email === SUPPORT_DEFAULT_EMAIL.toLowerCase() ||
    (Boolean(configured) && email === configured)
  );
}

export function toPublicUser(u: StoredUser, supportEmail?: string): UserProfile {
  const resolvedCourse =
    u.course || (u.role === 'student' ? TURMA_COURSES[u.turma] || '' : undefined);
  const resolvedTeaching =
    u.role === 'teacher'
      ? Array.isArray(u.teachingTurmas) && u.teachingTurmas.length > 0
        ? u.teachingTurmas
        : u.dtTurma
          ? [u.dtTurma]
          : TURMAS.includes(u.turma)
            ? [u.turma]
            : []
      : undefined;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    isLeader: Boolean(u.isLeader),
    isSupportCoordinator: isSupportCoordinatorUser(u, supportEmail),
    managementRole: u.managementRole,
    lgpdAcceptedAt: u.lgpdAcceptedAt,
    turma: u.turma,
    course: resolvedCourse,
    dtTurma: u.dtTurma,
    teachingTurmas: resolvedTeaching,
    subjectSpecialty: u.subjectSpecialty,
    skills: u.skills,
    customSkills: Array.isArray(u.customSkills) ? u.customSkills : [],
    preference: u.preference,
    bio: u.bio,
    photoUrl: u.photoUrl,
    createdAt: u.createdAt,
  };
}

export function toStudentRosterItem(u: StoredUser): StudentRosterItem {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    isLeader: Boolean(u.isLeader),
    turma: u.turma,
    course: u.course || TURMA_COURSES[u.turma] || '',
    skills: u.skills,
    customSkills: Array.isArray(u.customSkills) ? u.customSkills : [],
    preference: u.preference,
    bio: u.bio,
    photoUrl: u.photoUrl,
  };
}

export function buildMilkaAlertMessage(params: {
  studentName: string;
  studentEmail: string;
  turma: string;
  course?: string;
  directorName: string;
  category: AlertCategory;
  location: string;
  incidentDate: string;
  description: string;
}): string {
  const categoryLabel =
    ALERT_CATEGORIES.find((c) => c.id === params.category)?.label || params.category;
  const formattedDate = /^\d{4}-\d{2}-\d{2}$/.test(params.incidentDate)
    ? new Date(params.incidentDate + 'T12:00:00').toLocaleDateString('pt-BR')
    : params.incidentDate;

  return [
    `O aluno ${params.studentName}, e-mail ${params.studentEmail}, da turma ${params.turma}${params.course ? ` (${params.course})` : ''}, cujo Diretor de Turma é ${params.directorName}, enviou um Alerta Vermelho:`,
    '',
    `• Nome do aluno: ${params.studentName}`,
    `• E-mail do aluno: ${params.studentEmail}`,
    `• Turma do aluno: ${params.turma}${params.course ? ` — ${params.course}` : ''}`,
    `• Diretor de turma: ${params.directorName}`,
    `• Situação registrada: ${categoryLabel} (${params.location} · ${formattedDate})`,
    `• Alerta (mensagem enviada): ${params.description}`,
  ].join('\n');
}

function buildDefaultStaffDirectory(): StaffDirectoryEntry[] {
  return OFFICIAL_STAFF_2026.map((s) => ({
    id: `staff_${s.number}`,
    number: s.number,
    name: s.name,
    email: s.defaultRole === 'support' ? SUPPORT_DEFAULT_EMAIL : '',
    role: s.defaultRole,
    subject: s.defaultSubject,
    dtTurma: s.defaultDtTurma || '',
    teachingTurmas: s.defaultDtTurma ? [s.defaultDtTurma] : [],
    isSupportLead: s.defaultRole === 'support',
  }));
}

function formatYearMonthDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeTurmaName(t: string): string {
  return t
    .replace('1º Ano ', '1º ')
    .replace('2º Ano ', '2º ')
    .replace('3º Ano ', '3º ');
}

function buildSeedState(): DatabaseState {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const defaultPass = hashPassword('ceara2026');
  const configuredMilkaEmail = (
    process.env.MILKA_EMAIL || SUPPORT_DEFAULT_EMAIL
  ).trim();

  // Estudantes reais da relação oficial de matriculados 2026 (2º A — Técnico em Administração)
  const students2A: StoredUser[] = [
    {
      id: 'stu_anaclara',
      name: 'Ana Kiara Silva Ferreira',
      email: 'ana.kiara@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['roteiro', 'pesquisa', 'organizacao'],
      customSkills: ['Redação', 'Libras básico'],
      preference: 'bastidores',
      bio: 'Gosto de escrever roteiros e organizar ideias para o grupo.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 25 * 86400000).toISOString(),
    },
    {
      id: 'stu_lucas',
      name: 'Carlos Keirrison Brandao Vasconcelos',
      email: 'carlos.keirrison@aluno.ce.gov.br',
      role: 'student',
      isLeader: true,
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['oratoria', 'mediacao', 'organizacao', 'lideranca'],
      preference: 'apresentacao',
      bio: 'Líder do 2º A. Facilidade com apresentação e diálogo com a turma.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 24 * 86400000).toISOString(),
    },
    {
      id: 'stu_mariana',
      name: 'Amanda Rocha Gomes',
      email: 'amanda.rocha@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['design', 'tecnologia', 'edicao_video', 'fotografia'],
      customSkills: ['Canva', 'CapCut'],
      preference: 'bastidores',
      bio: 'Cuido dos slides, cartazes e edição dos vídeos.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 24 * 86400000).toISOString(),
    },
    {
      id: 'stu_pedro',
      name: 'Davi Amarante Cruz',
      email: 'davi.amarante@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['logica', 'pesquisa'],
      preference: 'equilibrado',
      bio: 'Gosto de matemática, gráficos e análise de dados.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 23 * 86400000).toISOString(),
    },
    {
      id: 'stu_bia',
      name: 'Anna Beatriz Mendes Ferreira',
      email: 'anna.beatriz@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['oratoria', 'roteiro', 'mediacao'],
      preference: 'apresentacao',
      bio: 'Gosto de debates, literatura e incluir todo mundo na equipe.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 23 * 86400000).toISOString(),
    },
    {
      id: 'stu_caua',
      name: 'Caue Marinho Matos',
      email: 'caue.marinho@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['tecnologia', 'logica'],
      preference: 'bastidores',
      bio: 'Ajudo com planilhas e parte técnica dos trabalhos.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 22 * 86400000).toISOString(),
    },
    {
      id: 'stu_leticia',
      name: 'Fernanda Ingrid Pereira Matos',
      email: 'fernanda.ingrid@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['design', 'roteiro'],
      preference: 'bastidores',
      bio: 'Desenho e escrevo bem, prefiro contribuir na criação.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 22 * 86400000).toISOString(),
    },
    {
      id: 'stu_thiago',
      name: 'Antonio Alhan Ferreira Vieira',
      email: 'antonio.alhan@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['oratoria', 'organizacao'],
      preference: 'apresentacao',
      bio: 'Organizo o cronograma e apresento a introdução.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 21 * 86400000).toISOString(),
    },
    {
      id: 'stu_yasmim',
      name: 'Geovana Mota Oliveira',
      email: 'geovana.mota@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['pesquisa', 'mediacao', 'organizacao'],
      preference: 'equilibrado',
      bio: 'Pesquiso referências e ajudo na divisão das tarefas.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 20 * 86400000).toISOString(),
    },
    {
      id: 'stu_rafael',
      name: 'Joao Pedro Ferreira Lima',
      email: 'joao.pedro.lima@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['logica', 'tecnologia', 'oratoria'],
      preference: 'equilibrado',
      bio: 'Explico cálculos e ajudo na parte técnica.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 20 * 86400000).toISOString(),
    },
    {
      id: 'stu_sofia',
      name: 'Lais Brandao da Silva',
      email: 'lais.brandao@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['roteiro', 'design', 'pesquisa'],
      preference: 'bastidores',
      bio: 'Prefiro pesquisar e montar o material escrito.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 19 * 86400000).toISOString(),
    },
    {
      id: 'stu_matheus',
      name: 'Paulo Henrique Duarte Bastos',
      email: 'paulo.henrique.bastos@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['oratoria', 'design'],
      preference: 'apresentacao',
      bio: 'Gosto de artes e de apresentar trabalhos em equipe.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 19 * 86400000).toISOString(),
    },
    {
      id: 'stu_teste_local',
      name: 'Aluno Teste',
      email: 'aluno.teste@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['roteiro', 'design', 'pesquisa'],
      preference: 'equilibrado',
      bio: 'Conta local de estudante para testes.',
      passwordHash: hashPassword('123456'),
      createdAt: now.toISOString(),
    },
  ];

  // Estudantes reais da relação oficial de matriculados 2026 (1º A — Técnico em Administração)
  const students1A: StoredUser[] = [
    {
      id: 'stu_1a_joao',
      name: 'Carlos Juan Mesquita Borges',
      email: 'carlos.juan@aluno.ce.gov.br',
      role: 'student',
      isLeader: true,
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['oratoria', 'organizacao'],
      preference: 'apresentacao',
      bio: 'Líder do 1º A. Gosto de organizar projetos e apresentar.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
    {
      id: 'stu_1a_camila',
      name: 'Ana Beatriz Costa Rodrigues',
      email: 'ana.beatriz.rodrigues@aluno.ce.gov.br',
      role: 'student',
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['roteiro', 'pesquisa'],
      preference: 'bastidores',
      bio: 'Boa em redação e síntese de textos.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
    {
      id: 'stu_1a_enzo',
      name: 'Diogo Matos Cruz',
      email: 'diogo.matos@aluno.ce.gov.br',
      role: 'student',
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['logica', 'tecnologia'],
      preference: 'bastidores',
      bio: 'Curto lógica e matemática.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
    {
      id: 'stu_1a_lara',
      name: 'Fernanda Chaves Bastos',
      email: 'fernanda.chaves@aluno.ce.gov.br',
      role: 'student',
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['design', 'mediacao'],
      preference: 'equilibrado',
      bio: 'Artes visuais e mediação de grupo.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
    {
      id: 'stu_1a_vitoria',
      name: 'Vitoria Oliveira Gomes',
      email: 'vitoria.oliveira@aluno.ce.gov.br',
      role: 'student',
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['oratoria', 'pesquisa'],
      preference: 'apresentacao',
      bio: 'Seminários e debates.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
    {
      id: 'stu_1a_igor',
      name: 'Italo Silva Borges',
      email: 'italo.borges@aluno.ce.gov.br',
      role: 'student',
      turma: '1º A',
      course: TURMA_COURSES['1º A'],
      skills: ['roteiro', 'design', 'organizacao'],
      preference: 'bastidores',
      bio: 'Cartazes e organização das entregas.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
    },
  ];

  // Estudantes reais da relação oficial de matriculados 2026 (2º B — Técnico em Contabilidade)
  const students2B: StoredUser[] = [
    {
      id: 'stu_2b_anajulia',
      name: 'Ana Julia de Oliveira Santos',
      email: 'ana.julia.santos@aluno.ce.gov.br',
      role: 'student',
      isLeader: true,
      turma: '2º B',
      course: TURMA_COURSES['2º B'],
      skills: ['oratoria', 'roteiro', 'lideranca', 'mediacao'],
      preference: 'apresentacao',
      bio: 'Integrante do projeto Ceará Científico — Nossos Ritmos.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 18 * 86400000).toISOString(),
    },
    {
      id: 'stu_2b_mariarosa',
      name: 'Maria Rosa Sousa Vasconcelos',
      email: 'maria.rosa.vasconcelos@aluno.ce.gov.br',
      role: 'student',
      turma: '2º B',
      course: TURMA_COURSES['2º B'],
      skills: ['pesquisa', 'design', 'organizacao'],
      preference: 'equilibrado',
      bio: 'Integrante do projeto Ceará Científico — Nossos Ritmos.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 18 * 86400000).toISOString(),
    },
  ];

  const staff: StoredUser[] = [
    {
      id: 'prof_horacio',
      name: 'Prof. Horácio Moura',
      email: 'horacio.moura@prof.ce.gov.br',
      role: 'teacher',
      turma: '2º D',
      dtTurma: '2º D',
      teachingTurmas: ['2º A', '2º B', '2º C', '2º D'],
      subjectSpecialty: 'Educação Digital / Projetos',
      skills: ['mediacao', 'organizacao', 'pesquisa'],
      preference: 'equilibrado',
      bio: 'Professor e Diretor de Turma do 2º D.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 30 * 86400000).toISOString(),
    },
    {
      id: 'prof_alberto',
      name: 'Alberto Neto Mota Silva',
      email: 'alberto.mota@prof.ce.gov.br',
      role: 'teacher',
      turma: '1º A',
      teachingTurmas: ['1º A', '2º A'],
      subjectSpecialty: 'Administração / TGA / Custos',
      skills: ['organizacao'],
      preference: 'equilibrado',
      bio: 'Professor de Administração do 1º A e 2º A.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 29 * 86400000).toISOString(),
    },
    {
      id: 'prof_teste_local',
      name: 'Professor Teste',
      email: 'professor.teste@prof.ce.gov.br',
      role: 'teacher',
      turma: '2º A',
      teachingTurmas: ['1º A', '2º A'],
      subjectSpecialty: 'Português',
      skills: ['organizacao'],
      preference: 'equilibrado',
      bio: 'Conta local de professor para testes.',
      passwordHash: hashPassword('123456'),
      createdAt: now.toISOString(),
    },
    {
      id: 'gestao_milka',
      name: 'Milca Verônica Gonçalves Ferreira',
      email: SUPPORT_DEFAULT_EMAIL,
      role: 'management',
      managementRole: 'Rede de Apoio',
      turma: 'Rede de Apoio',
      subjectSpecialty: 'Acolhimento Escolar',
      skills: ['mediacao', 'organizacao'],
      preference: 'equilibrado',
      bio: 'Coordenadora · Rede de Apoio da EEEP Adriano Nobre.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 30 * 86400000).toISOString(),
    },
    {
      id: 'gestao_beatriz',
      name: 'Coordenação Escolar',
      email: 'gestao@escola.ce.gov.br',
      role: 'management',
      managementRole: 'Coordenação Escolar',
      turma: 'Gestão Escolar',
      subjectSpecialty: 'Gestão Pedagógica',
      skills: ['mediacao', 'organizacao'],
      preference: 'equilibrado',
      bio: 'Núcleo Gestor da EEEP Adriano Nobre.',
      passwordHash: defaultPass,
      createdAt: new Date(now.getTime() - 30 * 86400000).toISOString(),
    },
  ];

  const users = [...students2A, ...students1A, ...students2B, ...staff];

  const sampleMoods: MoodEntry[] = [
    {
      id: 'mood_d2_1',
      userId: 'stu_anaclara',
      date: `${year}-${month}-02`,
      mood: 'excluido',
      factors: ['Trabalho em grupo', 'Conflito ou isolamento'],
      note: 'Fiquei sem grupo no início da aula até o professor reorganizar.',
      updatedAt: new Date(now.getTime() - 16 * 86400000).toISOString(),
    },
    {
      id: 'mood_d2_2',
      userId: 'stu_caua',
      date: `${year}-${month}-02`,
      mood: 'sobrecarregado',
      factors: ['Pressão com provas'],
      note: '',
      updatedAt: new Date(now.getTime() - 16 * 86400000).toISOString(),
    },
    {
      id: 'mood_d2_3',
      userId: 'stu_leticia',
      date: `${year}-${month}-02`,
      mood: 'excluido',
      factors: ['Recreio e convivência'],
      note: '',
      updatedAt: new Date(now.getTime() - 16 * 86400000).toISOString(),
    },
    {
      id: 'mood_d2_4',
      userId: 'stu_lucas',
      date: `${year}-${month}-02`,
      mood: 'tranquilo',
      factors: ['Apoio de colegas'],
      note: '',
      updatedAt: new Date(now.getTime() - 16 * 86400000).toISOString(),
    },
    {
      id: 'mood_2',
      userId: 'stu_anaclara',
      date: `${year}-${month}-06`,
      mood: 'neutro',
      factors: ['Pressão com provas'],
      note: 'Dia corrido com revisão de matemática.',
      updatedAt: new Date(now.getTime() - 11 * 86400000).toISOString(),
    },
    {
      id: 'mood_3',
      userId: 'stu_anaclara',
      date: `${year}-${month}-11`,
      mood: 'tranquilo',
      factors: ['Apoio de colegas', 'Me senti ouvido(a)'],
      note: 'Consegui contribuir escrevendo o roteiro do seminário.',
      updatedAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
    },
    {
      id: 'mood_4',
      userId: 'stu_anaclara',
      date: `${year}-${month}-17`,
      mood: 'acolhido',
      factors: ['Trabalho em grupo', 'Incentivo docente', 'Me senti ouvido(a)'],
      note: 'O sorteio me colocou com colegas que valorizaram minha escrita.',
      updatedAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
    },
    {
      id: 'mood_5',
      userId: 'stu_anaclara',
      date: `${year}-${month}-23`,
      mood: 'acolhido',
      factors: ['Recreio e convivência', 'Apoio de colegas'],
      note: 'Dia bom conversando sobre o projeto do Ceará Científico.',
      updatedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
    {
      id: 'mood_6',
      userId: 'stu_lucas',
      date: formatYearMonthDay(now),
      mood: 'animado',
      factors: ['Apresentação oral', 'Trabalho em grupo'],
      note: '',
      updatedAt: now.toISOString(),
    },
    {
      id: 'mood_7',
      userId: 'stu_mariana',
      date: formatYearMonthDay(now),
      mood: 'focado',
      factors: ['Apoio de colegas'],
      note: '',
      updatedAt: now.toISOString(),
    },
    {
      id: 'mood_8',
      userId: 'stu_pedro',
      date: formatYearMonthDay(now),
      mood: 'cansado',
      factors: ['Pressão com provas'],
      note: '',
      updatedAt: now.toISOString(),
    },
    {
      id: 'mood_9',
      userId: 'stu_bia',
      date: formatYearMonthDay(now),
      mood: 'acolhido',
      factors: ['Me senti ouvido(a)', 'Trabalho em grupo'],
      note: '',
      updatedAt: now.toISOString(),
    },
  ];

  const sampleDraw: TeamDraw = {
    id: 'draw_seed_1',
    turma: '2º A',
    subject: 'Biologia',
    createdById: 'prof_horacio',
    createdByName: 'Prof. Horácio Moura',
    createdAt: new Date(now.getTime() - 10 * 86400000).toISOString(),
    teams: [
      {
        teamNumber: 1,
        teamName: 'Equipe 1',
        members: [
          toStudentRosterItem(students2A[0]),
          toStudentRosterItem(students2A[1]),
          toStudentRosterItem(students2A[2]),
          toStudentRosterItem(students2A[3]),
        ],
        coveredSkills: [
          'roteiro',
          'pesquisa',
          'organizacao',
          'oratoria',
          'mediacao',
          'design',
          'tecnologia',
          'logica',
        ] as SkillId[],
        complementaryPairsNote:
          'Equilíbrio entre oratória (Carlos Keirrison) e escrita (Ana Kiara)',
      },
      {
        teamNumber: 2,
        teamName: 'Equipe 2',
        members: [
          toStudentRosterItem(students2A[4]),
          toStudentRosterItem(students2A[5]),
          toStudentRosterItem(students2A[6]),
          toStudentRosterItem(students2A[7]),
        ],
        coveredSkills: [
          'oratoria',
          'roteiro',
          'mediacao',
          'tecnologia',
          'logica',
          'design',
          'organizacao',
        ] as SkillId[],
        complementaryPairsNote:
          'Equilíbrio entre oratória (Anna Beatriz) e produção técnica (Cauê)',
      },
      {
        teamNumber: 3,
        teamName: 'Equipe 3',
        members: [
          toStudentRosterItem(students2A[8]),
          toStudentRosterItem(students2A[9]),
          toStudentRosterItem(students2A[10]),
          toStudentRosterItem(students2A[11]),
        ],
        coveredSkills: [
          'pesquisa',
          'mediacao',
          'organizacao',
          'logica',
          'tecnologia',
          'oratoria',
          'roteiro',
          'design',
        ] as SkillId[],
        complementaryPairsNote:
          'Equilíbrio entre oratória (João Pedro) e produção escrita (Laís)',
      },
    ],
    metrics: {
      totalStudents: 12,
      teamCount: 3,
      newPairingsPercent: 100,
      avgSkillCoverage: 7.7,
      totalSkillsPossible: 8,
    },
  };

  const alert1Date = `${year}-${month}-18`;
  const alert1Desc =
    'Durante o intervalo, um colega novo foi impedido de sentar na mesa do pátio e recebeu comentários sobre seu jeito de falar.';
  const alert2Date = `${year}-${month}-12`;
  const alert2Desc =
    'Houve uma "piada" ofensiva sobre o cabelo de uma aluna antes da aula de artes.';

  const sampleAlerts: RedAlert[] = [
    {
      id: 'alert_seed_1',
      protocol: 'AV-2026-001',
      reporterId: 'stu_anaclara',
      reporterName: 'Ana Kiara Silva Ferreira',
      reporterEmail: 'ana.kiara@aluno.ce.gov.br',
      reporterTurma: '2º A',
      directorName: 'Prof. Horácio Moura',
      category: 'exclusao_bullying',
      location: 'Pátio / Recreio',
      incidentDate: alert1Date,
      description: alert1Desc,
      formattedSupportMessage: buildMilkaAlertMessage({
        studentName: 'Ana Kiara Silva Ferreira',
        studentEmail: 'ana.kiara@aluno.ce.gov.br',
        turma: '2º A',
        course: TURMA_COURSES['2º A'],
        directorName: 'Prof. Horácio Moura',
        category: 'exclusao_bullying',
        location: 'Pátio / Recreio',
        incidentDate: alert1Date,
        description: alert1Desc,
      }),
      supportTargetEmail: configuredMilkaEmail,
      emailDeliveryStatus: configuredMilkaEmail ? 'queued_no_smtp' : 'awaiting_email',
      status: 'em_acolhimento',
      managementNote:
        'Agradecemos por relatar. A Rede de Apoio já alinhou com a coordenação uma conversa acolhedora com a turma nesta semana.',
      updatedByName: 'Rede de Apoio Escolar',
      createdAt: new Date(now.getTime() - 4 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
    {
      id: 'alert_seed_2',
      protocol: 'AV-2026-002',
      reporterId: 'stu_yasmim',
      reporterName: 'Geovana Mota Oliveira',
      reporterEmail: 'geovana.mota@aluno.ce.gov.br',
      reporterTurma: '2º A',
      directorName: 'Prof. Horácio Moura',
      category: 'racismo',
      location: 'Sala de aula',
      incidentDate: alert2Date,
      description: alert2Desc,
      formattedSupportMessage: buildMilkaAlertMessage({
        studentName: 'Geovana Mota Oliveira',
        studentEmail: 'geovana.mota@aluno.ce.gov.br',
        turma: '2º A',
        course: TURMA_COURSES['2º A'],
        directorName: 'Prof. Horácio Moura',
        category: 'racismo',
        location: 'Sala de aula',
        incidentDate: alert2Date,
        description: alert2Desc,
      }),
      supportTargetEmail: configuredMilkaEmail,
      emailDeliveryStatus: configuredMilkaEmail ? 'queued_no_smtp' : 'awaiting_email',
      status: 'resolvido',
      managementNote:
        'Situação acolhida pela Rede de Apoio e gestão escolar. Foi realizada roda de diálogo antirracista com a turma.',
      updatedByName: 'Rede de Apoio Escolar',
      createdAt: new Date(now.getTime() - 9 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 6 * 86400000).toISOString(),
    },
  ];

  const sampleTeacherNotes: TeacherDayNote[] = [
    {
      id: 'tnote_1',
      teacherId: 'prof_horacio',
      teacherName: 'Prof. Horácio Moura',
      turma: '2º A',
      date: formatYearMonthDay(now),
      subject: 'Literatura',
      message:
        'Parabéns pela participação na leitura compartilhada de hoje. Na próxima aula vamos organizar os grupos pelo sorteio de habilidades.',
      createdAt: now.toISOString(),
    },
    {
      id: 'tnote_2',
      teacherId: 'prof_horacio',
      teacherName: 'Prof. Horácio Moura',
      turma: '1º A',
      date: `${year}-${month}-25`,
      subject: 'Português',
      message:
        'Lembrando de trazer os rascunhos da redação na sexta-feira. Quem quiser revisar antes pode procurar no intervalo.',
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
    },
  ];

  const sampleDirectorNotices: DirectorNotice[] = [
    {
      id: 'dnotice_geral_1',
      teacherId: 'gestao_milka',
      teacherName: 'Coordenação & Rede de Apoio · EEEP Adriano Nobre',
      turma: 'GERAL',
      scope: 'geral',
      kind: 'aviso',
      title: 'Bem-vindos ao Nossos Ritmos · Projeto Ceará Científico 2026',
      message:
        'Acompanhe aqui no sininho os avisos gerais da escola e os recados do Diretor de Turma. Mantenha suas habilidades atualizadas para os sorteios inclusivos.',
      createdAt: new Date(now.getTime() - 12 * 3600000).toISOString(),
    },
    {
      id: 'dnotice_1',
      teacherId: 'prof_horacio',
      teacherName: 'Prof. Horácio Moura',
      turma: '2º D',
      scope: 'dt',
      targetAudience: 'students',
      kind: 'aviso',
      title: 'Roda de convivência — Ceará Científico',
      message:
        'Na quarta-feira teremos 20 minutos de acolhimento com a turma e alinhamento das equipes.',
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
    {
      id: 'dnotice_2',
      teacherId: 'prof_horacio',
      teacherName: 'Prof. Horácio Moura',
      turma: '2º D',
      scope: 'dt',
      targetAudience: 'both',
      kind: 'recado',
      title: 'Alinhamento semanal da turma',
      message:
        'Semana de avaliações — vamos manter escuta ativa com a turma e contar com a Rede de Apoio sempre que necessário.',
      createdAt: new Date(now.getTime() - 1 * 86400000).toISOString(),
    },
  ];

  return {
    users,
    moods: sampleMoods,
    draws: [sampleDraw],
    alerts: sampleAlerts,
    teacherNotes: sampleTeacherNotes,
    directorNotices: sampleDirectorNotices,
    stickers: [],
    staffDirectory: buildDefaultStaffDirectory(),
    supportConfig: {
      supportName: SUPPORT_INSTITUTIONAL_NAME,
      supportEmail: configuredMilkaEmail,
    },
  };
}

let cachedDb: DatabaseState | null = null;

function migrateDbIfNeeded(db: DatabaseState): { db: DatabaseState; changed: boolean } {
  let changed = false;
  if (!Array.isArray(db.teacherNotes)) {
    db.teacherNotes = [];
    changed = true;
  }
  if (!Array.isArray(db.directorNotices)) {
    db.directorNotices = [];
    changed = true;
  } else {
    for (const notice of db.directorNotices) {
      if (!notice.scope) {
        notice.scope = notice.turma === 'GERAL' ? 'geral' : 'dt';
        changed = true;
      }
      if (notice.scope === 'dt' && !notice.targetAudience) {
        notice.targetAudience = 'students';
        changed = true;
      }
    }
    if (!db.directorNotices.some((n) => n.scope === 'geral')) {
      db.directorNotices.unshift({
        id: 'dnotice_geral_1',
        teacherId: 'gestao_milka',
        teacherName: 'Coordenação & Rede de Apoio · EEEP Adriano Nobre',
        turma: 'GERAL',
        scope: 'geral',
        kind: 'aviso',
        title: 'Bem-vindos ao Nossos Ritmos · Projeto Ceará Científico 2026',
        message:
          'Acompanhe aqui no sininho os avisos gerais da escola e os recados do Diretor de Turma. Mantenha suas habilidades atualizadas para os sorteios inclusivos.',
        createdAt: new Date().toISOString(),
      });
      changed = true;
    }
  }
  if (!Array.isArray(db.stickers)) {
    db.stickers = [];
    changed = true;
  }
  if (!Array.isArray(db.staffDirectory) || db.staffDirectory.length === 0) {
    db.staffDirectory = buildDefaultStaffDirectory();
    changed = true;
  } else {
    for (const official of OFFICIAL_STAFF_2026) {
      const existing = db.staffDirectory.find(
        (s) => s.number === official.number || s.name.toLowerCase() === official.name.toLowerCase()
      );
      if (!existing) {
        db.staffDirectory.push({
          id: `staff_${official.number}`,
          number: official.number,
          name: official.name,
          email: official.defaultRole === 'support' ? SUPPORT_DEFAULT_EMAIL : '',
          role: official.defaultRole,
          subject: official.defaultSubject,
          dtTurma: official.defaultDtTurma || '',
          teachingTurmas: official.defaultDtTurma ? [official.defaultDtTurma] : [],
          isSupportLead: official.defaultRole === 'support',
        });
        changed = true;
      } else {
        if (!existing.subject && official.defaultSubject) {
          existing.subject = official.defaultSubject;
          changed = true;
        }
        if (official.defaultDtTurma && !existing.dtTurma) {
          existing.dtTurma = official.defaultDtTurma;
          if (!Array.isArray(existing.teachingTurmas)) {
            existing.teachingTurmas = [official.defaultDtTurma];
          } else if (!existing.teachingTurmas.includes(official.defaultDtTurma)) {
            existing.teachingTurmas.push(official.defaultDtTurma);
          }
          changed = true;
        }
      }
    }
    const supportLead = db.staffDirectory.find((s) => s.isSupportLead);
    if (supportLead && !supportLead.email) {
      supportLead.email = SUPPORT_DEFAULT_EMAIL;
      changed = true;
    }
  }
  if (!db.supportConfig) {
    db.supportConfig = {
      supportName: SUPPORT_INSTITUTIONAL_NAME,
      supportEmail: (process.env.MILKA_EMAIL || SUPPORT_DEFAULT_EMAIL).trim(),
    };
    changed = true;
  } else {
    if (!db.supportConfig.supportEmail) {
      db.supportConfig.supportEmail = (process.env.MILKA_EMAIL || SUPPORT_DEFAULT_EMAIL).trim();
      changed = true;
    }
    if (db.supportConfig.supportName.includes('Milka')) {
      db.supportConfig.supportName = SUPPORT_INSTITUTIONAL_NAME;
      changed = true;
    }
  }

  if (!db.users.some((u) => u.email.toLowerCase() === 'aluno.teste@aluno.ce.gov.br')) {
    db.users.push({
      id: 'stu_teste_local',
      name: 'Aluno Teste',
      email: 'aluno.teste@aluno.ce.gov.br',
      role: 'student',
      turma: '2º A',
      course: TURMA_COURSES['2º A'],
      skills: ['roteiro', 'design', 'pesquisa'],
      preference: 'equilibrado',
      bio: 'Conta local de estudante para testes.',
      passwordHash: hashPassword('123456'),
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }

  if (!db.users.some((u) => u.email.toLowerCase() === 'professor.teste@prof.ce.gov.br')) {
    db.users.push({
      id: 'prof_teste_local',
      name: 'Professor Teste',
      email: 'professor.teste@prof.ce.gov.br',
      role: 'teacher',
      turma: '2º A',
      teachingTurmas: ['1º A', '2º A'],
      subjectSpecialty: 'Português',
      skills: ['organizacao'],
      preference: 'equilibrado',
      bio: 'Conta local de professor para testes.',
      passwordHash: hashPassword('123456'),
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }

  if (!db.users.some((u) => u.id === 'prof_alberto')) {
    db.users.push({
      id: 'prof_alberto',
      name: 'Alberto Neto Mota Silva',
      email: 'alberto.mota@prof.ce.gov.br',
      role: 'teacher',
      turma: '1º A',
      teachingTurmas: ['1º A', '2º A'],
      subjectSpecialty: 'Administração / TGA / Custos',
      skills: ['organizacao'],
      preference: 'equilibrado',
      bio: 'Professor de Administração do 1º A e 2º A.',
      passwordHash: hashPassword('ceara2026'),
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }

  const horacioUser = db.users.find((u) => u.id === 'prof_horacio');
  if (horacioUser && horacioUser.dtTurma !== '2º D') {
    horacioUser.dtTurma = '2º D';
    horacioUser.turma = '2º D';
    horacioUser.teachingTurmas = Array.from(
      new Set([...(horacioUser.teachingTurmas || []), '2º D'])
    );
    horacioUser.bio = 'Professor e Diretor de Turma do 2º D.';
    changed = true;
  }

  for (const u of db.users) {
    const normalized = normalizeTurmaName(u.turma || '');
    if (normalized !== u.turma) {
      u.turma = normalized;
      changed = true;
    }
    if (u.role === 'student' && !u.course && TURMA_COURSES[u.turma]) {
      u.course = TURMA_COURSES[u.turma];
      changed = true;
    }
    if (u.role === 'teacher' && (!Array.isArray(u.teachingTurmas) || u.teachingTurmas.length === 0)) {
      const fallback = [u.dtTurma, u.turma].filter(
        (t): t is string => Boolean(t && TURMAS.includes(t))
      );
      u.teachingTurmas = Array.from(new Set(fallback.length > 0 ? fallback : ['2º A']));
      changed = true;
    }
    if ((u.role as string) === 'leader' || (u.id === 'stu_lucas' && !u.isLeader)) {
      u.role = 'student';
      u.isLeader = true;
      changed = true;
    }
  }

  for (const d of db.draws) {
    const normalized = normalizeTurmaName(d.turma || '');
    if (normalized !== d.turma) {
      d.turma = normalized;
      changed = true;
    }
    for (const t of d.teams) {
      for (const m of t.members) {
        m.turma = normalizeTurmaName(m.turma || '');
        if (!m.course && TURMA_COURSES[m.turma]) {
          m.course = TURMA_COURSES[m.turma];
          changed = true;
        }
        if (!m.role || (m.role as string) === 'leader') {
          if ((m.role as string) === 'leader' || m.id === 'stu_lucas') {
            m.isLeader = true;
          }
          m.role = 'student';
          changed = true;
        }
      }
    }
  }

  for (const a of db.alerts) {
    const normalized = normalizeTurmaName(a.reporterTurma || '');
    if (normalized !== a.reporterTurma) {
      a.reporterTurma = normalized;
      changed = true;
    }
    if (!a.reporterEmail) {
      const reporter = db.users.find((u) => u.id === a.reporterId);
      a.reporterEmail = reporter?.email || 'nao-informado@aluno.ce.gov.br';
      changed = true;
    }
    if (!a.directorName) {
      const dt = db.users.find(
        (u) => u.role === 'teacher' && u.dtTurma === a.reporterTurma
      );
      a.directorName = dt?.name || 'Não definido';
      changed = true;
    }
    if (!a.formattedSupportMessage) {
      a.formattedSupportMessage = buildMilkaAlertMessage({
        studentName: a.reporterName,
        studentEmail: a.reporterEmail,
        turma: a.reporterTurma,
        course: TURMA_COURSES[a.reporterTurma],
        directorName: a.directorName,
        category: a.category,
        location: a.location,
        incidentDate: a.incidentDate,
        description: a.description,
      });
      changed = true;
    }
    if (!a.emailDeliveryStatus) {
      a.emailDeliveryStatus = db.supportConfig.supportEmail
        ? 'queued_no_smtp'
        : 'awaiting_email';
      a.supportTargetEmail = db.supportConfig.supportEmail || '';
      changed = true;
    }
    if ('isAnonymous' in a) {
      delete (a as unknown as Record<string, unknown>).isAnonymous;
      changed = true;
    }
  }

  return { db, changed };
}

export function readDb(): DatabaseState {
  if (cachedDb) return cachedDb;
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const seed = buildSeedState();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    cachedDb = seed;
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseState;
    const { db, changed } = migrateDbIfNeeded(parsed);
    if (changed) {
      fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
    }
    cachedDb = db;
    return cachedDb;
  } catch {
    const seed = buildSeedState();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    cachedDb = seed;
    return cachedDb;
  }
}

export function writeDb(next: DatabaseState): void {
  ensureDataDir();
  cachedDb = next;
  fs.writeFileSync(DB_PATH, JSON.stringify(next, null, 2), 'utf-8');
}
