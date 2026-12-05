export type UserRole = 'student' | 'teacher' | 'management';

export type SkillId =
  | 'oratoria'
  | 'roteiro'
  | 'design'
  | 'logica'
  | 'organizacao'
  | 'tecnologia'
  | 'pesquisa'
  | 'mediacao'
  | 'edicao_video'
  | 'lideranca'
  | 'fotografia'
  | 'teatro_expressao'
  | 'experimentacao'
  | 'idiomas';

export type CollaborationPreference = 'apresentacao' | 'bastidores' | 'equilibrado';

export type MoodId =
  | 'acolhido'
  | 'animado'
  | 'tranquilo'
  | 'focado'
  | 'neutro'
  | 'cansado'
  | 'excluido'
  | 'sobrecarregado';

export type AlertStatus = 'recebido' | 'em_acolhimento' | 'resolvido';

export type AlertCategory =
  | 'racismo'
  | 'lgbtfobia'
  | 'machismo'
  | 'capacitismo'
  | 'exclusao_bullying'
  | 'socioeconomico'
  | 'outro';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isLeader?: boolean;
  isSupportCoordinator?: boolean;
  managementRole?: string;
  lgpdAcceptedAt?: string;
  turma: string;
  course?: string;
  dtTurma?: string;
  teachingTurmas?: string[];
  subjectSpecialty?: string;
  skills: SkillId[];
  customSkills?: string[];
  preference: CollaborationPreference;
  bio: string;
  photoUrl?: string;
  googleUid?: string;
  createdAt: string;
}

export interface StudentRosterItem {
  id: string;
  name: string;
  role: UserRole;
  isLeader?: boolean;
  turma: string;
  course?: string;
  skills: SkillId[];
  customSkills?: string[];
  preference: CollaborationPreference;
  bio: string;
  photoUrl?: string;
}

export interface EnrolledRosterStatusItem {
  number: number;
  name: string;
  turma: string;
  course: string;
  registered: boolean;
  isLeader: boolean;
}

export interface StaffDirectoryEntry {
  id: string;
  number: number;
  name: string;
  email: string;
  role: 'teacher' | 'support' | 'management';
  subject: string;
  dtTurma: string;
  teachingTurmas?: string[];
  isSupportLead?: boolean;
}

export interface SupportConfig {
  supportName: string;
  supportEmail: string;
}

export interface MoodEntry {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mood: MoodId;
  factors: string[];
  note: string;
  updatedAt: string;
}

export interface MoodSticker {
  moodId: MoodId;
  imageUrl: string;
  teacherName?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface SchoolMoodAggregate {
  totalEntries: number;
  byMood: Record<MoodId, number>;
  recentDays: {
    date: string;
    total: number;
    positiveCount: number;
    attentionCount: number;
  }[];
  topFactors: { factor: string; count: number }[];
}

export interface TeacherDayNote {
  id: string;
  teacherId: string;
  teacherName: string;
  turma: string;
  date: string; // YYYY-MM-DD
  subject: string;
  message: string;
  createdAt: string;
}

export type NoticeAudience = 'students' | 'teachers' | 'dt' | 'both';

export interface NoticeGroupMeta {
  drawId?: string;
  subject: string;
  turma: string;
  teamNumber: number;
  teamName: string;
  memberNames: string[];
}

export interface DirectorNotice {
  id: string;
  teacherId: string;
  teacherName: string;
  senderRole?: UserRole;
  senderSubject?: string;
  turma: string;
  scope?: 'geral' | 'dt' | 'teacher' | 'group';
  targetAudience?: NoticeAudience;
  recipientIds?: string[];
  recipientNames?: string[];
  publicTurmaKey?: string;
  groupMeta?: NoticeGroupMeta;
  kind: 'aviso' | 'recado';
  title: string;
  message: string;
  createdAt: string;
}

export interface TurmaTeacherItem {
  id: string;
  name: string;
  email: string;
  subject: string;
  dtTurma?: string;
}

export interface TurmaDailyMoodSummary {
  date: string;
  totalCount: number;
  goodCount: number;
  neutralCount: number;
  badCount: number;
}

export interface TurmaRhythmPreview {
  totalEntries: number;
  dominantMoodId: MoodId | null;
  dominantMoodLabel: string | null;
  dominantMoodPercent: number;
  polarity: 'good' | 'neutral' | 'bad' | null;
  summaryText: string;
}

export interface TurmaOverviewItem {
  turma: string;
  course: string;
  enrolledCount: number;
  studentCount: number;
  leaderName: string | null;
  directorName: string | null;
  activeAlertsCount: number;
  rhythmSummary?: TurmaRhythmPreview;
}

export interface TurmaAlertSummary {
  turma: string;
  course: string;
  directorName: string | null;
  activeCount: number;
  totalCount: number;
}

export type TeamFeedbackRating = 'worked' | 'partial' | 'did_not_work';

export interface TeamFeedback {
  rating: TeamFeedbackRating;
  note?: string;
  updatedAt: string;
}

export interface DrawnTeam {
  teamNumber: number;
  teamName: string;
  members: StudentRosterItem[];
  coveredSkills: SkillId[];
  complementaryPairsNote: string;
  feedback?: TeamFeedback;
  sharedAt?: string;
}

export interface TeamDraw {
  id: string;
  turma: string;
  subject: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  teams: DrawnTeam[];
  metrics: {
    totalStudents: number;
    teamCount: number;
    newPairingsPercent: number;
    avgSkillCoverage: number;
    totalSkillsPossible: number;
  };
}

export interface AlertMessage {
  id: string;
  senderRole: 'student' | 'support';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface AlertCalendarDay {
  date: string;
  count: number;
  openCount: number;
  resolvedCount: number;
  byTurma?: Record<string, number>;
}

export interface RedAlert {
  id: string;
  protocol: string;
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  reporterTurma: string;
  directorName: string;
  category: AlertCategory;
  location: string;
  incidentDate: string;
  description: string;
  formattedSupportMessage: string;
  supportTargetEmail: string;
  emailDeliveryStatus: 'sent' | 'queued_no_smtp' | 'awaiting_email';
  emailDeliveryNote?: string;
  status: AlertStatus;
  managementNote: string;
  messages?: AlertMessage[];
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}
