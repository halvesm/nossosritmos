import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Compass,
  HeartHandshake,
  LayoutGrid,
  LogOut,
  MessageSquare,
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
import type { DirectorNotice, RedAlert, UserProfile } from '../types.ts';
import { BrandLogoMark } from './BrandLogo.tsx';

export type AppTab =
  | 'inicio'
  | 'sorteio'
  | 'diretor-turma'
  | 'mensagens'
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
}

export function getNavSectionsForUser(user: UserProfile): NavSections {
  if (user.role === 'teacher') {
    const isDt = Boolean(user.dtTurma);
    const primary: NavItem[] = [
      { id: 'inicio', label: 'Visão Geral', shortLabel: 'Visão Geral', icon: LayoutGrid },
      ...(isDt
        ? [
            {
              id: 'diretor-turma' as AppTab,
              label: `Turma DT (${user.dtTurma})`,
              shortLabel: 'Turma DT',
              icon: Compass,
            },
          ]
        : []),
      {
        id: 'ritmo',
        label: 'Ritmos',
        shortLabel: 'Ritmos',
        icon: TrendingUp,
      },
      { id: 'sorteio', label: 'Sorteio', shortLabel: 'Sorteio', icon: Shuffle },
      { id: 'mensagens', label: 'Mensagens', shortLabel: 'Mensagens', icon: MessageSquare },
    ];
    const secondary: NavItem[] = [
      { id: 'perfil', label: 'Perfil', shortLabel: 'Perfil', icon: User },
    ];
    return {
      primary,
      secondary,
      mobileBottom: primary.length >= 5 ? primary : [...primary, ...secondary],
    };
  }

  if (user.role === 'management') {
    const isMilca = Boolean(user.isSupportCoordinator);
    const primary: NavItem[] = [
      { id: 'inicio', label: 'Visão Geral', shortLabel: 'Visão Geral', icon: LayoutGrid },
      ...(isMilca
        ? [
            {
              id: 'alerta' as AppTab,
              label: 'Rede de Apoio',
              shortLabel: 'Apoio',
              icon: HeartHandshake,
              isAlert: true,
            },
          ]
        : []),
      {
        id: 'ritmo',
        label: 'Ritmos',
        shortLabel: 'Ritmos',
        icon: TrendingUp,
      },
      {
        id: 'habilidades',
        label: 'Turmas',
        shortLabel: 'Turmas',
        icon: Users,
      },
      {
        id: 'mensagens',
        label: 'Mensagens',
        shortLabel: 'Mensagens',
        icon: MessageSquare,
      },
    ];
    const secondary: NavItem[] = [
      { id: 'perfil', label: 'Perfil', shortLabel: 'Perfil', icon: User },
    ];
    return {
      primary,
      secondary,
      mobileBottom: primary.length >= 5 ? primary : [...primary, ...secondary],
    };
  }

  // Student — Mensagens (somente recebimento) + Rede de Apoio unificada
  const primary: NavItem[] = [
    {
      id: 'ritmo',
      label: 'Meu Ritmo',
      shortLabel: 'Ritmo',
      icon: CalendarDays,
    },
    {
      id: 'habilidades',
      label: 'Habilidades',
      shortLabel: 'Habilidades',
      icon: Sparkles,
    },
    {
      id: 'minha-turma',
      label: 'Minha Turma',
      shortLabel: 'Turma',
      icon: Users,
    },
    {
      id: 'mensagens',
      label: 'Mensagens',
      shortLabel: 'Mensagens',
      icon: MessageSquare,
    },
    {
      id: 'rede-apoio',
      label: 'Rede de Apoio',
      shortLabel: 'Apoio',
      icon: HeartHandshake,
      isAlert: true,
    },
  ];
  const secondary: NavItem[] = [
    { id: 'perfil', label: 'Perfil', shortLabel: 'Perfil', icon: User },
  ];
  return {
    primary,
    secondary,
    mobileBottom: primary,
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
  sizeClass = 'h-8 w-8',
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
  const homeTab: AppTab = user.role === 'student' ? 'ritmo' : 'inicio';

  const roleSummary =
    user.role === 'teacher'
      ? user.dtTurma
        ? `DT ${user.dtTurma}`
        : 'Professor(a)'
      : user.role === 'management'
        ? user.managementRole || 'Gestão'
        : user.turma;

  const isMilca = Boolean(user.isSupportCoordinator);

  // Notification Bell ("Sininho") — shows ONLY notifications targeted to this user
  const [bellOpen, setBellOpen] = useState(false);
  const [notices, setNotices] = useState<DirectorNotice[]>([]);
  const [redAlerts, setRedAlerts] = useState<RedAlert[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());

  const [showGeneralComposer, setShowGeneralComposer] = useState(false);
  const [generalTitle, setGeneralTitle] = useState('');
  const [generalMessage, setGeneralMessage] = useState('');
  const [postingGeneral, setPostingGeneral] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const bellWrapperRef = useRef<HTMLDivElement | null>(null);
  const seenStorageKey = `nr_bell_seen_ids_${user.id}`;

  const loadNotifications = async () => {
    try {
      const res = await apiRequest<{
        notices: DirectorNotice[];
        redAlerts: RedAlert[];
      }>('/api/notifications/bell');
      setNotices(res.notices || []);
      setRedAlerts(res.redAlerts || []);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(seenStorageKey);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      setSeenIds(new Set(Array.isArray(parsed) ? parsed : []));
    } catch {
      setSeenIds(new Set());
    }
    loadNotifications();
  }, [user.id, refreshSignal]);

  useEffect(() => {
    if (!bellOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (bellWrapperRef.current && !bellWrapperRef.current.contains(event.target as Node)) {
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

  const allNotificationIds = useMemo(
    () => [
      ...notices.map((n) => n.id),
      ...redAlerts.filter((a) => a.status !== 'resolvido').map((a) => `alert_${a.id}`),
    ],
    [notices, redAlerts]
  );

  const unreadCount = useMemo(
    () => allNotificationIds.filter((id) => !seenIds.has(id)).length,
    [allNotificationIds, seenIds]
  );

  const toggleBell = () => {
    const nextOpen = !bellOpen;
    setBellOpen(nextOpen);
    if (nextOpen) {
      loadNotifications();
      const nextSeen = new Set([...seenIds, ...allNotificationIds]);
      setSeenIds(nextSeen);
      try {
        localStorage.setItem(seenStorageKey, JSON.stringify(Array.from(nextSeen).slice(-200)));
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
      await apiRequest<{ notice: DirectorNotice }>('/api/director-notices', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'geral',
          kind: 'aviso',
          title: generalTitle,
          message: generalMessage,
        }),
      });
      setGeneralTitle('');
      setGeneralMessage('');
      setShowGeneralComposer(false);
      loadNotifications();
    } catch (err) {
      setGeneralError(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setPostingGeneral(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#E8D8D3] bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl flex-nowrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab(homeTab)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-[#6B1D2F] sm:flex-initial sm:gap-3"
        >
          <BrandLogoMark className="h-8 w-8 sm:h-10 sm:w-10" />
          <span className="min-w-0">
            <span className="block truncate font-brand text-[15px] font-bold leading-tight tracking-tight text-[#6B1D2F] sm:text-lg">
              Nossos Ritmos
            </span>
            <span className="block truncate text-[10px] font-medium text-[#6E5057] sm:text-[11px]">
              EEEP Adriano Nobre
            </span>
          </span>
        </button>

        {/* Right controls — sempre visíveis em uma única linha */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2.5">
          {user.role === 'student' && (
            <button
              type="button"
              onClick={() => onSelectTab('rede-apoio')}
              className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors sm:inline-flex whitespace-nowrap ${
                activeTab === 'rede-apoio'
                  ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                  : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#6B1D2F] hover:text-[#6B1D2F]'
              }`}
            >
              <HeartHandshake className="h-3.5 w-3.5" />
              <span>Rede de Apoio</span>
            </button>
          )}

          {isMilca && alertBadgeCount > 0 && (
            <button
              type="button"
              onClick={() => onSelectTab('alerta')}
              aria-label={`${alertBadgeCount} alerta${alertBadgeCount === 1 ? '' : 's'}`}
              title={`${alertBadgeCount} alerta${alertBadgeCount === 1 ? '' : 's'}`}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-2 text-xs font-semibold text-[#9B1C1C] transition-colors hover:bg-[#FCE7EA] whitespace-nowrap sm:h-9 sm:gap-1.5 sm:px-2.5"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums">
                {alertBadgeCount}
                <span className="hidden sm:inline">
                  {' '}
                  alerta{alertBadgeCount === 1 ? '' : 's'}
                </span>
              </span>
            </button>
          )}

          {/* Sininho de Notificações */}
          <div ref={bellWrapperRef} className="relative shrink-0">
            <button
              type="button"
              onClick={toggleBell}
              aria-label="Notificações"
              aria-expanded={bellOpen}
              className={`relative flex h-8 w-8 items-center justify-center rounded-xl border transition-colors sm:h-9 sm:w-9 ${
                bellOpen
                  ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#6B1D2F]'
                  : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#6B1D2F] hover:text-[#6B1D2F]'
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-[#9B1C1C] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div
                role="dialog"
                aria-label="Notificações"
                className="fixed inset-x-3 top-[64px] z-50 rounded-2xl border border-[#E8D8D3] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[380px]"
              >
                <div className="flex items-center justify-between border-b border-[#F3E9E5] px-4 py-3">
                  <span className="font-display text-sm font-bold text-[#2B141A]">
                    Notificações
                  </span>
                  <div className="flex items-center gap-1.5">
                    {user.role === 'management' && (
                      <button
                        type="button"
                        onClick={() => setShowGeneralComposer((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E8D8D3] px-2 py-1 text-[11px] font-semibold text-[#6B1D2F] hover:bg-[#FBF3F4]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Aviso geral</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setBellOpen(false)}
                      aria-label="Fechar"
                      className="rounded-lg p-1 text-[#6E5057] hover:bg-[#FBF3F4]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[65vh] overflow-y-auto p-4 space-y-3">
                  {user.role === 'management' && showGeneralComposer && (
                    <form
                      onSubmit={handlePublishGeneralNotice}
                      className="space-y-2 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3"
                    >
                      <input
                        type="text"
                        required
                        value={generalTitle}
                        onChange={(e) => setGeneralTitle(e.target.value)}
                        placeholder="Título do aviso geral"
                        className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1.5 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        required
                        value={generalMessage}
                        onChange={(e) => setGeneralMessage(e.target.value)}
                        placeholder="Mensagem..."
                        className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1.5 text-xs text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
                      />
                      {generalError && (
                        <p className="text-[11px] text-[#8B1E2B]">{generalError}</p>
                      )}
                      <button
                        type="submit"
                        disabled={postingGeneral}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#6B1D2F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#521523]"
                      >
                        <Send className="h-3 w-3" />
                        <span>{postingGeneral ? 'Enviando...' : 'Publicar'}</span>
                      </button>
                    </form>
                  )}

                  {/* Red Alert notifications (Milca OR Student protocol updates) */}
                  {(isMilca || user.role === 'student') && redAlerts.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9B1C1C]">
                        {isMilca ? 'Alertas Vermelhos' : 'Retornos · Alerta Vermelho'}
                      </p>
                      {redAlerts.slice(0, 6).map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            onSelectTab(isMilca ? 'alerta' : 'perfil');
                          }}
                          className="w-full rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] p-2.5 text-left transition-colors hover:bg-[#FCE7EA]"
                        >
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#9B1C1C]">
                            <span>
                              {isMilca
                                ? `${alert.protocol} · ${alert.reporterTurma}`
                                : `${alert.protocol} · Retorno da Rede de Apoio`}
                            </span>
                            <span className="tabular-nums font-normal text-[#6E5057]">
                              {new Date(alert.updatedAt || alert.createdAt).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-bold text-[#2B141A]">
                            {isMilca ? alert.reporterName : alert.location}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-[#45272F]">
                            {isMilca
                              ? alert.description
                              : alert.managementNote || 'Protocolo atualizado no seu histórico.'}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Targeted notices */}
                  {notices.length > 0 ? (
                    <div className="divide-y divide-[#F3E9E5]">
                      {notices.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            onSelectTab('mensagens');
                          }}
                          className="w-full py-2.5 text-left transition-colors hover:bg-[#FBF8F6] first:pt-0 last:pb-0"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B1D2F]">
                            <span>
                              {n.scope === 'geral'
                                ? 'Geral'
                                : n.scope === 'group'
                                  ? `Grupo · ${n.groupMeta?.subject || n.turma}`
                                  : n.scope === 'teacher'
                                    ? `Professor · ${n.turma}`
                                    : `DT · ${n.turma}`}
                            </span>
                            <span className="tabular-nums font-normal text-[#6E5057]">
                              {new Date(n.createdAt).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <h3 className="mt-0.5 text-xs font-bold text-[#2B141A]">{n.title}</h3>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#45272F]">
                            {n.message}
                          </p>
                          <p className="mt-1 text-[11px] text-[#6E5057]">{n.teacherName}</p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    ((!isMilca && user.role !== 'student') || redAlerts.length === 0) && (
                      <p className="py-6 text-center text-xs text-[#6E5057]">
                        Nenhuma notificação no momento.
                      </p>
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            aria-label="Perfil"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-transparent p-0.5 text-right transition-colors hover:border-[#E8D8D3] hover:bg-[#FBF8F6] md:px-2 md:py-1"
          >
            <div className="hidden text-right md:block">
              <p className="max-w-[140px] truncate text-xs font-semibold text-[#2B141A]">
                {user.name.split(' ').slice(0, 2).join(' ')}
              </p>
              <p className="max-w-[140px] truncate text-[11px] text-[#6E5057]">
                {roleSummary}
              </p>
            </div>
            <UserAvatar name={user.name} photoUrl={user.photoUrl} sizeClass="h-8 w-8" />
          </button>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Sair"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] text-xs font-semibold text-[#2B141A] transition-colors hover:border-[#6B1D2F] hover:text-[#6B1D2F] whitespace-nowrap sm:h-9 sm:w-auto sm:px-3"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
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
  const sections = getNavSectionsForUser(user);

  const renderItem = (item: NavItem) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    const showBadge =
      alertBadgeCount > 0 &&
      ((user.role === 'teacher' && item.id === 'diretor-turma') ||
        (Boolean(user.isSupportCoordinator) && item.id === 'alerta'));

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
    <aside aria-label="Menu lateral" className="hidden w-56 shrink-0 lg:block">
      <div className="sticky top-[80px] space-y-3">
        <nav className="rounded-2xl border border-[#E8D8D3] bg-white/92 p-2.5 backdrop-blur-xs">
          <div className="space-y-1">{sections.primary.map(renderItem)}</div>
          <div className="mt-2 border-t border-[#F3E9E5] pt-2 space-y-1">
            {sections.secondary.map(renderItem)}
          </div>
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
  const sections = getNavSectionsForUser(user);
  const colsClass =
    sections.mobileBottom.length <= 4
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <nav
      aria-label="Barra inferior"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8D8D3] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className={`mx-auto grid max-w-2xl ${colsClass}`}>
        {sections.mobileBottom.map((item) => {
          const active = activeTab === item.id;
          const Icon = item.icon;
          const showBadge =
            alertBadgeCount > 0 &&
            ((user.role === 'teacher' && item.id === 'diretor-turma') ||
              (Boolean(user.isSupportCoordinator) && item.id === 'alerta'));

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
