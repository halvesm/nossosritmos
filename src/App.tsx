/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AuthPortal } from './components/AuthPortal.tsx';
import { ClassDirectorTab } from './components/ClassDirectorTab.tsx';
import { MoodCalendarTab } from './components/MoodCalendarTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { RedAlertTab } from './components/RedAlertTab.tsx';
import { SkillsRosterTab } from './components/SkillsRosterTab.tsx';
import { SupportDirectoryTab } from './components/SupportDirectoryTab.tsx';
import { TeacherHomeTab } from './components/TeacherHomeTab.tsx';
import { TeacherMyDayTab } from './components/TeacherMyDayTab.tsx';
import { TeamDrawTab } from './components/TeamDrawTab.tsx';
import {
  type AppTab,
  BottomNav,
  SideNav,
  TopBar,
} from './components/TopBar.tsx';
import { apiRequest, getStoredToken, setStoredToken } from './lib/api.ts';
import { signOutGoogleAccount } from './lib/firebaseAuth.ts';
import type { UserProfile } from './types.ts';

function defaultTabForRole(role: UserProfile['role']): AppTab {
  if (role === 'teacher') return 'inicio';
  if (role === 'management') return 'alerta';
  return 'ritmo';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('ritmo');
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
        if (currentUser.role === 'management') {
          setAlertBadgeCount(res.totalActive || 0);
        } else {
          setAlertBadgeCount(res.myDtActiveCount || 0);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }
    apiRequest<{ user: UserProfile }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        setActiveTab(defaultTabForRole(res.user.role));
        refreshAlertBadge(res.user);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => {
        setCheckingSession(false);
      });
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
    setActiveTab(defaultTabForRole(loggedInUser.role));
    refreshAlertBadge(loggedInUser);
  };

  const handleUserUpdated = (updated: UserProfile) => {
    setUser(updated);
    refreshAlertBadge(updated);
  };

  const handleLogout = () => {
    setStoredToken(null);
    void signOutGoogleAccount();
    setUser(null);
    setAlertBadgeCount(0);
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6EFEA] text-[#2B141A]">
        <div className="text-center">
          <p className="font-display text-3xl font-bold text-[#6B1D2F]">
            Nossos Ritmos
          </p>
          <p className="mt-1 text-xs text-[#6E5057]">EEEP Adriano Nobre · Itapajé</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6EFEA] pb-20 text-[#2B141A] lg:pb-0">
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
          {activeTab === 'inicio' && (
            <TeacherHomeTab user={user} onNavigate={setActiveTab} />
          )}
          {activeTab === 'meu-dia' && <TeacherMyDayTab user={user} />}
          {activeTab === 'diretor-turma' && (
            <ClassDirectorTab user={user} onUserUpdated={handleUserUpdated} />
          )}
          {activeTab === 'perfil' && (
            <ProfileTab user={user} onUserUpdated={handleUserUpdated} />
          )}
          {activeTab === 'ritmo' && <MoodCalendarTab user={user} />}
          {activeTab === 'habilidades' && (
            <SkillsRosterTab
              user={user}
              onUserUpdated={handleUserUpdated}
              mode={user.role === 'student' ? 'my-skills' : 'staff-full'}
            />
          )}
          {activeTab === 'minha-turma' && (
            <SkillsRosterTab
              user={user}
              onUserUpdated={handleUserUpdated}
              mode="classmates"
            />
          )}
          {activeTab === 'sorteio' && <TeamDrawTab user={user} />}
          {activeTab === 'alerta' && <RedAlertTab user={user} />}
          {activeTab === 'rede-apoio' && <SupportDirectoryTab user={user} />}
        </main>
      </div>

      <footer className="border-t border-[#E8D8D3] bg-white/80">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-[#6E5057] sm:flex-row sm:items-center sm:px-6">
          <span>
            <strong className="font-semibold text-[#6B1D2F]">Nossos Ritmos</strong> ·
            EEEP Adriano Nobre · Itapajé — CE
          </span>
          <span>Vozes que se cruzam, pontes que se constroem.</span>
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
