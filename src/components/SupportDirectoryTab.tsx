import React, { useEffect, useState } from 'react';
import { HeartHandshake, Lock, Mail, ShieldAlert } from 'lucide-react';
import { SUPPORT_DEFAULT_EMAIL, SUPPORT_LEAD_NAME } from '../constants/staff2026.ts';
import { apiRequest } from '../lib/api.ts';
import type { SupportConfig, UserProfile } from '../types.ts';

interface SupportDirectoryTabProps {
  user: UserProfile;
  onOpenAlert?: () => void;
}

export function SupportDirectoryTab({ onOpenAlert }: SupportDirectoryTabProps) {
  const [supportConfig, setSupportConfig] = useState<SupportConfig>({
    supportName: 'Rede de Apoio Escolar · EEEP Adriano Nobre',
    supportEmail: SUPPORT_DEFAULT_EMAIL,
  });
  const [coordinatorName, setCoordinatorName] = useState<string>(SUPPORT_LEAD_NAME);

  useEffect(() => {
    apiRequest<{ supportConfig: SupportConfig; coordinatorName?: string }>(
      '/api/support-config'
    )
      .then((res) => {
        setSupportConfig(res.supportConfig);
        if (res.coordinatorName) setCoordinatorName(res.coordinatorName);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E8D8D3] pb-4">
        <h1 className="font-display text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Rede de Apoio
        </h1>
      </div>

      <section className="rounded-2xl border border-[#C4838A] bg-white p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] text-[#9B1C1C]">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#9B1C1C]">Coordenação · Acolhimento</p>
            <h2 className="font-display text-xl font-bold text-[#2B141A]">{coordinatorName}</h2>
            <p className="mt-1 text-xs text-[#6E5057]">{supportConfig.supportName}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[#F3E9E5] pt-4 sm:grid-cols-2">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-4 py-3 text-xs">
            <Mail className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
            <span className="truncate font-semibold text-[#2B141A]">
              {supportConfig.supportEmail || SUPPORT_DEFAULT_EMAIL}
            </span>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-4 py-3 text-xs text-[#45272F]">
            <Lock className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
            <span>Sigilo exclusivo com a Coordenadora</span>
          </div>
        </div>

        {onOpenAlert && (
          <button
            type="button"
            onClick={onOpenAlert}
            className="inline-flex items-center gap-2 rounded-xl bg-[#9B1C1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D]"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>Enviar Alerta Vermelho</span>
          </button>
        )}
      </section>
    </div>
  );
}
