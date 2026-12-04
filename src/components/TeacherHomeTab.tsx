import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { TurmaOverviewItem, UserProfile } from '../types.ts';

interface TeacherHomeTabProps {
  user: UserProfile;
}

export function TeacherHomeTab({ user }: TeacherHomeTabProps) {
  const [overview, setOverview] = useState<TurmaOverviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ overview: TurmaOverviewItem[] }>('/api/turmas/overview')
      .then((res) => setOverview(res.overview))
      .finally(() => setLoading(false));
  }, [user.id, user.dtTurma, user.teachingTurmas]);

  const totalStudents = overview.reduce((acc, item) => acc + item.studentCount, 0);
  const totalEnrolled = overview.reduce((acc, item) => acc + item.enrolledCount, 0);
  const classesWithLeader = overview.filter((item) => item.leaderName).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 border-b border-[#E8D8D3] pb-4 sm:flex-row sm:items-end">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Visão Geral
        </h1>
        {!loading && (
          <p className="tabular-nums text-xs font-semibold text-[#5A343E]">
            {overview.length} {overview.length === 1 ? 'turma' : 'turmas'} · {totalStudents}/
            {totalEnrolled} cadastrados · {classesWithLeader}/{overview.length} líderes
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#E8D8D3]/60" />
          ))}
        </div>
      ) : overview.length === 0 ? (
        <div className="rounded-2xl border border-[#E8D8D3] bg-white p-8 text-center text-sm text-[#6E5057]">
          Nenhuma turma vinculada. Configure suas turmas em Perfil.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {overview.map((item) => (
            <div
              key={item.turma}
              className="rounded-2xl border border-[#E8D8D3] bg-white p-4"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-display text-lg font-bold text-[#2B141A]">
                  {item.turma}
                </span>
                <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
                  {item.studentCount}/{item.enrolledCount}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-[#5A343E]">
                {item.course}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#6E5057]">
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />
                <span className="truncate">
                  {item.leaderName
                    ? `Líder: ${item.leaderName.split(' ').slice(0, 2).join(' ')}`
                    : 'Sem líder'}
                </span>
              </div>
              {item.directorName && (
                <p className="mt-1 truncate text-[11px] text-[#6E5057]">
                  DT: {item.directorName}
                </p>
              )}
              {item.activeAlertsCount > 0 && (
                <p className="mt-1.5 tabular-nums text-[11px] font-bold text-[#9B1C1C]">
                  {item.activeAlertsCount} alerta{item.activeAlertsCount === 1 ? '' : 's'}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
