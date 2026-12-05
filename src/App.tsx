/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AmbientBackdrop, resolveBackdropProfile } from './components/AmbientBackdrop.tsx';
import { AuthPortal } from './components/AuthPortal.tsx';
import { BrandLogoMark } from './components/BrandLogo.tsx';
import { ClassDirectorTab } from './components/ClassDirectorTab.tsx';
import { MessagesTab } from './components/MessagesTab.tsx';
import { MoodCalendarTab } from './components/MoodCalendarTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { RedAlertTab } from './components/RedAlertTab.tsx';
import { SkillsRosterTab } from './components/SkillsRosterTab.tsx';
import { SupportDirectoryTab } from './components/SupportDirectoryTab.tsx';
import { TeacherHomeTab } from './components/TeacherHomeTab.tsx';
import { TeamDrawTab } from './components/TeamDrawTab.tsx';
import {
  type AppTab,
  BottomNav,
  SideNav,
  TopBar,
} from './components/TopBar.tsx';
import {
  apiRequest,
  clearAllSessions,
  restoreSessionReady,
  setStoredToken,
} from './lib/api.ts';
import type { UserProfile } from './types.ts';

function defaultTabForUser(user: UserProfile): AppTab {
  if (user.role === 'teacher' || user.role === 'management') return 'inicio';
  return 'ritmo';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('ritmo');
  const [drawTargetTurma, setDrawTargetTurma] = useState<string>('');
  const [alertBadgeCount, setAlertBadgeCount] = useState(0);
  const [bellRefreshSignal, setBellRefreshSignal] = useState(0);

  const refreshAlertBadge = useCallback((currentUser: UserProfile | null) => {
    if (!currentUser || currentUser.role === 'student') {
      setAlertBadgeCount(0);
      return;
    }
    apiRequest<{
      totalActive: number;
      myDtActiveCount: number;
    }>('/api/alerts/summary')
      .then((res) => {
        if (currentUser.isSupportCoordinator) {
          setAlertBadgeCount(res.totalActive || 0);
        } else if (currentUser.role === 'teacher' && currentUser.dtTurma) {
          setAlertBadgeCount(res.myDtActiveCount || 0);
        } else {
          setAlertBadgeCount(0);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    restoreSessionReady()
      .then((hasSession) => {
        if (!hasSession) return null;
        return apiRequest<{ user: UserProfile }>('/api/auth/me');
      })
      .then((res) => {
        if (!active || !res) return;
        setUser(res.user);
        setActiveTab(defaultTabForUser(res.user));
        refreshAlertBadge(res.user);
      })
      .catch(() => {
        setStoredToken(null);
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [refreshAlertBadge]);

  useEffect(() => {
    if (user && user.role !== 'student') {
      refreshAlertBadge(user);
    }
    if (user) {
      setBellRefreshSignal((n) => n + 1);
    }
  }, [user, activeTab, refreshAlertBadge]);

  const handleAuthenticated = (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setActiveTab(defaultTabForUser(loggedInUser));
    refreshAlertBadge(loggedInUser);
  };

  const handleUserUpdated = (updated: UserProfile) => {
    setUser(updated);
    refreshAlertBadge(updated);
    if (activeTab === 'diretor-turma' && !updated.dtTurma) {
      setActiveTab('inicio');
    }
  };

  const handleLogout = () => {
    void clearAllSessions();
    setUser(null);
    setAlertBadgeCount(0);
  };

  if (checkingSession) {
    return (
      <div className="relative isolate flex min-h-screen items-center justify-center text-[#2B141A]">
        <AmbientBackdrop profile="guest" page="loading" />
        <div className="text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <BrandLogoMark className="h-14 w-14" />
          </div>
          <p className="font-brand text-3xl font-bold text-[#6B1D2F]">Nossos Ritmos</p>
          <p className="mt-1 text-xs text-[#6E5057]">EEEP Adriano Nobre · Itapajé</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="relative isolate flex min-h-screen w-full flex-col overflow-x-clip pb-20 text-[#2B141A] lg:pb-0">
      <AmbientBackdrop profile={resolveBackdropProfile(user)} page={activeTab} />
      <TopBar
        user={user}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
        alertBadgeCount={alertBadgeCount}
        refreshSignal={bellRefreshSignal}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-7 px-4 py-6 sm:px-6 lg:py-8">
        <SideNav
          user={user}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          alertBadgeCount={alertBadgeCount}
        />

        <main className="min-w-0 flex-1">
          {activeTab === 'inicio' && user.role !== 'student' && (
            <TeacherHomeTab
              user={user}
              onOpenTeamDraw={(targetTurma) => {
                setDrawTargetTurma(targetTurma);
                setActiveTab('sorteio');
              }}
            />
          )}
          {activeTab === 'diretor-turma' && user.role === 'teacher' && user.dtTurma && (
            <ClassDirectorTab user={user} onUserUpdated={handleUserUpdated} />
          )}
          {activeTab === 'perfil' && (
            <ProfileTab
              user={user}
              onUserUpdated={handleUserUpdated}
              onOpenSupportChannel={() => setActiveTab('rede-apoio')}
            />
          )}
          {activeTab === 'ritmo' && <MoodCalendarTab user={user} />}
          {activeTab === 'habilidades' &&
            (user.role === 'student' || user.role === 'management') && (
              <SkillsRosterTab
                user={user}
                onUserUpdated={handleUserUpdated}
                mode={user.role === 'student' ? 'my-skills' : 'staff-full'}
              />
            )}
          {activeTab === 'minha-turma' && user.role === 'student' && (
            <SkillsRosterTab
              user={user}
              onUserUpdated={handleUserUpdated}
              mode="classmates"
            />
          )}
          {activeTab === 'sorteio' && user.role === 'teacher' && (
            <TeamDrawTab
              user={user}
              initialTurma={drawTargetTurma}
              onDrawShared={() => setBellRefreshSignal((n) => n + 1)}
            />
          )}
          {activeTab === 'mensagens' && (
            <MessagesTab
              user={user}
              onNoticesChanged={() => setBellRefreshSignal((n) => n + 1)}
              onOpenSupport={() => setActiveTab('rede-apoio')}
            />
          )}
          {activeTab === 'alerta' && Boolean(user.isSupportCoordinator) && (
            <RedAlertTab user={user} />
          )}
          {(activeTab === 'rede-apoio' || activeTab === 'alerta') &&
            user.role === 'student' && (
              <SupportDirectoryTab
                user={user}
                onOpenProfile={() => setActiveTab('perfil')}
              />
            )}
        </main>
      </div>

      <footer className="w-full border-t border-[#E8D8D3] bg-white/80">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-[#6E5057] sm:flex-row sm:items-center sm:px-6">
          <span>
            <strong className="font-semibold text-[#6B1D2F]">Nossos Ritmos</strong> ·
            EEEP Adriano Nobre · Itapajé — CE
          </span>
        </div>
      </footer>

      <BottomNav
        user={user}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        alertBadgeCount={alertBadgeCount}
      />
    </div>
  );
}
