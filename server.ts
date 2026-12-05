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
  isSupportCoordinatorUser,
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
import { MOODS, TURMAS } from './src/constants/schoolData.ts';
import {
  SUPPORT_DEFAULT_EMAIL,
  SUPPORT_LEAD_NAME,
  findOfficialStaffByName,
} from './src/constants/staff2026.ts';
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
  TeacherDayNote,
  TeamFeedbackRating,
  TurmaAlertSummary,
  TurmaDailyMoodSummary,
  TurmaOverviewItem,
  TurmaRhythmPreview,
  TurmaTeacherItem,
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

function isStudentDomainEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@aluno.ce.gov.br');
}

function sanitizeTeachingTurmas(input: unknown, dtTurma?: string): string[] {
  const list = Array.isArray(input)
    ? input.filter((t): t is string => typeof t === 'string' && TURMAS.includes(t))
    : [];
  const merged = new Set(list);
  if (dtTurma && TURMAS.includes(dtTurma)) {
    merged.add(dtTurma);
  }
  return Array.from(merged);
}

function getTeacherAllowedTurmas(user: StoredUser): string[] {
  if (user.role === 'management') return [...TURMAS];
  if (user.role === 'student') return TURMAS.includes(user.turma) ? [user.turma] : [];
  const set = new Set<string>();
  if (Array.isArray(user.teachingTurmas)) {
    for (const t of user.teachingTurmas) {
      if (TURMAS.includes(t)) set.add(t);
    }
  }
  if (user.dtTurma && TURMAS.includes(user.dtTurma)) {
    set.add(user.dtTurma);
  }
  if (set.size === 0 && TURMAS.includes(user.turma)) {
    set.add(user.turma);
  }
  return Array.from(set);
}

function isNoticeVisibleToUser(
  notice: DirectorNotice,
  user: StoredUser,
  forBell: boolean
): boolean {
  const scope = notice.scope || (notice.turma === 'GERAL' ? 'geral' : 'dt');
  if (scope === 'geral') {
    if (Array.isArray(notice.recipientIds) && notice.recipientIds.length > 0) {
      return notice.recipientIds.includes(user.id);
    }
    return forBell ? notice.teacherId !== user.id : true;
  }

  // DT notification for a specific turma
  if (forBell && notice.teacherId === user.id) {
    return false;
  }
  if (Array.isArray(notice.recipientIds) && notice.recipientIds.length > 0) {
    return notice.recipientIds.includes(user.id);
  }
  const audience: NoticeAudience = notice.targetAudience || 'students';
  if (user.role === 'student') {
    return (audience === 'students' || audience === 'both') && user.turma === notice.turma;
  }
  if (user.role === 'teacher') {
    const allowed = getTeacherAllowedTurmas(user);
    return (audience === 'teachers' || audience === 'both') && allowed.includes(notice.turma);
  }
  return false;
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

  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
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
      teachingTurmas,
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

    const cleanEmail = email.trim().toLowerCase();
    const forcedStudent = isStudentDomainEmail(cleanEmail);
    const cleanRole: UserRole = forcedStudent
      ? 'student'
      : role === 'teacher' || role === 'management'
        ? role
        : 'student';

    if (
      cleanRole === 'management' &&
      (typeof managementRole !== 'string' || managementRole.trim().length < 2)
    ) {
      res.status(400).json({
        error: 'Selecione sua função na gestão.',
      });
      return;
    }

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
    let resolvedDtTurma =
      cleanRole === 'teacher' && typeof dtTurma === 'string' && TURMAS.includes(dtTurma.trim())
        ? dtTurma.trim()
        : undefined;
    let resolvedTeachingTurmas: string[] | undefined = undefined;
    let resolvedSubject =
      typeof subjectSpecialty === 'string' ? subjectSpecialty.trim().slice(0, 60) : undefined;

    if (cleanRole === 'teacher') {
      const matchedStaff =
        db.staffDirectory.find((s) => s.email && s.email.toLowerCase() === cleanEmail) ||
        findOfficialStaffByName(resolvedName);
      const fromInput = sanitizeTeachingTurmas(teachingTurmas, resolvedDtTurma);
      if (fromInput.length > 0) {
        resolvedTeachingTurmas = fromInput;
      } else if (matchedStaff && 'teachingTurmas' in matchedStaff && matchedStaff.teachingTurmas?.length) {
        resolvedTeachingTurmas = sanitizeTeachingTurmas(matchedStaff.teachingTurmas, resolvedDtTurma);
      }
      if (!resolvedTeachingTurmas || resolvedTeachingTurmas.length === 0) {
        resolvedTeachingTurmas = TURMAS.includes(cleanTurma) ? [cleanTurma] : ['2º A'];
      }
      if (!resolvedSubject && matchedStaff) {
        resolvedSubject =
          'subject' in matchedStaff ? matchedStaff.subject : matchedStaff.defaultSubject;
      }
      if (!resolvedDtTurma && matchedStaff) {
        const staffDt =
          ('dtTurma' in matchedStaff ? matchedStaff.dtTurma : undefined) ||
          ('defaultDtTurma' in matchedStaff ? matchedStaff.defaultDtTurma : undefined);
        if (staffDt && TURMAS.includes(staffDt)) {
          resolvedDtTurma = staffDt;
          if (!resolvedTeachingTurmas.includes(staffDt)) {
            resolvedTeachingTurmas.push(staffDt);
          }
        }
      }
      cleanTurma = resolvedDtTurma || resolvedTeachingTurmas[0] || cleanTurma;
    }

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
      dtTurma: resolvedDtTurma,
      teachingTurmas: resolvedTeachingTurmas,
      subjectSpecialty: resolvedSubject,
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
    res
      .status(201)
      .json({ token, user: toPublicUser(newUser, db.supportConfig.supportEmail) });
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
    res.json({ token, user: toPublicUser(user, db.supportConfig.supportEmail) });
  });

  app.post('/api/auth/demo', (req, res) => {
    const { role } = req.body ?? {};
    const db = readDb();
    let targetId = 'stu_anaclara';
    if (role === 'teacher') targetId = 'prof_alberto';
    if (role === 'teacher_dt') targetId = 'prof_horacio';
    if (role === 'management') targetId = 'gestao_milka';
    if (role === 'management_other') targetId = 'gestao_beatriz';

    const validRole: UserRole =
      role === 'teacher' || role === 'teacher_dt'
        ? 'teacher'
        : role === 'management' || role === 'management_other'
          ? 'management'
          : 'student';
    const user =
      db.users.find((u) => u.id === targetId) ||
      db.users.find((u) => u.role === validRole);
    if (!user) {
      res.status(404).json({ error: 'Perfil de demonstração indisponível.' });
      return;
    }
    const token = createAuthToken(user.id);
    res.json({ token, user: toPublicUser(user, db.supportConfig.supportEmail) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    res.json({ user: toPublicUser(req.authUser!, db.supportConfig.supportEmail) });
  });

  function getFirebaseConfig(): { apiKey: string; projectId: string; oAuthClientId: string } {
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return { apiKey: '', projectId: '', oAuthClientId: '' };
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return {
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
        oAuthClientId: typeof parsed.oAuthClientId === 'string' ? parsed.oAuthClientId : '',
      };
    } catch {
      return { apiKey: '', projectId: '', oAuthClientId: '' };
    }
  }

  let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

  async function getFirebasePublicCerts(): Promise<Record<string, string>> {
    if (cachedFirebaseCerts && Date.now() < cachedFirebaseCerts.expiresAt) {
      return cachedFirebaseCerts.certs;
    }
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
    );
    if (!resp.ok) return {};
    const certs = (await resp.json()) as Record<string, string>;
    cachedFirebaseCerts = { certs, expiresAt: Date.now() + 3600_000 };
    return certs;
  }

  async function verifyFirebaseJwtLocally(
    idToken: string,
    projectId: string
  ): Promise<{
    localId: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
  } | null> {
    try {
      const parts = idToken.split('.');
      if (parts.length !== 3) return null;
      const [headerB64, payloadB64, sigB64] = parts;
      const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
        alg?: string;
        kid?: string;
      };
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
        aud?: string;
        iss?: string;
        sub?: string;
        user_id?: string;
        email?: string;
        name?: string;
        picture?: string;
        exp?: number;
      };
      if (header.alg !== 'RS256' || !header.kid) return null;
      if (projectId && payload.aud !== projectId) return null;
      if (projectId && payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
      if (!payload.exp || payload.exp * 1000 < Date.now() - 60_000) return null;
      if (!payload.sub || !payload.email) return null;

      const certs = await getFirebasePublicCerts();
      const cert = certs[header.kid];
      if (!cert) return null;

      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerB64}.${payloadB64}`);
      verifier.end();
      const valid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
      if (!valid) return null;

      return {
        localId: payload.user_id || payload.sub,
        email: payload.email.trim().toLowerCase(),
        displayName: payload.name?.trim(),
        photoUrl: payload.picture?.trim(),
      };
    } catch {
      return null;
    }
  }

  async function verifyGoogleTokenInfo(token: string): Promise<{
    localId: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
  } | null> {
    try {
      const resp = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
      };
      if (!data.sub || !data.email) return null;
      return {
        localId: data.sub,
        email: data.email.trim().toLowerCase(),
        displayName: data.name?.trim(),
        photoUrl: data.picture?.trim(),
      };
    } catch {
      return null;
    }
  }

  async function verifyGoogleAccessToken(accessToken: string): Promise<{
    localId: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
  } | null> {
    try {
      const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
      };
      if (!data.sub || !data.email) return null;
      return {
        localId: data.sub,
        email: data.email.trim().toLowerCase(),
        displayName: data.name?.trim(),
        photoUrl: data.picture?.trim(),
      };
    } catch {
      return null;
    }
  }

  async function verifyGoogleCredentials(
    idToken?: string,
    accessToken?: string
  ): Promise<{
    localId: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
  } | null> {
    const cfg = getFirebaseConfig();

    // 1. Cryptographic local verification of Firebase ID token (immune to API key referrer restrictions)
    if (idToken) {
      const localVerified = await verifyFirebaseJwtLocally(idToken, cfg.projectId);
      if (localVerified) return localVerified;
    }

    // 2. Firebase Identity Toolkit lookup
    if (idToken && cfg.apiKey) {
      try {
        const response = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          }
        );
        if (response.ok) {
          const payload = (await response.json()) as {
            users?: Array<{
              localId?: string;
              email?: string;
              displayName?: string;
              photoUrl?: string;
            }>;
          };
          const account = payload.users?.[0];
          if (account?.localId && account?.email) {
            return {
              localId: account.localId,
              email: account.email.trim().toLowerCase(),
              displayName: account.displayName?.trim(),
              photoUrl: account.photoUrl?.trim(),
            };
          }
        }
      } catch {
        // Continue to next verification path
      }
    }

    // 3. Google OAuth2 ID token (Google Identity Services)
    if (idToken) {
      const gisVerified = await verifyGoogleTokenInfo(idToken);
      if (gisVerified) return gisVerified;
    }

    // 4. Google OAuth2 access token fallback
    if (accessToken) {
      const userinfoVerified = await verifyGoogleAccessToken(accessToken);
      if (userinfoVerified) return userinfoVerified;
    }

    return null;
  }

  app.post('/api/auth/google', async (req, res) => {
    const { idToken, accessToken, onboarding } = req.body ?? {};
    const cleanIdToken = typeof idToken === 'string' && idToken.trim().length >= 20 ? idToken.trim() : undefined;
    const cleanAccessToken =
      typeof accessToken === 'string' && accessToken.trim().length >= 20 ? accessToken.trim() : undefined;

    if (!cleanIdToken && !cleanAccessToken) {
      res.status(400).json({ error: 'Token Google inválido.' });
      return;
    }

    const googleAccount = await verifyGoogleCredentials(cleanIdToken, cleanAccessToken);
    if (!googleAccount) {
      res.status(401).json({
        error: 'Não foi possível validar sua conta Google. Tente entrar novamente.',
      });
      return;
    }

    const db = readDb();
    const forcedStudent = isStudentDomainEmail(googleAccount.email);
    const isMilcaEmail =
      googleAccount.email === SUPPORT_DEFAULT_EMAIL.toLowerCase() ||
      (db.supportConfig.supportEmail &&
        googleAccount.email === db.supportConfig.supportEmail.trim().toLowerCase());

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
      // Enforce student role if account has @aluno.ce.gov.br domain
      if (forcedStudent && existing.role !== 'student') {
        existing.role = 'student';
        existing.dtTurma = undefined;
        existing.teachingTurmas = undefined;
      }
      writeDb(db);
      const token = createAuthToken(existing.id);
      res.json({
        status: 'authenticated',
        token,
        user: toPublicUser(existing, db.supportConfig.supportEmail),
      });
      return;
    }

    if (!onboarding || typeof onboarding !== 'object') {
      const staffMatch = forcedStudent
        ? undefined
        : db.staffDirectory.find(
            (s) => s.email && s.email.toLowerCase() === googleAccount.email
          ) ||
          (googleAccount.displayName
            ? (() => {
                const off = findOfficialStaffByName(googleAccount.displayName);
                return off
                  ? db.staffDirectory.find((s) => s.number === off.number)
                  : undefined;
              })()
            : undefined);
      const enrolledHint = googleAccount.displayName
        ? findEnrolledStudent(googleAccount.displayName)
        : null;

      const suggestedRole: UserRole = forcedStudent
        ? 'student'
        : isMilcaEmail
          ? 'management'
          : staffMatch
            ? staffMatch.role === 'management' || staffMatch.role === 'support'
              ? 'management'
              : 'teacher'
            : 'student';

      res.json({
        status: 'needs_onboarding',
        googleProfile: {
          name: googleAccount.displayName || '',
          email: googleAccount.email,
          photoUrl: googleAccount.photoUrl || '',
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
            googleAccount.displayName ||
            '',
          suggestedSubject: staffMatch?.subject || '',
          suggestedDtTurma: staffMatch?.dtTurma || '',
          suggestedTeachingTurmas: staffMatch?.teachingTurmas || [],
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
      teachingTurmas,
      subjectSpecialty,
    } = onboarding as Record<string, unknown>;

    if (lgpdAccepted !== true) {
      res.status(400).json({
        error: 'É necessário autorizar o uso dos dados conforme a LGPD/LDB para concluir o acesso.',
      });
      return;
    }

    const cleanRole: UserRole = forcedStudent
      ? 'student'
      : isMilcaEmail
        ? 'management'
        : role === 'teacher' || role === 'management'
          ? role
          : 'student';

    if (
      cleanRole === 'management' &&
      !isMilcaEmail &&
      (typeof managementRole !== 'string' || managementRole.trim().length < 2)
    ) {
      res.status(400).json({
        error: 'Selecione sua função na gestão.',
      });
      return;
    }

    const cleanManagementRole =
      cleanRole === 'management'
        ? isMilcaEmail
          ? 'Rede de Apoio'
          : typeof managementRole === 'string'
            ? managementRole.trim().slice(0, 60)
            : 'Gestão Escolar'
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
    let resolvedDtTurma =
      cleanRole === 'teacher' && typeof dtTurma === 'string' && TURMAS.includes(dtTurma.trim())
        ? dtTurma.trim()
        : undefined;
    let resolvedTeachingTurmas: string[] | undefined = undefined;
    let resolvedSubject =
      typeof subjectSpecialty === 'string' ? subjectSpecialty.trim().slice(0, 60) : undefined;

    if (cleanRole === 'teacher') {
      const matchedStaff =
        db.staffDirectory.find((s) => s.email && s.email.toLowerCase() === googleAccount.email) ||
        findOfficialStaffByName(resolvedName);
      const fromInput = sanitizeTeachingTurmas(teachingTurmas, resolvedDtTurma);
      if (fromInput.length > 0) {
        resolvedTeachingTurmas = fromInput;
      } else if (matchedStaff && 'teachingTurmas' in matchedStaff && matchedStaff.teachingTurmas?.length) {
        resolvedTeachingTurmas = sanitizeTeachingTurmas(matchedStaff.teachingTurmas, resolvedDtTurma);
      }
      if (!resolvedTeachingTurmas || resolvedTeachingTurmas.length === 0) {
        resolvedTeachingTurmas = TURMAS.includes(cleanTurma) ? [cleanTurma] : ['2º A'];
      }
      if (!resolvedSubject && matchedStaff) {
        resolvedSubject =
          'subject' in matchedStaff ? matchedStaff.subject : matchedStaff.defaultSubject;
      }
      if (!resolvedDtTurma && matchedStaff) {
        const staffDt =
          ('dtTurma' in matchedStaff ? matchedStaff.dtTurma : undefined) ||
          ('defaultDtTurma' in matchedStaff ? matchedStaff.defaultDtTurma : undefined);
        if (staffDt && TURMAS.includes(staffDt)) {
          resolvedDtTurma = staffDt;
          if (!resolvedTeachingTurmas.includes(staffDt)) {
            resolvedTeachingTurmas.push(staffDt);
          }
        }
      }
      cleanTurma = resolvedDtTurma || resolvedTeachingTurmas[0] || cleanTurma;
    }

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
        // Link Google account to the existing student profile seamlessly if student matches!
        alreadyRegistered.googleUid = googleAccount.localId;
        if (googleAccount.photoUrl) alreadyRegistered.photoUrl = googleAccount.photoUrl;
        if (forcedStudent) alreadyRegistered.email = googleAccount.email;
        writeDb(db);
        const token = createAuthToken(alreadyRegistered.id);
        res.json({
          status: 'authenticated',
          token,
          user: toPublicUser(alreadyRegistered, db.supportConfig.supportEmail),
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
      dtTurma: resolvedDtTurma,
      teachingTurmas: resolvedTeachingTurmas,
      subjectSpecialty: resolvedSubject,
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
    res.status(201).json({
      status: 'authenticated',
      token,
      user: toPublicUser(newUser, db.supportConfig.supportEmail),
    });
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
      teachingTurmas,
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

    if (user.role === 'teacher') {
      if (typeof dtTurma === 'string') {
        user.dtTurma =
          dtTurma.trim() && TURMAS.includes(dtTurma.trim()) ? dtTurma.trim() : undefined;
      }
      if (Array.isArray(teachingTurmas)) {
        const cleaned = sanitizeTeachingTurmas(teachingTurmas, user.dtTurma);
        if (cleaned.length > 0) {
          user.teachingTurmas = cleaned;
        }
      } else if (user.dtTurma) {
        user.teachingTurmas = sanitizeTeachingTurmas(user.teachingTurmas || [], user.dtTurma);
      }
    }
    if (typeof subjectSpecialty === 'string') {
      user.subjectSpecialty = subjectSpecialty.trim().slice(0, 60);
    }
    if (typeof managementRole === 'string' && user.role === 'management') {
      user.managementRole = managementRole.trim().slice(0, 60);
    }

    writeDb(db);
    res.json({ user: toPublicUser(user, db.supportConfig.supportEmail) });
  };

  app.put('/api/profile/skills', requireAuth, updateProfileHandler);
  app.put('/api/profile', requireAuth, updateProfileHandler);

  function getFullTurmaPool(db: ReturnType<typeof readDb>, turma: string): StudentRosterItem[] {
    const registered = db.users
      .filter((u) => isStudentOrLeader(u.role) && u.turma === turma)
      .map(toStudentRosterItem);
    const byNormalizedName = new Set(registered.map((st) => normalizeStudentName(st.name)));
    const merged: StudentRosterItem[] = [...registered];
    for (const e of getEnrolledStudentsByTurma(turma)) {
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
    return merged.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  app.get('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestedTurma = typeof req.query.turma === 'string' ? req.query.turma : '';
    const includeEnrolled = req.query.includeEnrolled === 'true';
    const user = req.authUser!;
    const db = readDb();

    if (isStudentOrLeader(user.role)) {
      const students = db.users
        .filter((u) => isStudentOrLeader(u.role) && u.turma === user.turma)
        .map(toStudentRosterItem)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      res.json({ students });
      return;
    }

    if (user.role === 'teacher') {
      const allowed = getTeacherAllowedTurmas(user);
      if (requestedTurma && !allowed.includes(requestedTurma)) {
        res.status(403).json({ error: 'Você só tem acesso às turmas em que dá aula.' });
        return;
      }
      if (includeEnrolled && requestedTurma) {
        res.json({ students: getFullTurmaPool(db, requestedTurma) });
        return;
      }
      const allowedSet = new Set(requestedTurma ? [requestedTurma] : allowed);
      const students = db.users
        .filter((u) => isStudentOrLeader(u.role) && allowedSet.has(u.turma))
        .map(toStudentRosterItem)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      res.json({ students });
      return;
    }

    if (includeEnrolled && requestedTurma) {
      res.json({ students: getFullTurmaPool(db, requestedTurma) });
      return;
    }

    const students = db.users
      .filter((u) => isStudentOrLeader(u.role) && (!requestedTurma || u.turma === requestedTurma))
      .map(toStudentRosterItem)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    res.json({ students });
  });

  app.post('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { name, turma, skills, customSkills, preference, bio, isLeader } = req.body ?? {};
    const cleanTurma =
      typeof turma === 'string' && turma.trim().length > 0 ? turma.trim().slice(0, 40) : '2º A';

    const canAdd =
      user.role === 'management' || (user.role === 'teacher' && user.dtTurma === cleanTurma);
    if (!canAdd) {
      res.status(403).json({
        error: 'Apenas a Gestão ou o Diretor desta turma pode cadastrar estudantes.',
      });
      return;
    }
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Informe o nome completo do(a) estudante.' });
      return;
    }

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
    const user = req.authUser!;
    const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
    const canView =
      user.role === 'management' ||
      (user.role === 'teacher' && Boolean(user.dtTurma) && (!turmaFilter || turmaFilter === user.dtTurma));
    if (!canView) {
      res.status(403).json({ error: 'Acesso restrito ao Diretor da turma e à Gestão.' });
      return;
    }
    const effectiveTurma = user.role === 'teacher' ? user.dtTurma || '' : turmaFilter;
    const db = readDb();
    const registeredByKey = new Map<string, StoredUser>();
    for (const u of db.users) {
      if (!isStudentOrLeader(u.role)) continue;
      registeredByKey.set(`${u.turma}::${normalizeStudentName(u.name)}`, u);
    }

    const roster: EnrolledRosterStatusItem[] = ENROLLED_STUDENTS_2026.filter(
      (st) => !effectiveTurma || st.turma === effectiveTurma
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
    const user = req.authUser!;
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);
    const allowedTurmas = isStudentOrLeader(user.role)
      ? [user.turma]
      : user.role === 'teacher'
        ? getTeacherAllowedTurmas(user)
        : TURMAS;

    const overview: TurmaOverviewItem[] = allowedTurmas.map((turma) => {
      const members = db.users.filter((u) => u.turma === turma && isStudentOrLeader(u.role));
      const leader = members.find((m) => Boolean(m.isLeader));
      const directorName = resolveDirectorForTurma(db, turma);
      const canSeeAlertCount = isMilca || (user.role === 'teacher' && user.dtTurma === turma);
      const activeAlertsCount = canSeeAlertCount
        ? db.alerts.filter((a) => a.reporterTurma === turma && a.status !== 'resolvido').length
        : 0;

      let rhythmSummary: TurmaRhythmPreview | undefined;
      if (isStaff(user.role)) {
        const memberIds = new Set(members.map((m) => m.id));
        const turmaMoods = db.moods.filter((m) => memberIds.has(m.userId));
        if (turmaMoods.length === 0) {
          rhythmSummary = {
            totalEntries: 0,
            dominantMoodId: null,
            dominantMoodLabel: null,
            dominantMoodPercent: 0,
            polarity: null,
            summaryText: 'Sem registros emocionais',
          };
        } else {
          const counts = new Map<MoodId, number>();
          for (const entry of turmaMoods) {
            counts.set(entry.mood, (counts.get(entry.mood) ?? 0) + 1);
          }
          let topMood = MOODS[0];
          let topCount = 0;
          for (const m of MOODS) {
            const c = counts.get(m.id) ?? 0;
            if (c > topCount) {
              topCount = c;
              topMood = m;
            }
          }
          const pct = Math.round((topCount / turmaMoods.length) * 100);
          rhythmSummary = {
            totalEntries: turmaMoods.length,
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
    res.json({ overview });
  });

  // --- Support Network & Institutional Staff Directory ---
  app.get('/api/support-config', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const isMilca = isSupportCoordinatorUser(req.authUser!, db.supportConfig.supportEmail);
    res.json({
      supportConfig: {
        supportName: db.supportConfig.supportName,
        supportEmail: isMilca ? db.supportConfig.supportEmail || SUPPORT_DEFAULT_EMAIL : '',
      },
      coordinatorName: isMilca ? SUPPORT_LEAD_NAME : 'Coordenação de Acolhimento',
    });
  });

  app.put('/api/support-config', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    if (!isSupportCoordinatorUser(req.authUser!, db.supportConfig.supportEmail)) {
      res.status(403).json({
        error: 'Apenas a Coordenadora da Rede de Apoio (Milca Verônica) pode editar esta configuração.',
      });
      return;
    }
    const { supportName, supportEmail } = req.body ?? {};
    const cleanEmail = typeof supportEmail === 'string' ? supportEmail.trim().toLowerCase() : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      return;
    }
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

  // --- Diretor de Turma: Targeted Notifications & Bell ---
  app.get('/api/director/recipients', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const targetTurma =
      typeof req.query.turma === 'string' && TURMAS.includes(req.query.turma.trim())
        ? req.query.turma.trim()
        : user.dtTurma || '';

    const canAccess =
      user.role === 'management' || (user.role === 'teacher' && user.dtTurma === targetTurma);
    if (!canAccess || !targetTurma) {
      res.status(403).json({ error: 'Acesso restrito ao Diretor desta turma.' });
      return;
    }

    const db = readDb();
    const students = db.users
      .filter((u) => isStudentOrLeader(u.role) && u.turma === targetTurma)
      .map((u) => ({ id: u.id, name: u.name, email: u.email, isLeader: Boolean(u.isLeader) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const teachers: TurmaTeacherItem[] = db.users
      .filter(
        (u) =>
          u.role === 'teacher' &&
          u.id !== user.id &&
          getTeacherAllowedTurmas(u).includes(targetTurma)
      )
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        subject: u.subjectSpecialty || 'Docência',
        dtTurma: u.dtTurma,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    res.json({ turma: targetTurma, students, teachers });
  });

  app.get('/api/notifications/bell', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);

    const notices = db.directorNotices
      .map((n) => ({
        ...n,
        scope: n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt'),
      }))
      .filter((n) => isNoticeVisibleToUser(n, user, true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const redAlerts = isMilca
      ? [...db.alerts]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 20)
      : isStudentOrLeader(user.role)
        ? db.alerts
            .filter(
              (a) =>
                a.reporterId === user.id &&
                (Boolean(a.managementNote?.trim()) ||
                  (Array.isArray(a.messages) &&
                    a.messages.some((m) => m.senderRole === 'support')) ||
                  a.status !== 'recebido')
            )
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .slice(0, 10)
            .map((a) => ({
              ...a,
              supportTargetEmail: '',
              formattedSupportMessage: '',
              emailDeliveryNote: '',
            }))
        : [];

    res.json({ notices, redAlerts });
  });

  app.get('/api/director-notices', requireAuth, (req: AuthenticatedRequest, res) => {
    const turmaFilter = typeof req.query.turma === 'string' ? req.query.turma : '';
    const scopeFilter =
      req.query.scope === 'geral' || req.query.scope === 'dt' ? req.query.scope : '';
    const authoredOnly = req.query.authored === 'true';
    const forBell = req.query.forBell === 'true';
    const db = readDb();
    const user = req.authUser!;

    let notices = db.directorNotices.map((n) => ({
      ...n,
      scope: n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt'),
    }));

    if (authoredOnly && (user.role === 'management' || (user.role === 'teacher' && user.dtTurma))) {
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

    if (scopeFilter) {
      notices = notices.filter((n) => n.scope === scopeFilter);
    }

    notices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ notices });
  });

  app.post('/api/director-notices', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { turma, kind, scope, targetAudience, recipientIds, title, message } = req.body ?? {};
    const cleanScope: 'geral' | 'dt' = scope === 'geral' ? 'geral' : 'dt';

    if (cleanScope === 'geral' && user.role !== 'management') {
      res.status(403).json({
        error: 'Apenas a Gestão pode publicar avisos gerais para toda a escola.',
      });
      return;
    }

    const targetTurma =
      cleanScope === 'geral'
        ? 'GERAL'
        : typeof turma === 'string' && turma.trim()
          ? turma.trim()
          : user.dtTurma;

    if (cleanScope === 'dt') {
      const isAuthorizedDt =
        user.role === 'management' || (user.role === 'teacher' && user.dtTurma === targetTurma);
      if (!isAuthorizedDt || !targetTurma) {
        res.status(403).json({
          error: 'Apenas o Diretor de Turma pode enviar notificações para esta turma.',
        });
        return;
      }
    }

    if (typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ error: 'Informe um título para a notificação.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 4) {
      res.status(400).json({ error: 'Escreva a mensagem.' });
      return;
    }

    const cleanAudience: NoticeAudience =
      targetAudience === 'teachers' || targetAudience === 'both' ? targetAudience : 'students';

    const db = readDb();
    let cleanRecipientIds: string[] | undefined = undefined;
    let cleanRecipientNames: string[] | undefined = undefined;

    if (Array.isArray(recipientIds) && recipientIds.length > 0) {
      const validIds = Array.from(
        new Set(recipientIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
      );
      const matchedUsers = db.users.filter((u) => validIds.includes(u.id));
      if (matchedUsers.length > 0) {
        cleanRecipientIds = matchedUsers.map((u) => u.id);
        cleanRecipientNames = matchedUsers.map((u) => u.name);
      }
    }

    const notice: DirectorNotice = {
      id: `dnotice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      teacherId: user.id,
      teacherName: user.name,
      turma: (targetTurma || 'GERAL').slice(0, 40),
      scope: cleanScope,
      targetAudience: cleanScope === 'dt' ? cleanAudience : undefined,
      recipientIds: cleanRecipientIds,
      recipientNames: cleanRecipientNames,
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
    const user = req.authUser!;
    if (!isStaff(user.role)) {
      res.status(403).json({ error: 'Acesso restrito a professores e gestão.' });
      return;
    }
    const allowedTurmas = getTeacherAllowedTurmas(user);
    const requestedTurma =
      typeof req.query.turma === 'string' && req.query.turma.trim()
        ? req.query.turma.trim()
        : user.dtTurma || allowedTurmas[0] || '2º A';

    if (user.role === 'teacher' && !allowedTurmas.includes(requestedTurma)) {
      res.status(403).json({ error: 'Você só tem acesso às turmas em que dá aula.' });
      return;
    }

    const targetTurma = requestedTurma;
    const monthFilter =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : '';

    const db = readDb();
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);
    const isDt = user.role === 'teacher' && user.dtTurma === targetTurma;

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

    const canSeeAlertCount = isMilca || isDt;
    const turmaAlerts = canSeeAlertCount
      ? db.alerts.filter((a) => a.reporterTurma === targetTurma)
      : [];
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
      const teacherAllowed = user.role === 'teacher' ? getTeacherAllowedTurmas(user) : TURMAS;
      if (turmaFilter && user.role === 'teacher' && !teacherAllowed.includes(turmaFilter)) {
        res.status(403).json({ error: 'Você só tem acesso às turmas em que dá aula.' });
        return;
      }
      const allowedTurmaSet = new Set(turmaFilter ? [turmaFilter] : teacherAllowed);
      const allowedUserIds = new Set(
        db.users
          .filter((u) => isStudentOrLeader(u.role) && allowedTurmaSet.has(u.turma))
          .map((u) => u.id)
      );

      const scopedMoods = db.moods.filter((m) => allowedUserIds.has(m.userId));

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

  // --- Smart Inclusive Team Draw Routes (Teachers ONLY, scoped to teachingTurmas) ---
  app.get('/api/draws', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: 'O sorteio de grupos é exclusivo para professores.' });
      return;
    }
    const allowedTurmas = getTeacherAllowedTurmas(user);
    const requestedTurma = typeof req.query.turma === 'string' ? req.query.turma : '';
    if (requestedTurma && !allowedTurmas.includes(requestedTurma)) {
      res.status(403).json({ error: 'Você só pode sortear grupos nas turmas em que dá aula.' });
      return;
    }
    const allowedSet = new Set(requestedTurma ? [requestedTurma] : allowedTurmas);
    const db = readDb();
    const draws = db.draws
      .filter((d) => allowedSet.has(d.turma) && d.createdById === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ draws });
  });

  app.post('/api/draws/generate', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: 'Apenas professores podem sortear grupos.' });
      return;
    }
    const allowedTurmas = getTeacherAllowedTurmas(user);
    const { turma, subject, teamCount, studentIds } = req.body ?? {};
    const cleanTurma =
      typeof turma === 'string' && turma.trim().length > 0
        ? turma.trim()
        : allowedTurmas[0] || user.turma || '2º A';

    if (!allowedTurmas.includes(cleanTurma)) {
      res.status(403).json({ error: 'Você só pode sortear grupos nas turmas em que dá aula.' });
      return;
    }
    const cleanSubject =
      typeof subject === 'string' && subject.trim().length > 0
        ? subject.trim().slice(0, 60)
        : user.subjectSpecialty || 'Trabalho em grupo';

    const db = readDb();
    let pool = getFullTurmaPool(db, cleanTurma);

    if (Array.isArray(studentIds) && studentIds.length > 0) {
      const allowedIds = new Set(studentIds.filter((id): id is string => typeof id === 'string'));
      pool = pool.filter((s) => allowedIds.has(s.id));
    }

    if (pool.length < 2) {
      res.status(400).json({
        error:
          'É necessário ter pelo menos 2 estudantes selecionados nesta turma para sortear grupos.',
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
      createdById: user.id,
      createdByName: user.name,
    });

    res.json({ draw: generated });
  });

  app.post('/api/draws', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({
        error: 'Apenas professores podem salvar sorteios.',
      });
      return;
    }
    const { draw } = req.body ?? {};
    if (!draw || !Array.isArray(draw.teams) || draw.teams.length === 0) {
      res.status(400).json({ error: 'Sorteio inválido.' });
      return;
    }
    const allowedTurmas = getTeacherAllowedTurmas(user);
    if (typeof draw.turma === 'string' && !allowedTurmas.includes(draw.turma)) {
      res.status(403).json({ error: 'Você só pode salvar sorteios das suas turmas.' });
      return;
    }

    const db = readDb();
    const record = {
      ...draw,
      id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdById: user.id,
      createdByName: user.name,
      createdAt: new Date().toISOString(),
    };
    db.draws.unshift(record);
    writeDb(db);
    res.status(201).json({ draw: record });
  });

  const VALID_TEAM_FEEDBACK = new Set<TeamFeedbackRating>([
    'worked',
    'partial',
    'did_not_work',
  ]);

  app.patch(
    '/api/draws/:drawId/teams/:teamNumber/feedback',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      if (user.role !== 'teacher') {
        res.status(403).json({ error: 'Apenas professores podem avaliar grupos.' });
        return;
      }

      const db = readDb();
      const draw = db.draws.find((d) => d.id === req.params.drawId);
      if (!draw) {
        res.status(404).json({ error: 'Sorteio não encontrado.' });
        return;
      }
      if (draw.createdById !== user.id) {
        res.status(403).json({
          error: 'Você só pode avaliar os grupos dos seus próprios sorteios.',
        });
        return;
      }

      const teamNumber = Number(req.params.teamNumber);
      const team = draw.teams.find((t) => t.teamNumber === teamNumber);
      if (!team) {
        res.status(404).json({ error: 'Grupo não encontrado neste sorteio.' });
        return;
      }

      const { rating, note } = req.body ?? {};
      if (rating === null) {
        delete team.feedback;
      } else if (
        typeof rating === 'string' &&
        VALID_TEAM_FEEDBACK.has(rating as TeamFeedbackRating)
      ) {
        team.feedback = {
          rating: rating as TeamFeedbackRating,
          note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : undefined,
          updatedAt: new Date().toISOString(),
        };
      } else {
        res.status(400).json({ error: 'Avaliação de grupo inválida.' });
        return;
      }

      writeDb(db);
      res.json({ draw });
    }
  );

  // --- Alerta Vermelho Routes (Exclusivo para Coordenadora Milca Verônica) ---
  app.get('/api/alerts/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isStaff(req.authUser!.role)) {
      res.status(403).json({ error: 'Acesso restrito.' });
      return;
    }
    const db = readDb();
    const user = req.authUser!;
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);
    const turmaSummaries = buildTurmaAlertSummaries(db);
    const totalActive = isMilca
      ? db.alerts.filter((a) => a.status !== 'resolvido').length
      : 0;
    const myDtTurma = user.role === 'teacher' && user.dtTurma ? user.dtTurma : null;
    const myDtSummary = myDtTurma
      ? turmaSummaries.find((t) => t.turma === myDtTurma) || null
      : null;

    res.json({
      totalActive,
      turmaSummaries: isMilca ? turmaSummaries : myDtSummary ? [myDtSummary] : [],
      myDtTurma,
      myDtActiveCount: myDtSummary?.activeCount ?? 0,
      myDtTotalCount: myDtSummary?.totalCount ?? 0,
      supportName: db.supportConfig.supportName,
      isSupportCoordinator: isMilca,
    });
  });

  function sanitizeAlertForStudent(alert: RedAlert): RedAlert {
    const hasSupportReply =
      Boolean(alert.managementNote?.trim()) ||
      (Array.isArray(alert.messages) &&
        alert.messages.some((m) => m.senderRole === 'support'));
    return {
      ...alert,
      supportTargetEmail: '',
      formattedSupportMessage: '',
      emailDeliveryNote: hasSupportReply
        ? 'Em acompanhamento direto neste canal pela Rede de Apoio Escolar.'
        : 'Protocolo registrado com sigilo para atendimento da Rede de Apoio Escolar.',
    };
  }

  app.get('/api/alerts/calendar', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);
    const isDt = user.role === 'teacher' && Boolean(user.dtTurma);

    if (!isMilca && !isDt) {
      res.status(403).json({
        error: 'Acesso restrito ao Diretor de Turma e à Rede de Apoio Escolar.',
      });
      return;
    }

    const requestedTurma =
      typeof req.query.turma === 'string' ? req.query.turma.trim() : '';
    if (!isMilca && requestedTurma && requestedTurma !== user.dtTurma) {
      res.status(403).json({
        error: 'Você só pode consultar o calendário da sua própria turma de Diretoria.',
      });
      return;
    }

    const effectiveTurma = isMilca ? requestedTurma : user.dtTurma || '';
    const scopedAlerts = db.alerts.filter(
      (a) => !effectiveTurma || a.reporterTurma === effectiveTurma
    );

    const dayMap = new Map<string, AlertCalendarDay>();
    for (const a of scopedAlerts) {
      const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(a.incidentDate)
        ? a.incidentDate
        : a.createdAt.slice(0, 10);
      const day = dayMap.get(dateKey) ?? {
        date: dateKey,
        count: 0,
        openCount: 0,
        resolvedCount: 0,
        ...(isMilca ? { byTurma: {} } : {}),
      };
      day.count += 1;
      if (a.status === 'resolvido') {
        day.resolvedCount += 1;
      } else {
        day.openCount += 1;
      }
      if (isMilca && day.byTurma) {
        day.byTurma[a.reporterTurma] = (day.byTurma[a.reporterTurma] ?? 0) + 1;
      }
      dayMap.set(dateKey, day);
    }

    const days = Array.from(dayMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    res.json({
      isCoordinator: isMilca,
      turma: effectiveTurma,
      days,
      alerts: isMilca
        ? [...scopedAlerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    });
  });

  app.get('/api/alerts', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;

    if (isStudentOrLeader(user.role)) {
      const mine = db.alerts
        .filter((a) => a.reporterId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(sanitizeAlertForStudent);
      res.json({ alerts: mine });
      return;
    }

    // SOMENTE a Coordenadora Milca Verônica (Rede de Apoio) visualiza os desabafos
    if (isSupportCoordinatorUser(user, db.supportConfig.supportEmail)) {
      const all = [...db.alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({
        alerts: all,
        supportConfig: db.supportConfig,
        turmaSummaries: buildTurmaAlertSummaries(db),
        isSupportCoordinator: true,
      });
      return;
    }

    res.status(403).json({
      error: 'Acesso exclusivo da Coordenadora Milca Verônica (Rede de Apoio).',
    });
  });

  app.post('/api/alerts', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'student') {
      res.status(403).json({ error: 'Apenas estudantes podem enviar Alerta Vermelho.' });
      return;
    }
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
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.alerts.unshift(alert);
    writeDb(db);
    res.status(201).json({ alert: sanitizeAlertForStudent(alert) });
  });

  app.patch('/api/alerts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    if (!isSupportCoordinatorUser(req.authUser!, db.supportConfig.supportEmail)) {
      res.status(403).json({
        error: 'Apenas a Coordenadora Milca Verônica (Rede de Apoio) pode responder aos alertas.',
      });
      return;
    }
    const { status, managementNote } = req.body ?? {};
    const alert = db.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Relato não encontrado.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const previousNote = (alert.managementNote || '').trim();
    if (!Array.isArray(alert.messages)) {
      alert.messages = [];
    }
    if (previousNote && alert.messages.length === 0) {
      alert.messages.push({
        id: `msg_legacy_${alert.id}`,
        senderRole: 'support',
        senderName: 'Rede de Apoio Escolar',
        body: previousNote,
        createdAt: alert.updatedAt || alert.createdAt,
      });
    }
    if (typeof status === 'string' && VALID_ALERT_STATUSES.has(status as AlertStatus)) {
      alert.status = status as AlertStatus;
    }
    if (typeof managementNote === 'string') {
      const cleanNote = managementNote.trim().slice(0, 1000);
      alert.managementNote = cleanNote;
      const lastSupportMsg = [...alert.messages]
        .reverse()
        .find((m) => m.senderRole === 'support');
      if (cleanNote && (!lastSupportMsg || lastSupportMsg.body !== cleanNote)) {
        const msg: AlertMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderRole: 'support',
          senderName: 'Rede de Apoio Escolar',
          body: cleanNote,
          createdAt: nowIso,
        };
        alert.messages.push(msg);
      }
    }
    alert.updatedByName = req.authUser!.name;
    alert.updatedAt = nowIso;
    writeDb(db);
    res.json({ alert });
  });

  app.post('/api/alerts/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const isMilca = isSupportCoordinatorUser(user, db.supportConfig.supportEmail);
    const alert = db.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Protocolo não encontrado.' });
      return;
    }
    const isOwnerStudent = isStudentOrLeader(user.role) && alert.reporterId === user.id;
    if (!isMilca && !isOwnerStudent) {
      res.status(403).json({ error: 'Acesso não autorizado a este protocolo.' });
      return;
    }
    const { body, status } = req.body ?? {};
    if (typeof body !== 'string' || body.trim().length < 2) {
      res.status(400).json({ error: 'Escreva uma mensagem com pelo menos 2 caracteres.' });
      return;
    }
    const cleanBody = body.trim().slice(0, 1000);
    const nowIso = new Date().toISOString();
    if (!Array.isArray(alert.messages)) {
      alert.messages = [];
    }
    if (alert.managementNote?.trim() && alert.messages.length === 0) {
      alert.messages.push({
        id: `msg_legacy_${alert.id}`,
        senderRole: 'support',
        senderName: 'Rede de Apoio Escolar',
        body: alert.managementNote.trim(),
        createdAt: alert.updatedAt || alert.createdAt,
      });
    }
    const msg: AlertMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderRole: isMilca ? 'support' : 'student',
      senderName: isMilca ? 'Rede de Apoio Escolar' : alert.reporterName,
      body: cleanBody,
      createdAt: nowIso,
    };
    alert.messages.push(msg);

    if (isMilca) {
      alert.managementNote = cleanBody;
      alert.updatedByName = user.name;
      if (typeof status === 'string' && VALID_ALERT_STATUSES.has(status as AlertStatus)) {
        alert.status = status as AlertStatus;
      } else if (alert.status === 'recebido') {
        alert.status = 'em_acolhimento';
      }
    }
    alert.updatedAt = nowIso;
    writeDb(db);
    res.status(201).json({
      alert: isMilca ? alert : sanitizeAlertForStudent(alert),
    });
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
