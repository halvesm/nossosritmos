import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Compass,
  HeartHandshake,
  Home,
  LogOut,
  Megaphone,
  Plus,
  Send,
  ShieldAlert,
  Shuffle,
  Sparkles,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type {
  DirectorNotice,
  TeacherDayNote,
  UserProfile,
  UserRole,
} from '../types.ts';

export type AppTab =
  | 'inicio'
  | 'meu-dia'
  | 'sorteio'
  | 'diretor-turma'
  | 'perfil'
  | 'ritmo'
  | 'habilidades'
  | 'minha-turma'
  | 'alerta'
  | 'rede-apoio';

interface NavItem {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  isAlert?: boolean;
}

interface NavSections {
  primary: NavItem[];
  secondary: NavItem[];
  mobileBottom: NavItem[];
  mobileSecondary: NavItem[];
}

export function getNavSectionsForRole(role: UserRole): NavSections {
  if (role === 'teacher') {
    const primary: NavItem[] = [
      { id: 'inicio', label: 'Início', shortLabel: 'Início', icon: Home },
      { id: 'meu-dia', label: 'Meu Dia', shortLabel: 'Meu Dia', icon: CalendarPlus },
      { id: 'sorteio', label: 'Sorteio', shortLabel: 'Sorteio', icon: Shuffle },
      {
        id: 'diretor-turma',
        label: 'Diretor de Turma',
        shortLabel: 'Turma DT',
        icon: Compass,
      },
    ];
    const secondary: NavItem[] = [
      {
        id: 'habilidades',
        label: 'Turmas e Habilidades',
        shortLabel: 'Turmas',
        icon: Users,
      },
      {
        id: 'ritmo',
        label: 'Geral dos Alunos',
        shortLabel: 'Geral',
        icon: TrendingUp,
      },
      {
        id: 'alerta',
        label: 'Alertas da Turma',
        shortLabel: 'Alertas',
        icon: ShieldAlert,
        isAlert: true,
      },
      {
        id: 'rede-apoio',
        label: 'Rede de Apoio',
        shortLabel: 'Apoio',
        icon: HeartHandshake,
      },
      { id: 'perfil', label: 'Meu Perfil', shortLabel: 'Perfil', icon: User },
    ];
    return {
      primary,
      secondary,
      mobileBottom: [
        ...primary,
        {
          id: 'habilidades',
          label: 'Turmas',
          shortLabel: 'Turmas',
          icon: Users,
        },
      ],
      mobileSecondary: [
        {
          id: 'ritmo',
          label: 'Geral dos Alunos',
          shortLabel: 'Geral',
          icon: TrendingUp,
        },
        {
          id: 'alerta',
          label: 'Alertas da Turma',
          shortLabel: 'Alertas',
          icon: ShieldAlert,
          isAlert: true,
        },
        {
          id: 'rede-apoio',
          label: 'Rede de Apoio',
          shortLabel: 'Apoio',
          icon: HeartHandshake,
        },
        { id: 'perfil', label: 'Meu Perfil', shortLabel: 'Perfil', icon: User },
      ],
    };
  }

  if (role === 'management') {
    const primary: NavItem[] = [
      {
        id: 'alerta',
        label: 'Alerta Vermelho',
        shortLabel: 'Alertas',
        icon: ShieldAlert,
        isAlert: true,
      },
      {
        id: 'ritmo',
        label: 'Geral da Escola',
        shortLabel: 'Geral',
        icon: TrendingUp,
      },
      {
        id: 'habilidades',
        label: 'Turmas e Alunos',
        shortLabel: 'Turmas',
        icon: Users,
      },
      { id: 'sorteio', label: 'Sorteio', shortLabel: 'Sorteio', icon: Shuffle },
    ];
    const secondary: NavItem[] = [
      {
        id: 'rede-apoio',
        label: 'Servidores e Apoio',
        shortLabel: 'Servidores',
        icon: HeartHandshake,
      },
      { id: 'perfil', label: 'Meu Perfil', shortLabel: 'Perfil', icon: User },
    ];
    return {
      primary,
      secondary,
      mobileBottom: [
        ...primary,
        {
          id: 'rede-apoio',
          label: 'Servidores',
          shortLabel: 'Servidores',
          icon: HeartHandshake,
        },
      ],
      mobileSecondary: [
        { id: 'perfil', label: 'Meu Perfil', shortLabel: 'Perfil', icon: User },
      ],
    };
  }

  // Student
  const primary: NavItem[] = [
    {
      id: 'ritmo',
      label: 'Meu Ritmo',
      shortLabel: 'Ritmo',
      icon: CalendarDays,
    },
    {
      id: 'habilidades',
      label: 'Minhas Habilidades',
      shortLabel: 'Habilidades',
      icon: Sparkles,
    },
    {
      id: 'minha-turma',
      label: 'Minha Turma',
      shortLabel: 'Turma',
      icon: Users,
    },
    { id: 'sorteio', label: 'Sorteio', shortLabel: 'Sorteio', icon: Shuffle },
    {
      id: 'alerta',
      label: 'Alerta Vermelho',
      shortLabel: 'Alerta',
      icon: ShieldAlert,
      isAlert: true,
    },
  ];
  const secondary: NavItem[] = [
    { id: 'perfil', label: 'Meu Perfil', shortLabel: 'Perfil', icon: User },
  ];
  return {
    primary,
    secondary,
    mobileBottom: primary,
    mobileSecondary: [],
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'NR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function UserAvatar({
  name,
  photoUrl,
  sizeClass = 'h-9 w-9',
}: {
  name: string;
  photoUrl?: string;
  sizeClass?: string;
}) {
  const [imgError, setImgError] = useState(false);

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={`Foto de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-[#E8D8D3] object-cover`}
      />
    );
  }

  return (
    <span
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full border border-[#E8D8D3] bg-[#FBF3F4] text-xs font-bold text-[#6B1D2F]`}
    >
      {getInitials(name)}
    </span>
  );
}

interface TopBarProps {
  user: UserProfile;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onLogout: () => void;
  alertBadgeCount?: number;
  refreshSignal?: number;
}

export function TopBar({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  alertBadgeCount = 0,
  refreshSignal = 0,
}: TopBarProps) {
  const sections = getNavSectionsForRole(user.role);
  const homeTab: AppTab =
    user.role === 'teacher'
      ? 'inicio'
      : user.role === 'management'
        ? 'alerta'
        : 'ritmo';

  const roleSummary =
    user.role === 'teacher'
      ? user.dtTurma
        ? `DT ${user.dtTurma}`
        : 'Professor(a)'
      : user.role === 'management'
        ? user.managementRole || 'Gestão Escolar'
        : user.turma;

  const badgeTargetTab: AppTab =
    user.role === 'teacher' ? 'diretor-turma' : 'alerta';

  // --- Notification Bell ("Sininho") state ---
  const [bellOpen, setBellOpen] = useState(false);
  const [bellTab, setBellTab] = useState<'dt' | 'geral'>('dt');
  const [notices, setNotices] = useState<DirectorNotice[]>([]);
  const [teacherNotes, setTeacherNotes] = useState<TeacherDayNote[]>([]);
  const [seenCount, setSeenCount] = useState<number>(0);

  const [showGeneralComposer, setShowGeneralComposer] = useState(false);
  const [generalTitle, setGeneralTitle] = useState('');
  const [generalMessage, setGeneralMessage] = useState('');
  const [postingGeneral, setPostingGeneral] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const bellWrapperRef = useRef<HTMLDivElement | null>(null);
  const seenStorageKey = `nossos_ritmos_bell_seen_${user.id}`;
  const isStaff = user.role === 'teacher' || user.role === 'management';

  const loadNotifications = async () => {
    try {
      const [noticesRes, notesRes] = await Promise.all([
        apiRequest<{ notices: DirectorNotice[] }>('/api/director-notices'),
        user.role === 'student'
          ? apiRequest<{ notes: TeacherDayNote[] }>('/api/teacher-notes')
          : Promise.resolve({ notes: [] as TeacherDayNote[] }),
      ]);
      setNotices(noticesRes.notices);
      setTeacherNotes(notesRes.notes.slice(0, 6));
    } catch {
      // Ignore transient load failures
    }
  };

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(seenStorageKey) || '0');
      setSeenCount(Number.isFinite(saved) ? saved : 0);
    } catch {
      setSeenCount(0);
    }
    loadNotifications();
  }, [user.id, refreshSignal]);

  useEffect(() => {
    if (!bellOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        bellWrapperRef.current &&
        !bellWrapperRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBellOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [bellOpen]);

  const dtNotices = useMemo(
    () =>
      notices.filter(
        (n) => (n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt')) === 'dt'
      ),
    [notices]
  );

  const generalNotices = useMemo(
    () =>
      notices.filter(
        (n) => (n.scope || (n.turma === 'GERAL' ? 'geral' : 'dt')) === 'geral'
      ),
    [notices]
  );

  const totalItemsCount = notices.length + (user.role === 'student' ? teacherNotes.length : 0);
  const unreadCount = Math.max(0, totalItemsCount - seenCount);

  const toggleBell = () => {
    const nextOpen = !bellOpen;
    setBellOpen(nextOpen);
    if (nextOpen) {
      loadNotifications();
      setSeenCount(totalItemsCount);
      try {
        localStorage.setItem(seenStorageKey, String(totalItemsCount));
      } catch {
        // Ignore
      }
    }
  };

  const handlePublishGeneralNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setPostingGeneral(true);
    try {
      const res = await apiRequest<{ notice: DirectorNotice }>(
        '/api/director-notices',
        {
          method: 'POST',
          body: JSON.stringify({
            scope: 'geral',
            kind: 'aviso',
            title: generalTitle,
            message: generalMessage,
          }),
        }
      );
      setNotices((prev) => [res.notice, ...prev]);
      setGeneralTitle('');
      setGeneralMessage('');
      setShowGeneralComposer(false);
    } catch (err) {
      setGeneralError(
        err instanceof Error ? err.message : 'Erro ao publicar aviso geral.'
      );
    } finally {
      setPostingGeneral(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#E8D8D3] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Identity */}
        <button
          type="button"
          onClick={() => onSelectTab(homeTab)}
          className="flex shrink-0 items-center gap-3 text-left whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#6B1D2F]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6B1D2F] font-display text-sm font-bold tracking-tight text-white">
            AN
          </span>
          <span>
            <span className="block font-display text-lg font-bold leading-tight tracking-tight text-[#6B1D2F]">
              Nossos Ritmos
            </span>
            <span className="block text-[11px] font-medium text-[#6E5057]">
              EEEP Adriano Nobre · Itapajé
            </span>
          </span>
        </button>

        {/* Right Controls: Alert Indicator + Notification Bell ("Sininho") + Profile + Sair */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {user.role !== 'student' && alertBadgeCount > 0 && (
            <button
              type="button"
              onClick={() => onSelectTab(badgeTargetTab)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-2.5 py-1.5 text-xs font-semibold text-[#9B1C1C] transition-colors hover:bg-[#FCE7EA] whitespace-nowrap"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums">
                {alertBadgeCount} alerta{alertBadgeCount === 1 ? '' : 's'}
              </span>
            </button>
          )}

          {/* Sininho de Avisos Gerais e do DT */}
          <div ref={bellWrapperRef} className="relative">
            <button
              type="button"
              onClick={toggleBell}
              aria-label="Avisos gerais e do Diretor de Turma"
              aria-expanded={bellOpen}
              className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                bellOpen
                  ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                  : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#6B1D2F] hover:text-[#6B1D2F]'
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-[#6B1D2F] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div
                role="dialog"
                aria-label="Central de avisos"
                className="fixed inset-x-3 top-[68px] z-50 rounded-2xl border border-[#E8D8D3] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[410px]"
              >
                <div className="flex items-center justify-between border-b border-[#F3E9E5] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-[#6B1D2F]" />
                    <span className="font-display text-sm font-bold text-[#2B141A]">
                      Avisos da Escola e do DT
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBellOpen(false)}
                    aria-label="Fechar avisos"
                    className="rounded-lg p-1 text-[#6E5057] hover:bg-[#FBF3F4] hover:text-[#2B141A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Sub-tabs inside Sininho */}
                <div className="grid grid-cols-2 gap-1 border-b border-[#F3E9E5] bg-[#FBF8F6] p-1.5">
                  <button
                    type="button"
                    onClick={() => setBellTab('dt')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      bellTab === 'dt'
                        ? 'bg-white text-[#6B1D2F] shadow-xs'
                        : 'text-[#6E5057] hover:text-[#2B141A]'
                    }`}
                  >
                    Avisos do DT ({dtNotices.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBellTab('geral')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      bellTab === 'geral'
                        ? 'bg-white text-[#6B1D2F] shadow-xs'
                        : 'text-[#6E5057] hover:text-[#2B141A]'
                    }`}
                  >
                    Avisos Gerais ({generalNotices.length})
                  </button>
                </div>

                <div className="max-h-[65vh] overflow-y-auto p-4">
                  {bellTab === 'dt' ? (
                    <div className="space-y-4">
                      {dtNotices.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#6E5057]">
                          Nenhum aviso do Diretor de Turma publicado no momento.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#F3E9E5]">
                          {dtNotices.map((n) => (
                            <article key={n.id} className="py-3 first:pt-0 last:pb-0">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B1D2F]">
                                <span>
                                  {n.kind === 'aviso' ? 'Aviso do DT' : 'Recadinho'} · {n.turma}
                                </span>
                                <span className="tabular-nums font-normal text-[#6E5057]">
                                  {new Date(n.createdAt).toLocaleDateString('pt-BR')}
                                </span>
                              </div>
                              <h3 className="mt-0.5 text-xs font-bold text-[#2B141A]">
                                {n.title}
                              </h3>
                              <p className="mt-1 text-xs leading-relaxed text-[#45272F]">
                                {n.message}
                              </p>
                              <p className="mt-1 text-[11px] text-[#6E5057]">
                                Por {n.teacherName}
                              </p>
                            </article>
                          ))}
                        </div>
                      )}

                      {user.role === 'student' && teacherNotes.length > 0 && (
                        <div className="border-t border-[#E8D8D3] pt-3">
                          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#6B1D2F]">
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Recados das aulas ({user.turma})</span>
                          </div>
                          <div className="space-y-2.5">
                            {teacherNotes.map((tn) => (
                              <article
                                key={tn.id}
                                className="rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] p-2.5"
                              >
                                <p className="text-[11px] text-[#6E5057]">
                                  <strong className="text-[#2B141A]">{tn.subject}</strong> ·{' '}
                                  {tn.teacherName}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-[#45272F]">
                                  {tn.message}
                                </p>
                              </article>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {isStaff && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setShowGeneralComposer((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-1.5 text-xs font-semibold text-[#6B1D2F] hover:bg-[#F5E4E7]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              {showGeneralComposer ? 'Fechar formulário' : 'Novo aviso geral'}
                            </span>
                          </button>
                        </div>
                      )}

                      {isStaff && showGeneralComposer && (
                        <form
                          onSubmit={handlePublishGeneralNotice}
                          className="space-y-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3"
                        >
                          <input
                            type="text"
                            required
                            value={generalTitle}
                            onChange={(e) => setGeneralTitle(e.target.value)}
                            placeholder="Título do aviso para toda a escola..."
                            className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                          />
                          <textarea
                            rows={3}
                            required
                            value={generalMessage}
                            onChange={(e) => setGeneralMessage(e.target.value)}
                            placeholder="Escreva o comunicado geral..."
                            className="w-full rounded-lg border border-[#E8D8D3] bg-white px-3 py-1.5 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                          />
                          {generalError && (
                            <p className="text-[11px] font-medium text-[#8B1E2B]">
                              {generalError}
                            </p>
                          )}
                          <button
                            type="submit"
                            disabled={postingGeneral}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#6B1D2F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#521523]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {postingGeneral ? 'Publicando...' : 'Publicar aviso geral'}
                            </span>
                          </button>
                        </form>
                      )}

                      {generalNotices.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#6E5057]">
                          Nenhum aviso geral publicado no momento.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#F3E9E5]">
                          {generalNotices.map((n) => (
                            <article key={n.id} className="py-3 first:pt-0 last:pb-0">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B1D2F]">
                                <span>Aviso Geral · Toda a Escola</span>
                                <span className="tabular-nums font-normal text-[#6E5057]">
                                  {new Date(n.createdAt).toLocaleDateString('pt-BR')}
                                </span>
                              </div>
                              <h3 className="mt-0.5 text-xs font-bold text-[#2B141A]">
                                {n.title}
                              </h3>
                              <p className="mt-1 text-xs leading-relaxed text-[#45272F]">
                                {n.message}
                              </p>
                              <p className="mt-1 text-[11px] text-[#6E5057]">
                                Por {n.teacherName}
                              </p>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            aria-label="Abrir Meu Perfil"
            className="inline-flex items-center gap-2 rounded-xl border border-transparent p-1 text-right transition-colors hover:border-[#E8D8D3] hover:bg-[#FBF8F6] sm:px-2"
          >
            <div className="hidden text-right sm:block">
              <p className="max-w-[150px] truncate text-xs font-semibold text-[#2B141A]">
                {user.name.split(' ').slice(0, 2).join(' ')}
              </p>
              <p className="max-w-[150px] truncate text-[11px] text-[#6E5057]">
                {roleSummary}
              </p>
            </div>
            <UserAvatar name={user.name} photoUrl={user.photoUrl} sizeClass="h-8 w-8" />
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] transition-colors hover:border-[#6B1D2F] hover:text-[#6B1D2F] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet separated secondary strip */}
      {sections.mobileSecondary.length > 0 && (
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[#F3E9E5] bg-[#FBF8F6] px-4 py-1.5 lg:hidden">
          <span className="text-[11px] font-medium text-[#6E5057] whitespace-nowrap">
            Mais opções:
          </span>
          <div className="flex items-center gap-2">
            {sections.mobileSecondary.map((item) => {
              const active = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                      : 'border-[#E8D8D3] bg-white text-[#5A343E]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}

interface SideNavProps {
  user: UserProfile;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  alertBadgeCount?: number;
}

export function SideNav({
  user,
  activeTab,
  onSelectTab,
  alertBadgeCount = 0,
}: SideNavProps) {
  const sections = getNavSectionsForRole(user.role);

  const renderItem = (item: NavItem) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    const showBadge =
      alertBadgeCount > 0 &&
      ((user.role === 'teacher' && item.id === 'diretor-turma') ||
        (user.role === 'management' && item.id === 'alerta'));

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
          active
            ? item.isAlert
              ? 'border-[#E6B3BA] bg-[#FDF2F4] font-semibold text-[#8B1E2B]'
              : 'border-[#E8D8D3] bg-[#FBF3F4] font-semibold text-[#6B1D2F]'
            : item.isAlert
              ? 'border-transparent text-[#8B1E2B]/85 hover:bg-[#FDF2F4]/70 hover:text-[#8B1E2B]'
              : 'border-transparent text-[#45272F] hover:bg-[#FBF8F6] hover:text-[#2B141A]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {showBadge && (
          <span className="tabular-nums rounded-md bg-[#9B1C1C] px-1.5 py-0.5 text-[11px] font-bold text-white">
            {alertBadgeCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      aria-label="Menu lateral"
      className="hidden w-60 shrink-0 lg:block"
    >
      <div className="sticky top-[84px] space-y-4">
        {/* Primary navigation card */}
        <nav
          aria-label="Navegação principal"
          className="rounded-2xl border border-[#E8D8D3] bg-white p-3"
        >
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8C6D73]">
            Principal
          </p>
          <div className="space-y-1">{sections.primary.map(renderItem)}</div>
        </nav>

        {/* Cleanly separated side section */}
        <nav
          aria-label="Acompanhamento e conta"
          className="rounded-2xl border border-[#E8D8D3] bg-white p-3"
        >
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8C6D73]">
            {user.role === 'student' ? 'Conta' : 'Acompanhamento'}
          </p>
          <div className="space-y-1">{sections.secondary.map(renderItem)}</div>
        </nav>
      </div>
    </aside>
  );
}

interface BottomNavProps {
  user: UserProfile;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  alertBadgeCount?: number;
}

export function BottomNav({
  user,
  activeTab,
  onSelectTab,
  alertBadgeCount = 0,
}: BottomNavProps) {
  const sections = getNavSectionsForRole(user.role);

  return (
    <nav
      aria-label="Barra inferior"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8D8D3] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5">
        {sections.mobileBottom.map((item) => {
          const active = activeTab === item.id;
          const Icon = item.icon;
          const showBadge =
            alertBadgeCount > 0 &&
            ((user.role === 'teacher' && item.id === 'diretor-turma') ||
              (user.role === 'management' && item.id === 'alerta'));

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] transition-colors ${
                active
                  ? item.isAlert
                    ? 'font-bold text-[#9B1C1C]'
                    : 'font-bold text-[#6B1D2F]'
                  : item.isAlert
                    ? 'font-medium text-[#8B1E2B]/75'
                    : 'font-medium text-[#6E5057]'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {showBadge && (
                  <span className="tabular-nums absolute -top-1.5 -right-2.5 rounded-md bg-[#9B1C1C] px-1 text-[9px] font-bold leading-4 text-white">
                    {alertBadgeCount}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
