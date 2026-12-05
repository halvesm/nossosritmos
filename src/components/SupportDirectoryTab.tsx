import React, { useEffect, useState } from 'react';
import { HeartHandshake, Lock, MessageSquareHeart } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { RedAlert, SupportConfig, UserProfile } from '../types.ts';
import { StudentAlertForm } from './StudentSupportProtocols.tsx';

interface SupportDirectoryTabProps {
  user: UserProfile;
  onOpenProfile?: () => void;
}

export function SupportDirectoryTab({ onOpenProfile }: SupportDirectoryTabProps) {
  const [supportName, setSupportName] = useState(
    'Rede de Apoio Escolar · EEEP Adriano Nobre'
  );
  const [showHelpForm, setShowHelpForm] = useState(false);
  const [lastCreatedProtocol, setLastCreatedProtocol] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ supportConfig: SupportConfig }>('/api/support-config')
      .then((res) => {
        if (res.supportConfig?.supportName) {
          setSupportName(res.supportConfig.supportName);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-2xl border border-[#C4838A] bg-white/95 p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] text-[#9B1C1C]">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#9B1C1C]">
              Acolhimento Escolar · Canal Confidencial
            </p>
            <h2 className="font-display text-xl font-bold text-[#2B141A]">
              Atendimento e Escuta Sigilosa
            </h2>
            <p className="mt-1 text-xs text-[#6E5057]">{supportName}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[#F3E9E5] pt-4 sm:grid-cols-2">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-4 py-3 text-xs text-[#45272F]">
            <MessageSquareHeart className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
            <span>
              Este espaço existe para você relatar situações difíceis ou pedir apoio sempre que
              precisar.
            </span>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-4 py-3 text-xs text-[#45272F]">
            <Lock className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
            <span>
              Todo relato é sigiloso e atendido exclusivamente pela equipe de acolhimento.
            </span>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={showHelpForm}
          onClick={() => {
            setShowHelpForm((prev) => !prev);
            setLastCreatedProtocol(null);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#9B1C1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D]"
        >
          <MessageSquareHeart className="h-4 w-4" />
          <span>{showHelpForm ? 'Ocultar canal de ajuda' : 'Abrir canal de ajuda'}</span>
        </button>

        {lastCreatedProtocol && !showHelpForm && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A7CFC0] bg-[#F2F8F5] px-4 py-3 text-xs font-medium text-[#1F4A3A]">
            <span>
              Protocolo <strong>{lastCreatedProtocol}</strong> enviado com sigilo. Acompanhe o
              andamento no seu Perfil.
            </span>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="font-bold underline"
              >
                Ver no meu Perfil
              </button>
            )}
          </div>
        )}
      </section>

      {showHelpForm && (
        <StudentAlertForm
          onCreated={(created: RedAlert) => {
            setLastCreatedProtocol(created.protocol);
            setShowHelpForm(false);
          }}
          onCancel={() => setShowHelpForm(false)}
        />
      )}
    </div>
  );
}
