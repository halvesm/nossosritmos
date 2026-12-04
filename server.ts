import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { generateInclusiveTeams } from './server/matcher.ts';
import {
  buildMilkaAlertMessage,
  createAuthToken,
  hashPassword,
  readDb,
  toPublicUser,
  toStudentRosterItem,
  verifyAuthToken,
  verifyPassword,
  writeDb,
  type StoredUser,
} from './server/store.ts';
import {
  ENROLLED_STUDENTS_2026,
  TURMA_COURSES,
  findEnrolledStudent,
  getEnrolledStudentsByTurma,
  normalizeStudentName,
} from './src/constants/enrolledStudents2026.ts';
import { TURMAS } from './src/constants/schoolData.ts';
import type {
  AlertCategory,
  AlertStatus,
  CollaborationPreference,
  DirectorNotice,
  EnrolledRosterStatusItem,
  MoodEntry,
  MoodId,
  MoodSticker,
  RedAlert,
  SchoolMoodAggregate,
  SkillId,
  StaffDirectoryEntry,
  TeacherDayNote,
  TurmaAlertSummary,
  TurmaDailyMoodSummary,
  TurmaOverviewItem,
  UserRole,
} from './src/types.ts';

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const VALID_SKILLS = new Set<SkillId>([
  'oratoria',
  'roteiro',
  'design',
  'logica',
  'organizacao',
  'tecnologia',
  'pesquisa',
  'mediacao',
  'edicao_video',
  'lideranca',
  'fotografia',
  'teatro_expressao',
  'experimentacao',
  'idiomas',
]);

const VALID_MOODS = new Set<MoodId>([
  'acolhido',
  'animado',
  'tranquilo',
  'focado',
  'neutro',
  'cansado',
  'excluido',
  'sobrecarregado',
]);

const GOOD_MOODS = new Set<MoodId>(['acolhido', 'animado', 'tranquilo', 'focado']);
const NEUTRAL_MOODS = new Set<MoodId>(['neutro', 'cansado']);

const VALID_ALERT_CATEGORIES = new Set<AlertCategory>([
  'racismo',
  'lgbtfobia',
  'machismo',
  'capacitismo',
  'exclusao_bullying',
  'socioeconomico',
  'outro',
]);

const VALID_ALERT_STATUSES = new Set<AlertStatus>([
  'recebido',
  'em_acolhimento',
  'resolvido',
]);

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão não autenticada. Faça login para continuar.' });
    return;
  }
  const token = header.slice(7).trim();
  const userId = verifyAuthToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Entre novamente.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    res.status(401).json({ error: 'Usuário não encontrado.' });
    return;
  }
  req.authUser = user;
  next();
}

function sanitizeSkills(input: unknown): SkillId[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input.filter((s): s is SkillId => typeof s === 'string' && VALID_SKILLS.has(s as SkillId))
    )
  );
}

function sanitizeCustomSkills(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const clean = input
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim().slice(0, 40))
    .filter((s) => s.length >= 2);
  return Array.from(new Set(clean)).slice(0, 10);
}

function sanitizePreference(input: unknown): CollaborationPreference {
  if (input === 'apresentacao' || input === 'bastidores' || input === 'equilibrado') {
    return input;
  }
  return 'equilibrado';
}

function isStudentOrLeader(role: UserRole): boolean {
  return role === 'student';
}

function isStaff(role: UserRole): boolean {
  return role === 'teacher' || role === 'management';
}

function resolveDirectorForTurma(
  db: ReturnType<typeof readDb>,
  turma: string
): string | null {
  const dtUser = db.users.find((u) => u.role === 'teacher' && u.dtTurma === turma);
  if (dtUser) return dtUser.name;
  const dtDir = db.staffDirectory.find((s) => s.dtTurma === turma);
  if (dtDir) return dtDir.name;
  return null;
}

function buildTurmaAlertSummaries(db: ReturnType<typeof readDb>): TurmaAlertSummary[] {
  return TURMAS.map((turma) => {
    const turmaAlerts = db.alerts.filter((a) => a.reporterTurma === turma);
    const activeCount = turmaAlerts.filter((a) => a.status !== 'resolvido').length;
    return {
      turma,
      course: TURMA_COURSES[turma] || '',
      directorName: resolveDirectorForTurma(db, turma),
      activeCount,
      totalCount: turmaAlerts.length,
    };
  });
}

async function dispatchEmailToSupport(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{
  status: 'sent' | 'queued_no_smtp' | 'awaiting_email';
  note: string;
}> {
  const targetEmail = params.to.trim();
  if (!targetEmail) {
    return {
      status: 'awaiting_email',
      note: 'Alerta salvo na caixa da Rede de Apoio Escolar. Cadastre o e-mail institucional para ativar o envio automático.',
    };
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || '587');
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'no-reply@nossosritmos.ce.gov.br';

  if (!smtpHost || !smtpUser || !smtpPass) {
    return {
      status: 'queued_no_smtp',
      note: `Alerta direcionado para ${targetEmail} na caixa da Rede de Apoio (servidor SMTP aguardando configuração no ambiente).`,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: `"Nossos Ritmos · EEEP Adriano Nobre" <${smtpFrom}>`,
      to: targetEmail,
      subject: params.subject,
      text: params.text,
    });
    return {
      status: 'sent',
      note: `E-mail enviado diretamente para ${targetEmail}.`,
    };
  } catch (err) {
    console.error('Erro ao enviar e-mail SMTP para Rede de Apoio:', err);
    return {
      status: 'queued_no_smtp',
      note: `Alerta registrado na caixa da Rede de Apoio (${targetEmail}); falha temporária no envio SMTP.`,
    };
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Auth Routes ---
  app.post('/api/auth/register', (req, res) => {
    const {
      name,
      email,
      password,
      role,
      isLeader,
      managementRole,
      lgpdAccepted,
      turma,
      dtTurma,
      subjectSpecialty,
      skills,
      customSkills,
      preference,
      bio,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Informe seu nome completo.' });
      return;
    }
    if (typeof email !== 'string' || email.trim().length < 4) {
      res.status(400).json({ error: 'Informe um e-mail ou matrícula válida.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 4) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 4 caracteres.' });
      return;
    }
    if (lgpdAccepted !== true) {
      res.status(400).json({
        error: 'É necessário autorizar o uso dos dados conforme a LGPD/LDB para concluir o cadastro.',
      });
      return;
    }

    const cleanRole: UserRole =
      role === 'teacher' || role === 'management' ? role : 'student';
    if (
      cleanRole === 'management' &&
      (typeof managementRole !== 'string' || managementRole.trim().length < 2)
    ) {
      res.status(400).json({
        error: 'Selecione sua função na gestão (ex.: Diretor, Coordenação, Rede de Apoio ou Secretário).',
      });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanManagementRole =
      cleanRole === 'management' && typeof managementRole === 'string'
        ? managementRole.trim().slice(0, 60)
        : undefined;
    let cleanTurma =
      typeof turma === 'string' && turma.trim().length > 0
        ? turma.trim().slice(0, 40)
        : cleanRole === 'management'
          ? cleanManagementRole || 'Gestão Escolar'
          : '2º A';

    const db = readDb();
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({
        error: 'Já existe uma conta cadastrada com este e-mail/matrícula.',
      });
      return;
    }

    let resolvedName = name.trim().slice(0, 80);
    let resolvedCourse: string | undefined = undefined;

    if (cleanRole === 'student') {
      if (!TURMAS.includes(cleanTurma)) {
        res.status(400).json({ error: 'Selecione uma turma oficial de 1º A a 3º D.' });
        return;
      }
      const enrolledInTurma = findEnrolledStudent(name, cleanTurma);
      if (!enrolledInTurma) {
        const enrolledAnywhere = findEnrolledStudent(name);
        if (enrolledAnywhere) {
          res.status(400).json({
            error: `${enrolledAnywhere.name} está matriculado(a) no ${enrolledAnywhere.turma} (${enrolledAnywhere.course}). Selecione a turma correta para continuar.`,
          });
          return;
        }
        res.status(403).json({
          error:
            'Cadastro disponível apenas para estudantes matriculados em 2026 na EEEP Adriano Nobre. Confira seu nome completo exatamente como consta na lista da escola.',
        });
        return;
      }

      const normalizedMatch = normalizeStudentName(enrolledInTurma.name);
      const alreadyRegistered = db.users.some(
        (u) =>
          isStudentOrLeader(u.role) &&
          u.turma === enrolledInTurma.turma &&
          normalizeStudentName(u.name) === normalizedMatch
      );
      if (alreadyRegistered) {
        res.status(409).json({
          error:
            'Este(a) estudante já possui uma conta cadastrada. Use "Já tenho conta" para entrar.',
        });
        return;
      }

      resolvedName = enrolledInTurma.name;
      cleanTurma = enrolledInTurma.turma;
      resolvedCourse = enrolledInTurma.course;
    }

    const newUser: StoredUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: resolvedName,
      email: cleanEmail,
      role: cleanRole,
      isLeader: cleanRole === 'student' ? Boolean(isLeader) : false,
      managementRole: cleanManagementRole,
      lgpdAcceptedAt: new Date().toISOString(),
      turma: cleanTurma,
      course: resolvedCourse,
      dtTurma:
        cleanRole === 'teacher' && typeof dtTurma === 'string' && dtTurma.trim()
          ? dtTurma.trim().slice(0, 40)
          : undefined,
      subjectSpecialty:
        typeof subjectSpecialty === 'string' ? subjectSpecialty.trim().slice(0, 60) : undefined,
      skills: isStudentOrLeader(cleanRole) ? sanitizeSkills(skills) : [],
      customSkills: isStudentOrLeader(cleanRole) ? sanitizeCustomSkills(customSkills) : [],
      preference: isStudentOrLeader(cleanRole) ? sanitizePreference(preference) : 'equilibrado',
      bio: typeof bio === 'string' ? bio.trim().slice(0, 220) : '',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    writeDb(db);

    const token = createAuthToken(newUser.id);
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Preencha e-mail/matrícula e senha.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const db = readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'E-mail/matrícula ou senha incorretos.' });
      return;
    }
    const token = createAuthToken(user.id);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/demo', (req, res) => {
    const { role } = req.body ?? {};
    const db = readDb();
    let targetId = 'stu_anaclara';
    if (role === 'teacher') targetId = 'prof_horacio';
    if (role === 'management') targetId = 'gestao_milka';

    const validRole: UserRole =
      role === 'teacher' || role === 'management' ? role : 'student';
    const user =
      db.users.find((u) => u.id === targetId) ||
      db.users.find((u) => u.role === validRole);
    if (!user) {
      res.status(404).json({ error: 'Perfil de demonstração indisponível.' });
      return;
    }
    const token = createAuthToken(user.id);
    res.json({ token, user: toPublicUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  function getFirebaseWebApiKey(): string {
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return '';
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
    } catch {
      return '';
    }
  }

  async function verifyGoogleFirebaseIdToken(idToken: string): Promise<{
    localId: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
  } | null> {
    const apiKey = getFirebaseWebApiKey();
    if (!apiKey) return null;
    try {
      const response = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!response.ok) return null;
      const payload = (await response.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          displayName?: string;
          photoUrl?: string;
        }>;
      };
      const account = payload.users?.[0];
      if (!account?.localId || !account?.email) return null;
      return {
        localId: account.localId,
        email: account.email.trim().toLowerCase(),
        displayName: account.displayName?.trim(),
        photoUrl: account.photoUrl?.trim(),
      };
    } catch {
      return null;
    }
  }

  app.post('/api/auth/google', async (req, res) => {
    const { idToken, onboarding } = req.body ?? {};
    if (typeof idToken !== 'string' || idToken.trim().length < 20) {
      res.status(400).json({ error: 'Token Google inválido.' });
      return;
    }

    const googleAccount = await verifyGoogleFirebaseIdToken(idToken.trim());
    if (!googleAccount) {
      res.status(401).json({
        error: 'Não foi possível validar sua conta Google. Tente entrar novamente.',
      });
      return;
    }

    const db = readDb();
    const existing = db.users.find(
      (u) =>
        (u.googleUid && u.googleUid === googleAccount.localId) ||
        u.email.toLowerCase() === googleAccount.email
    );

    if (existing) {
      existing.googleUid = googleAccount.localId;
      if (googleAccount.photoUrl) {
        existing.photoUrl = googleAccount.photoUrl;
      }
      writeDb(db);
      const token = createAuthToken(existing.id);
      res.json({ status: 'authenticated', token, user: toPublicUser(existing) });
      return;
    }

    if (!onboarding || typeof onboarding !== 'object') {
      const staffMatch = db.staffDirectory.find(
        (s) => s.email && s.email.toLowerCase() === googleAccount.email
      );
      const enrolledHint = googleAccount.displayName
        ? findEnrolledStudent(googleAccount.displayName)
        : null;

      res.json({
        status: 'needs_onboarding',
        googleProfile: {
          name: googleAccount.displayName || '',
          email: googleAccount.email,
          photoUrl: googleAccount.photoUrl || '',
        },
        hints: {
          suggestedRole: staffMatch
            ? staffMatch.role === 'management'
              ? 'management'
              : 'teacher'
            : 'student',
          suggestedTurma: enrolledHint?.turma || staffMatch?.dtTurma || '2º A',
          suggestedName: enrolledHint?.name || staffMatch?.name || googleAccount.displayName || '',
          suggestedSubject: staffMatch?.subject || '',
          suggestedDtTurma: staffMatch?.dtTurma || '',
        },
      });
      return;
    }

    const {
      name,
      role,
      isLeader,
      managementRole,
      lgpdAccepted,
      turma,
      dtTurma,
      subjectSpecialty,
    } = onboarding as Record<string, unknown>;

    if (lgpdAccepted !== true) {
      res.status(400).json({
        error: 'É necessário autorizar o uso dos dados conforme a LGPD/LDB para concluir o acesso.',
      });
      return;
    }

    const cleanRole: UserRole =
      role === 'teacher' || role === 'management' ? role : 'student';

    if (
      cleanRole === 'management' &&
      (typeof managementRole !== 'string' || managementRole.trim().length < 2)
    ) {
      res.status(400).json({
        error: 'Selecione sua função na gestão (ex.: Diretor, Coordenação, Rede de Apoio ou Secretário).',
      });
      return;
    }

    const cleanManagementRole =
      cleanRole === 'management' && typeof managementRole === 'string'
        ? managementRole.trim().slice(0, 60)
        : undefined;

    const candidateName =
      typeof name === 'string' && name.trim().length >= 2
        ? name.trim().slice(0, 80)
        : (googleAccount.displayName || '').trim().slice(0, 80);

    if (candidateName.length < 2) {
      res.status(400).json({ error: 'Informe seu nome completo.' });
      return;
    }

    let cleanTurma =
      typeof turma === 'string' && turma.trim().length > 0
        ? turma.trim().slice(0, 40)
        : cleanRole === 'management'
          ? cleanManagementRole || 'Gestão Escolar'
          : '2º A';

    let resolvedName = candidateName;
    let resolvedCourse: string | undefined = undefined;

    if (cleanRole === 'student') {
      if (!TURMAS.includes(cleanTurma)) {
        res.status(400).json({ error: 'Selecione uma turma oficial de 1º A a 3º D.' });
        return;
      }
      const enrolledInTurma = findEnrolledStudent(candidateName, cleanTurma);
      if (!enrolledInTurma) {
        const enrolledAnywhere = findEnrolledStudent(candidateName);
        if (enrolledAnywhere) {
          res.status(400).json({
            error: `${enrolledAnywhere.name} está matriculado(a) no ${enrolledAnywhere.turma} (${enrolledAnywhere.course}). Selecione a turma correta para continuar.`,
          });
          return;
        }
        res.status(403).json({
          error:
            'Acesso estudantil disponível apenas para estudantes matriculados em 2026 na EEEP Adriano Nobre. Confira seu nome completo exatamente como consta na matrícula.',
        });
        return;
      }

      const normalizedMatch = normalizeStudentName(enrolledInTurma.name);
      const alreadyRegistered = db.users.find(
        (u) =>
          isStudentOrLeader(u.role) &&
          u.turma === enrolledInTurma.turma &&
          normalizeStudentName(u.name) === normalizedMatch
      );
      if (alreadyRegistered) {
        res.status(409).json({
          error:
            'Este(a) estudante já possui cadastro ativo com outro e-mail. Use "Já tenho conta" ou peça apoio à gestão para vincular.',
        });
        return;
      }

      resolvedName = enrolledInTurma.name;
      cleanTurma = enrolledInTurma.turma;
      resolvedCourse = enrolledInTurma.course;
    }

    const newUser: StoredUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: resolvedName,
      email: googleAccount.email,
      photoUrl: googleAccount.photoUrl || undefined,
      googleUid: googleAccount.localId,
      role: cleanRole,
      isLeader: cleanRole === 'student' ? Boolean(isLeader) : false,
      managementRole: cleanManagementRole,
      lgpdAcceptedAt: new Date().toISOString(),
      turma: cleanTurma,
      course: resolvedCourse,
      dtTurma:
        cleanRole === 'teacher' && typeof dtTurma === 'string' && dtTurma.trim()
          ? dtTurma.trim().slice(0, 40)
          : undefined,
      subjectSpecialty:
        typeof subjectSpecialty === 'string' ? subjectSpecialty.trim().slice(0, 60) : undefined,
      skills: [],
      customSkills: [],
      preference: 'equilibrado',
      bio: '',
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    writeDb(db);

    const token = createAuthToken(newUser.id);
    res.status(201).json({ status: 'authenticated', token, user: toPublicUser(newUser) });
  });

  // --- Profile & Student Roster Routes ---
  const updateProfileHandler = (req: AuthenticatedRequest, res: Response) => {
    const {
      skills,
      customSkills,
      preference,
      bio,
      turma,
      dtTurma,
      name,
      subjectSpecialty,
      managementRole,
    } = req.body ?? {};
    const db = readDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (Array.isArray(skills)) user.skills = sanitizeSkills(skills);
    if (Array.isArray(customSkills)) user.customSkills = sanitizeCustomSkills(customSkills);
    if (preference !== undefined) user.preference = sanitizePreference(preference);
    if (typeof bio === 'string') user.bio = bio.trim().slice(0, 220);

    // Somente professores/gestão trocam livremente de turma ou nome; estudantes mantêm vínculo oficial de matrícula
    if (user.role !== 'student') {
      if (typeof turma === 'string' && turma.trim().length > 0) {
        user.turma = turma.trim().slice(0, 40);
      }
      if (typeof name === 'string' && name.trim().length >= 2) {
        user.name = name.trim().slice(0, 80);
      }
    }

    if (typeof dtTurma === 'string') {
      user.dtTurma = dtTurma.trim() ? dtTurma.trim().slice(0, 40) : undefined;
    }
    if (typeof subjectSpecialty === 'string') {
      user.subjectSpecialty = subjectSpecialty.trim().slice(0, 60);
    }
    if (typeof managementRole === 'string' && user.role === 'management') {
      user.managementRole = managementRole.trim().slice(0, 60);
    }

    writeDb(db);
    res.json({ user: toPublicUser(user) });
  };

  app.put('/api/profile/skills', requireAuth, updateProfileHandler);
  app.put('/api/profile', requireAuth, updateProfileHandler);

  app.get('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestedTurma = typeof req.query.turma === 'string' ? req.query.turma : '';
    const turmaFilter = isStudentOrLeader(req.authUser!.role)
      ? req.authUser!.turma
      : requestedTurma;
    const db = readDb();
    const students = db.users
      .filter((u) => isStudentOrLeader(u.role) && (!turmaFilter || u.turma === turmaFilter))
      .map(toStudentRosterItem)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    res.json({ students });
  });

  app.post('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({
        error: 'Apenas professores e gestão podem cadastrar estudantes manualmente na turma.',
      });
      return;
    }
    const { name, turma, skills, customSkills, preference, bio, isLeader } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Informe o nome completo do(a) estudante.' });
      return;
    }
    const cleanTurma =
      typeof turma === 'string' && turma.trim().length > 0 ? turma.trim().slice(0, 40) : '2º A';

    if (!TURMAS.includes(cleanTurma)) {
      res.status(400).json({ error: 'Selecione uma turma oficial de 1º A a 3º D.' });
      return;
    }

    const enrolled = findEnrolledStudent(name, cleanTurma);
    if (!enrolled) {
      const enrolledAnywhere = findEnrolledStudent(name);
      if (enrolledAnywhere) {
        res.status(400).json({
          error: `${enrolledAnywhere.name} está matriculado(a) no ${enrolledAnywhere.turma} (${enrolledAnywhere.course}). Selecione a turma correta.`,
        });
        return;
      }
      res.status(403).json({
        error:
          'Apenas estudantes matriculados em 2026 na EEEP Adriano Nobre podem ser incluídos.',
      });
      return;
    }

    const db = readDb();
    const normalizedMatch = normalizeStudentName(enrolled.name);
    if (
      db.users.some(
        (u) =>
          isStudentOrLeader(u.role) &&
          u.turma === enrolled.turma &&
          normalizeStudentName(u.name) === normalizedMatch
      )
    ) {
      res.status(409).json({ error: 'Este(a) estudante já está cadastrado(a) na turma.' });
      return;
    }

    const id = `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const slug = enrolled.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    const newStudent: StoredUser = {
      id,
      name: enrolled.name,
      email: `${slug || 'estudante'}.${id.slice(-4)}@aluno.ce.gov.br`,
      role: 'student',
      isLeader: Boolean(isLeader),
      turma: enrolled.turma,
      course: enrolled.course,
      skills: sanitizeSkills(skills),
      customSkills: sanitizeCustomSkills(customSkills),
      preference: sanitizePreference(preference),
      bio: typeof bio === 'string' ? bio.trim().slice(0, 220) : '',
      passwordHash: hashPassword('ceara2026'),
      createdAt: new Date().toISOString(),
    };
    db.users.push(newStudent);
    writeDb(db);
    res.status(201).json({ student: toStudentRosterItem(newStudent) });
  });

  app.get('/api/enrollment/roster', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Acesso restrito a professores e gestão.' });
      return;
    }
    const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
    const db = readDb();
    const registeredByKey = new Map<string, StoredUser>();
    for (const u of db.users) {
      if (!isStudentOrLeader(u.role)) continue;
      registeredByKey.set(`${u.turma}::${normalizeStudentName(u.name)}`, u);
    }

    const roster: EnrolledRosterStatusItem[] = ENROLLED_STUDENTS_2026.filter(
      (st) => !turmaFilter || st.turma === turmaFilter
    ).map((st) => {
      const matched = registeredByKey.get(`${st.turma}::${normalizeStudentName(st.name)}`);
      return {
        number: st.number,
        name: st.name,
        turma: st.turma,
        course: st.course,
        registered: Boolean(matched),
        isLeader: Boolean(matched?.isLeader),
      };
    });

    res.json({ roster });
  });

  app.get('/api/turmas/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const allowedTurmas = isStudentOrLeader(req.authUser!.role)
      ? [req.authUser!.turma]
      : TURMAS;
    const overview: TurmaOverviewItem[] = allowedTurmas.map((turma) => {
      const members = db.users.filter((u) => u.turma === turma && isStudentOrLeader(u.role));
      const leader = members.find((m) => Boolean(m.isLeader));
      const directorName = resolveDirectorForTurma(db, turma);
      const activeAlertsCount = db.alerts.filter(
        (a) => a.reporterTurma === turma && a.status !== 'resolvido'
      ).length;
      return {
        turma,
        course: TURMA_COURSES[turma] || '',
        enrolledCount: getEnrolledStudentsByTurma(turma).length,
        studentCount: members.length,
        leaderName: leader ? leader.name : null,
        directorName,
        activeAlertsCount,
      };
    });
    res.json({ overview });
  });

  // --- Support Network (Milka) & Institutional Staff Directory ---
  app.get('/api/support-config', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    if (isStaff(req.authUser!.role)) {
      res.json({ supportConfig: db.supportConfig });
      return;
    }
    res.json({
      supportConfig: {
        supportName: db.supportConfig.supportName,
        supportEmail: db.supportConfig.supportEmail ? 'Configurado' : '',
      },
    });
  });

  app.put('/api/support-config', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'management') {
      res.status(403).json({
        error: 'Apenas a Gestão ou Rede de Apoio pode configurar o e-mail de destino.',
      });
      return;
    }
    const { supportName, supportEmail } = req.body ?? {};
    const cleanEmail = typeof supportEmail === 'string' ? supportEmail.trim().toLowerCase() : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      return;
    }
    const db = readDb();
    db.supportConfig = {
      supportName:
        typeof supportName === 'string' && supportName.trim().length >= 2
          ? supportName.trim().slice(0, 80)
          : db.supportConfig.supportName,
      supportEmail: cleanEmail,
    };
    const lead = db.staffDirectory.find((s) => s.isSupportLead);
    if (lead && cleanEmail) {
      lead.email = cleanEmail;
    }
    writeDb(db);
    res.json({ supportConfig: db.supportConfig });
  });

  app.get('/api/staff-directory', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Acesso restrito a professores e gestão.' });
      return;
    }
    const db = readDb();
    res.json({ staff: db.staffDirectory });
  });

  app.put('/api/staff-directory/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'management') {
      res.status(403).json({ error: 'Apenas a Gestão pode editar o cadastro de servidores.' });
      return;
    }
    const { email, subject, dtTurma, role, name } = req.body ?? {};
    const db = readDb();
    const target = db.staffDirectory.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Servidor não encontrado.' });
      return;
    }
    if (typeof email === 'string') {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'E-mail inválido.' });
        return;
      }
      target.email = cleanEmail;
      if (target.isSupportLead && cleanEmail) {
        db.supportConfig.supportEmail = cleanEmail;
      }
    }
    if (typeof subject === 'string') target.subject = subject.trim().slice(0, 80);
    if (typeof dtTurma === 'string') {
      target.dtTurma = dtTurma && TURMAS.includes(dtTurma) ? dtTurma : '';
    }
    if (role === 'teacher' || role === 'support' || role === 'management') {
      target.role = role;
    }
    if (typeof name === 'string' && name.trim().length >= 2) {
      target.name = name.trim().slice(0, 80);
    }
    writeDb(db);
    res.json({ member: target });
  });

  app.post('/api/staff-directory', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'management') {
      res.status(403).json({ error: 'Apenas a Gestão pode adicionar servidores.' });
      return;
    }
    const { name, email, subject, dtTurma, role } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Informe o nome do(a) servidor(a).' });
      return;
    }
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'E-mail inválido.' });
      return;
    }
    const db = readDb();
    const member: StaffDirectoryEntry = {
      id: `staff_${Date.now()}`,
      number: db.staffDirectory.length + 1,
      name: name.trim().slice(0, 80),
      email: cleanEmail,
      role: role === 'management' || role === 'support' ? role : 'teacher',
      subject: typeof subject === 'string' ? subject.trim().slice(0, 80) : '',
      dtTurma: typeof dtTurma === 'string' && TURMAS.includes(dtTurma) ? dtTurma : '',
    };
    db.staffDirectory.push(member);
    writeDb(db);
    res.status(201).json({ member });
  });

  // --- Teacher "Meu Dia" Notes Routes ---
  app.get('/api/teacher-notes', requireAuth, (req: AuthenticatedRequest, res) => {
    const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
    const mineOnly = req.query.mine === 'true';
    const db = readDb();
    let notes = [...db.teacherNotes];

    if (isStudentOrLeader(req.authUser!.role)) {
      notes = notes.filter((n) => n.turma === req.authUser!.turma);
    } else if (turmaFilter) {
      notes = notes.filter((n) => n.turma === turmaFilter);
    }

    if (mineOnly) {
      notes = notes.filter((n) => n.teacherId === req.authUser!.id);
    }

    notes.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    res.json({ notes });
  });

  app.post('/api/teacher-notes', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Apenas professores podem registrar aulas em Meu Dia.' });
      return;
    }
    const { turma, date, subject, message } = req.body ?? {};
    if (typeof turma !== 'string' || !turma.trim()) {
      res.status(400).json({ error: 'Selecione a turma em que deu aula.' });
      return;
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Informe uma data válida.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 4) {
      res.status(400).json({ error: 'Escreva uma mensagem ou registro para a turma.' });
      return;
    }

    const db = readDb();
    const note: TeacherDayNote = {
      id: `tnote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      teacherId: req.authUser!.id,
      teacherName: req.authUser!.name,
      turma: turma.trim().slice(0, 40),
      date,
      subject:
        typeof subject === 'string' && subject.trim()
          ? subject.trim().slice(0, 60)
          : req.authUser!.subjectSpecialty || 'Aula do dia',
      message: message.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    db.teacherNotes.unshift(note);
    writeDb(db);
    res.status(201).json({ note });
  });

  app.delete('/api/teacher-notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const target = db.teacherNotes.find((n) => n.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    if (target.teacherId !== req.authUser!.id && req.authUser!.role !== 'management') {
      res.status(403).json({ error: 'Você só pode excluir seus próprios registros.' });
      return;
    }
    db.teacherNotes = db.teacherNotes.filter((n) => n.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // --- Diretor de Turma & Avisos Gerais ---
  app.get('/api/director-notices', requireAuth, (req: AuthenticatedRequest, res) => {
    const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
    const scopeFilter =
      req.query.scope === 'geral' || req.query.scope === 'dt' ? req.query.scope : '';
    const db = readDb();
    let notices = db.directorNotices.map((n) => ({
      ...n,
      scope: n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt'),
    }));

    if (isStudentOrLeader(req.authUser!.role)) {
      notices = notices.filter(
        (n) => n.scope === 'geral' || n.turma === 'GERAL' || n.turma === req.authUser!.turma
      );
    } else if (turmaFilter) {
      notices = notices.filter(
        (n) => n.scope === 'geral' || n.turma === 'GERAL' || n.turma === turmaFilter
      );
    }

    if (scopeFilter) {
      notices = notices.filter((n) => n.scope === scopeFilter);
    }

    notices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ notices });
  });

  app.post('/api/director-notices', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({
        error: 'Apenas professores diretores de turma ou gestão podem publicar avisos.',
      });
      return;
    }
    const { turma, kind, scope, title, message } = req.body ?? {};
    const cleanScope: 'geral' | 'dt' = scope === 'geral' ? 'geral' : 'dt';
    const targetTurma =
      cleanScope === 'geral'
        ? 'GERAL'
        : typeof turma === 'string' && turma.trim()
          ? turma.trim()
          : req.authUser!.dtTurma;
    if (!targetTurma) {
      res.status(400).json({ error: 'Defina primeiro qual turma você é Diretor(a) de Turma.' });
      return;
    }
    if (typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ error: 'Informe um título para o aviso ou recado.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 5) {
      res.status(400).json({ error: 'Escreva o conteúdo do aviso ou recadinho.' });
      return;
    }

    const db = readDb();
    const notice: DirectorNotice = {
      id: `dnotice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      teacherId: req.authUser!.id,
      teacherName: req.authUser!.name,
      turma: targetTurma.slice(0, 40),
      scope: cleanScope,
      kind: kind === 'recado' ? 'recado' : 'aviso',
      title: title.trim().slice(0, 120),
      message: message.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    db.directorNotices.unshift(notice);
    writeDb(db);
    res.status(201).json({ notice });
  });

  app.delete('/api/director-notices/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const target = db.directorNotices.find((n) => n.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Aviso não encontrado.' });
      return;
    }
    if (target.teacherId !== req.authUser!.id && req.authUser!.role !== 'management') {
      res.status(403).json({ error: 'Sem permissão para remover este aviso.' });
      return;
    }
    db.directorNotices = db.directorNotices.filter((n) => n.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  app.get('/api/director/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Acesso restrito a professores e gestão.' });
      return;
    }
    const targetTurma =
      typeof req.query.turma === 'string' && req.query.turma.trim()
        ? req.query.turma.trim()
        : req.authUser!.dtTurma || '2º A';
    const monthFilter =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : '';

    const db = readDb();
    const turmaStudents = db.users.filter(
      (u) => u.turma === targetTurma && isStudentOrLeader(u.role)
    );
    const studentIds = new Set(turmaStudents.map((u) => u.id));
    const leader = turmaStudents.find((u) => Boolean(u.isLeader));

    const overallByMood: Record<MoodId, number> = {
      acolhido: 0,
      animado: 0,
      tranquilo: 0,
      focado: 0,
      neutro: 0,
      cansado: 0,
      excluido: 0,
      sobrecarregado: 0,
    };
    let totalEntries = 0;

    // Strictly aggregate anonymous counts by date — NEVER return names or individual notes
    const dayMap = new Map<string, TurmaDailyMoodSummary>();
    for (const entry of db.moods) {
      if (!studentIds.has(entry.userId)) continue;
      if (monthFilter && !entry.date.startsWith(monthFilter)) continue;

      totalEntries += 1;
      overallByMood[entry.mood] = (overallByMood[entry.mood] ?? 0) + 1;

      const day = dayMap.get(entry.date) ?? {
        date: entry.date,
        totalCount: 0,
        goodCount: 0,
        neutralCount: 0,
        badCount: 0,
      };
      day.totalCount += 1;
      if (GOOD_MOODS.has(entry.mood)) {
        day.goodCount += 1;
      } else if (NEUTRAL_MOODS.has(entry.mood)) {
        day.neutralCount += 1;
      } else {
        day.badCount += 1;
      }
      dayMap.set(entry.date, day);
    }

    const dailySummaries = Array.from(dayMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    // Anonymous alert count for this turma (NEVER expose student names or descriptions to teachers/DTs)
    const turmaAlerts = db.alerts.filter((a) => a.reporterTurma === targetTurma);
    const activeAlertsCount = turmaAlerts.filter((a) => a.status !== 'resolvido').length;

    res.json({
      turma: targetTurma,
      course: TURMA_COURSES[targetTurma] || '',
      enrolledCount: getEnrolledStudentsByTurma(targetTurma).length,
      studentCount: turmaStudents.length,
      leaderName: leader ? leader.name : null,
      totalEntries,
      overallByMood,
      dailySummaries,
      activeAlertsCount,
      totalAlertsCount: turmaAlerts.length,
    });
  });

  // --- Custom Teacher Emotion Stickers ("Figurinhas dos Professores") ---
  app.get('/api/stickers', requireAuth, (_req, res) => {
    const db = readDb();
    res.json({ stickers: db.stickers || [] });
  });

  app.put('/api/stickers/:moodId', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({
        error: 'Apenas professores ou gestão podem personalizar figurinhas.',
      });
      return;
    }
    const moodId = req.params.moodId as MoodId;
    if (!VALID_MOODS.has(moodId)) {
      res.status(400).json({ error: 'Emoção inválida.' });
      return;
    }
    const { imageUrl, teacherName } = req.body ?? {};
    if (
      typeof imageUrl !== 'string' ||
      !imageUrl.startsWith('data:image/') ||
      imageUrl.length > 900000
    ) {
      res.status(400).json({ error: 'Envie uma foto válida (até ~700 KB).' });
      return;
    }

    const db = readDb();
    const sticker: MoodSticker = {
      moodId,
      imageUrl,
      teacherName:
        typeof teacherName === 'string' && teacherName.trim()
          ? teacherName.trim().slice(0, 60)
          : undefined,
      updatedByName: req.authUser!.name,
      updatedAt: new Date().toISOString(),
    };
    db.stickers = db.stickers.filter((s) => s.moodId !== moodId);
    db.stickers.push(sticker);
    writeDb(db);
    res.json({ sticker });
  });

  app.delete('/api/stickers/:moodId', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Sem permissão para remover figurinha.' });
      return;
    }
    const moodId = req.params.moodId as MoodId;
    const db = readDb();
    db.stickers = db.stickers.filter((s) => s.moodId !== moodId);
    writeDb(db);
    res.json({ ok: true });
  });

  // --- Clue-style Daily Mood Calendar Routes ---
  app.get('/api/moods', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;

    const myMoods = db.moods
      .filter((m) => m.userId === user.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    let aggregate: SchoolMoodAggregate | null = null;
    if (isStaff(user.role)) {
      const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
      const allowedUserIds = turmaFilter
        ? new Set(db.users.filter((u) => u.turma === turmaFilter).map((u) => u.id))
        : null;

      const scopedMoods = allowedUserIds
        ? db.moods.filter((m) => allowedUserIds.has(m.userId))
        : db.moods;

      const byMood: Record<MoodId, number> = {
        acolhido: 0,
        animado: 0,
        tranquilo: 0,
        focado: 0,
        neutro: 0,
        cansado: 0,
        excluido: 0,
        sobrecarregado: 0,
      };
      const factorCounts = new Map<string, number>();
      const dayMap = new Map<
        string,
        { date: string; total: number; positiveCount: number; attentionCount: number }
      >();

      for (const entry of scopedMoods) {
        byMood[entry.mood] = (byMood[entry.mood] ?? 0) + 1;
        for (const f of entry.factors) {
          factorCounts.set(f, (factorCounts.get(f) ?? 0) + 1);
        }
        const day = dayMap.get(entry.date) ?? {
          date: entry.date,
          total: 0,
          positiveCount: 0,
          attentionCount: 0,
        };
        day.total += 1;
        if (GOOD_MOODS.has(entry.mood)) {
          day.positiveCount += 1;
        }
        if (!GOOD_MOODS.has(entry.mood) && !NEUTRAL_MOODS.has(entry.mood)) {
          day.attentionCount += 1;
        }
        dayMap.set(entry.date, day);
      }

      aggregate = {
        totalEntries: scopedMoods.length,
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

    res.json({ moods: myMoods, aggregate });
  });

  app.post('/api/moods', requireAuth, (req: AuthenticatedRequest, res) => {
    const { date, mood, factors, note } = req.body ?? {};
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Data inválida. Use o formato AAAA-MM-DD.' });
      return;
    }
    if (typeof mood !== 'string' || !VALID_MOODS.has(mood as MoodId)) {
      res.status(400).json({ error: 'Selecione como você se sentiu nesse dia.' });
      return;
    }

    const cleanFactors = Array.isArray(factors)
      ? factors.filter((f): f is string => typeof f === 'string').slice(0, 8)
      : [];
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 500) : '';

    const db = readDb();
    const existingIdx = db.moods.findIndex(
      (m) => m.userId === req.authUser!.id && m.date === date
    );

    const entry: MoodEntry = {
      id: existingIdx >= 0 ? db.moods[existingIdx].id : `mood_${Date.now()}`,
      userId: req.authUser!.id,
      date,
      mood: mood as MoodId,
      factors: cleanFactors,
      note: cleanNote,
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      db.moods[existingIdx] = entry;
    } else {
      db.moods.push(entry);
    }
    writeDb(db);
    res.json({ entry });
  });

  app.delete('/api/moods/:date', requireAuth, (req: AuthenticatedRequest, res) => {
    const date = req.params.date;
    const db = readDb();
    const before = db.moods.length;
    db.moods = db.moods.filter((m) => !(m.userId === req.authUser!.id && m.date === date));
    if (db.moods.length !== before) {
      writeDb(db);
    }
    res.json({ ok: true });
  });

  // --- Smart Inclusive Team Draw Routes ---
  app.get('/api/draws', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestedTurma = typeof req.query.turma === 'string' ? req.query.turma : '';
    const turmaFilter = isStudentOrLeader(req.authUser!.role)
      ? req.authUser!.turma
      : requestedTurma;
    const db = readDb();
    const draws = db.draws
      .filter((d) => !turmaFilter || d.turma === turmaFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ draws });
  });

  app.post('/api/draws/generate', requireAuth, (req: AuthenticatedRequest, res) => {
    const { turma, subject, teamCount, studentIds } = req.body ?? {};
    const requestedTurma =
      typeof turma === 'string' && turma.trim().length > 0
        ? turma.trim()
        : req.authUser!.turma || '2º A';
    const cleanTurma = isStudentOrLeader(req.authUser!.role)
      ? req.authUser!.turma
      : requestedTurma;
    const cleanSubject =
      typeof subject === 'string' && subject.trim().length > 0
        ? subject.trim().slice(0, 60)
        : 'Português';

    const db = readDb();
    let pool = db.users
      .filter((u) => isStudentOrLeader(u.role) && u.turma === cleanTurma)
      .map(toStudentRosterItem);

    if (Array.isArray(studentIds) && studentIds.length > 0) {
      const allowedIds = new Set(studentIds.filter((id): id is string => typeof id === 'string'));
      pool = pool.filter((s) => allowedIds.has(s.id));
    }

    if (pool.length < 2) {
      res.status(400).json({
        error:
          'É necessário ter pelo menos 2 estudantes selecionados nesta turma para sortear equipes.',
      });
      return;
    }

    const parsedCount = Number(teamCount);
    const safeCount = Number.isFinite(parsedCount)
      ? Math.max(1, Math.min(Math.floor(parsedCount), pool.length))
      : Math.max(2, Math.round(pool.length / 4));

    const pastDraws = db.draws.filter((d) => d.turma === cleanTurma);

    const generated = generateInclusiveTeams({
      students: pool,
      pastDraws,
      teamCount: safeCount,
      subject: cleanSubject,
      turma: cleanTurma,
      createdById: req.authUser!.id,
      createdByName: req.authUser!.name,
    });

    res.json({ draw: generated });
  });

  app.post('/api/draws', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({
        error:
          'Somente professores ou gestão podem salvar oficialmente um sorteio no histórico da turma.',
      });
      return;
    }
    const { draw } = req.body ?? {};
    if (!draw || !Array.isArray(draw.teams) || draw.teams.length === 0) {
      res.status(400).json({ error: 'Sorteio inválido.' });
      return;
    }

    const db = readDb();
    const record = {
      ...draw,
      id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdById: req.authUser!.id,
      createdByName: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };
    db.draws.unshift(record);
    writeDb(db);
    res.status(201).json({ draw: record });
  });

  // --- Alerta Vermelho Routes (Privacy-Preserving & Direct to Milka) ---
  app.get('/api/alerts/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Acesso restrito a professores e gestão.' });
      return;
    }
    const db = readDb();
    const user = req.authUser!;
    const turmaSummaries = buildTurmaAlertSummaries(db);
    const myDtTurma = user.dtTurma || (TURMAS.includes(user.turma) ? user.turma : null);
    const myDtSummary = myDtTurma
      ? turmaSummaries.find((t) => t.turma === myDtTurma) || null
      : null;

    res.json({
      turmaSummaries,
      myDtTurma,
      myDtActiveCount: myDtSummary?.activeCount ?? 0,
      myDtTotalCount: myDtSummary?.totalCount ?? 0,
      supportName: db.supportConfig.supportName,
    });
  });

  app.get('/api/alerts', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;

    if (isStudentOrLeader(user.role)) {
      const mine = db.alerts
        .filter((a) => a.reporterId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ alerts: mine });
      return;
    }

    if (user.role === 'teacher') {
      // Professores e Diretores de Turma NÃO recebem nomes nem textos individuais — apenas o aviso da quantidade por turma
      const turmaSummaries = buildTurmaAlertSummaries(db);
      res.json({
        alerts: [],
        turmaSummaries,
        supportName: db.supportConfig.supportName,
      });
      return;
    }

    // Gestão / Rede de Apoio (Milka) visualiza todos os alertas completos
    const all = [...db.alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({
      alerts: all,
      supportConfig: db.supportConfig,
      turmaSummaries: buildTurmaAlertSummaries(db),
    });
  });

  app.post('/api/alerts', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { category, location, incidentDate, description } = req.body ?? {};
    if (typeof category !== 'string' || !VALID_ALERT_CATEGORIES.has(category as AlertCategory)) {
      res.status(400).json({ error: 'Selecione o tipo de situação ocorrida.' });
      return;
    }
    if (typeof location !== 'string' || location.trim().length < 2) {
      res.status(400).json({ error: 'Informe o local onde aconteceu.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 10) {
      res.status(400).json({ error: 'Descreva a situação com pelo menos 10 caracteres.' });
      return;
    }

    const db = readDb();
    const reporter = req.authUser!;
    const seq = String(db.alerts.length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    const nowIso = new Date().toISOString();
    const cleanLocation = location.trim().slice(0, 80);
    const cleanDate =
      typeof incidentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(incidentDate)
        ? incidentDate
        : nowIso.slice(0, 10);
    const cleanDescription = description.trim().slice(0, 1500);
    const directorName =
      resolveDirectorForTurma(db, reporter.turma) || 'Não definido na plataforma';
    const studentCourse = reporter.course || TURMA_COURSES[reporter.turma] || '';

    const formattedSupportMessage = buildMilkaAlertMessage({
      studentName: reporter.name,
      studentEmail: reporter.email,
      turma: reporter.turma,
      course: studentCourse,
      directorName,
      category: category as AlertCategory,
      location: cleanLocation,
      incidentDate: cleanDate,
      description: cleanDescription,
    });

    const targetEmail = db.supportConfig.supportEmail.trim();
    const delivery = await dispatchEmailToSupport({
      to: targetEmail,
      subject: `[Nossos Ritmos · Alerta Vermelho] ${reporter.turma} — ${reporter.name}`,
      text: formattedSupportMessage,
    });

    const alert: RedAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      protocol: `AV-${year}-${seq}`,
      reporterId: reporter.id,
      reporterName: reporter.name,
      reporterEmail: reporter.email,
      reporterTurma: reporter.turma,
      directorName,
      category: category as AlertCategory,
      location: cleanLocation,
      incidentDate: cleanDate,
      description: cleanDescription,
      formattedSupportMessage,
      supportTargetEmail: targetEmail,
      emailDeliveryStatus: delivery.status,
      emailDeliveryNote: delivery.note,
      status: 'recebido',
      managementNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.alerts.unshift(alert);
    writeDb(db);
    res.status(201).json({ alert });
  });

  app.patch('/api/alerts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'management') {
      res.status(403).json({
        error: 'Apenas a Rede de Apoio Escolar e a Gestão podem responder aos alertas.',
      });
      return;
    }
    const { status, managementNote } = req.body ?? {};
    const db = readDb();
    const alert = db.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Relato não encontrado.' });
      return;
    }
    if (typeof status === 'string' && VALID_ALERT_STATUSES.has(status as AlertStatus)) {
      alert.status = status as AlertStatus;
    }
    if (typeof managementNote === 'string') {
      alert.managementNote = managementNote.trim().slice(0, 1000);
    }
    alert.updatedByName = req.authUser!.name;
    alert.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ alert });
  });

  // --- Vite Dev / Production Static Handling ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicativo não compilado.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nossos Ritmos rodando em http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Erro ao iniciar servidor:', err);
  process.exit(1);
});
