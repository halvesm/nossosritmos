import React, { useId } from 'react';
import type { UserProfile } from '../types.ts';
import type { AppTab } from './TopBar.tsx';

export type BackdropProfile =
  | 'guest'
  | 'student'
  | 'teacher'
  | 'teacher_dt'
  | 'support'
  | 'management';

export type BackdropPage =
  | AppTab
  | 'intro'
  | 'auth'
  | 'google-onboarding'
  | 'loading';

export function resolveBackdropProfile(user?: UserProfile | null): BackdropProfile {
  if (!user) return 'guest';
  if (user.isSupportCoordinator) return 'support';
  if (user.role === 'management') return 'management';
  if (user.role === 'teacher') return user.dtTurma ? 'teacher_dt' : 'teacher';
  return 'student';
}

interface ProfileTheme {
  glowTop: string;
  glowBottom: string;
  strokePrimary: string;
  strokeSecondary: string;
  gradStart: string;
  gradEnd: string;
  patternKind: 'dots' | 'grid' | 'diagonals';
}

const PROFILE_THEMES: Record<BackdropProfile, ProfileTheme> = {
  guest: {
    glowTop: 'rgba(184, 74, 98, 0.14)',
    glowBottom: 'rgba(233, 207, 160, 0.22)',
    strokePrimary: '#6B1D2F',
    strokeSecondary: '#C4838A',
    gradStart: '#6B1D2F',
    gradEnd: '#C4838A',
    patternKind: 'dots',
  },
  student: {
    glowTop: 'rgba(196, 131, 138, 0.16)',
    glowBottom: 'rgba(233, 207, 160, 0.24)',
    strokePrimary: '#6B1D2F',
    strokeSecondary: '#B84A62',
    gradStart: '#B84A62',
    gradEnd: '#E9CFA0',
    patternKind: 'dots',
  },
  teacher: {
    glowTop: 'rgba(59, 105, 120, 0.11)',
    glowBottom: 'rgba(196, 131, 138, 0.14)',
    strokePrimary: '#3B6978',
    strokeSecondary: '#6B1D2F',
    gradStart: '#3B6978',
    gradEnd: '#C4838A',
    patternKind: 'grid',
  },
  teacher_dt: {
    glowTop: 'rgba(107, 29, 47, 0.12)',
    glowBottom: 'rgba(59, 105, 120, 0.14)',
    strokePrimary: '#6B1D2F',
    strokeSecondary: '#3B6978',
    gradStart: '#6B1D2F',
    gradEnd: '#3B6978',
    patternKind: 'grid',
  },
  support: {
    glowTop: 'rgba(167, 207, 192, 0.22)',
    glowBottom: 'rgba(196, 131, 138, 0.14)',
    strokePrimary: '#2F6B55',
    strokeSecondary: '#6B1D2F',
    gradStart: '#2F6B55',
    gradEnd: '#C4838A',
    patternKind: 'diagonals',
  },
  management: {
    glowTop: 'rgba(107, 29, 47, 0.12)',
    glowBottom: 'rgba(233, 207, 160, 0.20)',
    strokePrimary: '#6B1D2F',
    strokeSecondary: '#B7791F',
    gradStart: '#6B1D2F',
    gradEnd: '#B7791F',
    patternKind: 'diagonals',
  },
};

function renderTopRightShape(page: BackdropPage, theme: ProfileTheme, gradId: string) {
  switch (page) {
    case 'ritmo':
    case 'intro':
      return (
        <>
          <circle
            cx="320"
            cy="100"
            r="138"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.10"
            strokeWidth="1.2"
          />
          <circle
            cx="320"
            cy="100"
            r="208"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeDasharray="6 8"
          />
          <circle
            cx="320"
            cy="100"
            r="278"
            fill="none"
            stroke={theme.strokePrimary}
            strokeOpacity="0.06"
            strokeWidth="1"
          />
        </>
      );

    case 'habilidades':
      return (
        <>
          <rect
            x="195"
            y="28"
            width="168"
            height="168"
            rx="34"
            transform="rotate(28 279 112)"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.11"
            strokeWidth="1.2"
          />
          <rect
            x="168"
            y="55"
            width="210"
            height="210"
            rx="44"
            transform="rotate(14 273 160)"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="5 7"
          />
        </>
      );

    case 'minha-turma':
      return (
        <>
          <circle
            cx="285"
            cy="102"
            r="110"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.10"
            strokeWidth="1.2"
          />
          <circle
            cx="346"
            cy="158"
            r="96"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.18"
            strokeWidth="1.2"
          />
          <circle
            cx="236"
            cy="168"
            r="72"
            fill="none"
            stroke={theme.strokePrimary}
            strokeOpacity="0.09"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
        </>
      );

    case 'alerta':
    case 'rede-apoio':
      return (
        <>
          <path
            d="M170 36 H395 V178 C395 256 322 308 282 326 C242 308 170 256 170 178 Z"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.10"
            strokeWidth="1.2"
          />
          <path
            d="M198 62 H372 V174 C372 232 314 274 285 289 C256 274 198 232 198 174 Z"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="5 6"
          />
        </>
      );

    case 'sorteio':
      return (
        <>
          <polygon
            points="290,26 404,218 176,218"
            transform="rotate(14 290 148)"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.11"
            strokeWidth="1.2"
          />
          <polygon
            points="272,62 384,252 160,252"
            transform="rotate(-12 272 182)"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.17"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
        </>
      );

    case 'inicio':
    case 'diretor-turma':
      return (
        <>
          <polygon
            points="285,32 372,82 372,182 285,232 198,182 198,82"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.11"
            strokeWidth="1.2"
          />
          <polygon
            points="285,58 350,95 350,169 285,206 220,169 220,95"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.17"
            strokeWidth="1"
          />
          <line
            x1="152"
            y1="255"
            x2="390"
            y2="18"
            stroke={theme.strokePrimary}
            strokeOpacity="0.07"
            strokeWidth="1"
          />
        </>
      );

    case 'perfil':
    case 'auth':
    case 'google-onboarding':
    case 'loading':
    default:
      return (
        <>
          <rect
            x="208"
            y="40"
            width="160"
            height="230"
            rx="80"
            transform="rotate(24 288 155)"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.11"
            strokeWidth="1.2"
          />
          <circle
            cx="248"
            cy="112"
            r="92"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="5 7"
          />
        </>
      );
  }
}

function renderBottomLeftShape(page: BackdropPage, theme: ProfileTheme, gradId: string) {
  switch (page) {
    case 'ritmo':
    case 'alerta':
    case 'rede-apoio':
      return (
        <>
          <path
            d="M12 292 C66 218 148 256 210 202 C258 160 302 184 342 146"
            fill="none"
            stroke={theme.strokePrimary}
            strokeOpacity="0.12"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M8 326 C72 252 154 290 218 236 C266 194 310 218 352 180"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.16"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray="6 6"
          />
          <circle
            cx="84"
            cy="278"
            r="76"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.07"
            strokeWidth="1"
          />
        </>
      );

    case 'sorteio':
    case 'habilidades':
      return (
        <>
          <polygon
            points="116,96 224,284 8,284"
            transform="rotate(-14 116 215)"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.09"
            strokeWidth="1.2"
          />
          <circle cx="198" cy="186" r="14" fill="none" stroke={theme.strokeSecondary} strokeOpacity="0.22" strokeWidth="1.2" />
          <circle cx="64" cy="134" r="5" fill={theme.strokePrimary} fillOpacity="0.14" />
        </>
      );

    case 'minha-turma':
    case 'inicio':
    case 'diretor-turma':
      return (
        <>
          <rect
            x="24"
            y="108"
            width="196"
            height="196"
            rx="42"
            transform="rotate(22 122 206)"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.09"
            strokeWidth="1.2"
          />
          <rect
            x="72"
            y="146"
            width="138"
            height="138"
            rx="30"
            transform="rotate(22 141 215)"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.16"
            strokeWidth="1"
          />
        </>
      );

    default:
      return (
        <>
          <polygon
            points="126,112 208,160 208,256 126,304 44,256 44,160"
            fill={`url(#${gradId})`}
            stroke={theme.strokePrimary}
            strokeOpacity="0.10"
            strokeWidth="1.2"
          />
          <circle
            cx="126"
            cy="208"
            r="116"
            fill="none"
            stroke={theme.strokeSecondary}
            strokeOpacity="0.14"
            strokeWidth="1"
            strokeDasharray="4 7"
          />
        </>
      );
  }
}

function renderProfileAccent(profile: BackdropProfile, theme: ProfileTheme) {
  if (profile === 'teacher' || profile === 'teacher_dt') {
    return (
      <svg
        viewBox="0 0 140 140"
        className="hidden md:block absolute top-[46%] right-6 h-24 w-24 opacity-80"
        xmlns="http://www.w3.org/2000/svg"
      >
        <polygon
          points="70,14 118,42 118,98 70,126 22,98 22,42"
          fill="none"
          stroke={theme.strokePrimary}
          strokeOpacity="0.11"
          strokeWidth="1.2"
        />
        <line x1="22" y1="42" x2="118" y2="98" stroke={theme.strokeSecondary} strokeOpacity="0.09" strokeWidth="1" />
      </svg>
    );
  }

  if (profile === 'support' || profile === 'management') {
    return (
      <svg
        viewBox="0 0 140 140"
        className="hidden md:block absolute top-[45%] right-6 h-24 w-24 opacity-80"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="70" cy="70" r="46" fill="none" stroke={theme.strokePrimary} strokeOpacity="0.11" strokeWidth="1.2" />
        <circle cx="70" cy="70" r="28" fill="none" stroke={theme.strokeSecondary} strokeOpacity="0.14" strokeWidth="1" strokeDasharray="4 5" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 140 90"
      className="hidden md:block absolute top-[44%] right-6 h-16 w-28 opacity-80"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        x="16"
        y="24"
        width="104"
        height="32"
        rx="16"
        transform="rotate(-16 68 40)"
        fill="none"
        stroke={theme.strokePrimary}
        strokeOpacity="0.11"
        strokeWidth="1.2"
      />
      <circle cx="114" cy="22" r="4" fill={theme.strokeSecondary} fillOpacity="0.16" />
    </svg>
  );
}

interface AmbientBackdropProps {
  profile?: BackdropProfile;
  page?: BackdropPage;
}

/**
 * Fundo geométrico e degradê minimalista que mantém a paleta institucional
 * (vinho #6B1D2F, creme #F6EFEA, rosé #C4838A, âmbar e azul-petróleo),
 * adaptando as formas geométricas conforme a página aberta e o perfil logado.
 */
export function AmbientBackdrop({
  profile = 'guest',
  page = 'intro',
}: AmbientBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const theme = PROFILE_THEMES[profile];
  const patternId = `nr-bg-pat-${uid}`;
  const gradTopId = `nr-geo-top-${uid}`;
  const gradBottomId = `nr-geo-bot-${uid}`;

  return (
    <div
      aria-hidden="true"
      className="nr-ambient-canvas pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-500"
    >
      {/* Brilhos suaves em degradê na paleta do sistema */}
      <div
        className="absolute -top-28 -right-24 h-[420px] w-[420px] rounded-full opacity-60 blur-3xl transition-all duration-700"
        style={{
          background: `radial-gradient(circle, ${theme.glowTop} 0%, transparent 72%)`,
        }}
      />
      <div
        className="absolute -bottom-32 -left-24 h-[460px] w-[460px] rounded-full opacity-65 blur-3xl transition-all duration-700"
        style={{
          background: `radial-gradient(circle, ${theme.glowBottom} 0%, transparent 74%)`,
        }}
      />

      {/* Textura geométrica sutil diferenciada por perfil */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.45]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          {theme.patternKind === 'dots' && (
            <pattern id={patternId} width="36" height="36" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.1" fill={theme.strokePrimary} fillOpacity="0.075" />
            </pattern>
          )}
          {theme.patternKind === 'grid' && (
            <pattern id={patternId} width="44" height="44" patternUnits="userSpaceOnUse">
              <path
                d="M 44 0 L 0 0 0 44"
                fill="none"
                stroke={theme.strokePrimary}
                strokeOpacity="0.055"
                strokeWidth="1"
              />
            </pattern>
          )}
          {theme.patternKind === 'diagonals' && (
            <pattern
              id={patternId}
              width="32"
              height="32"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="32"
                stroke={theme.strokePrimary}
                strokeOpacity="0.055"
                strokeWidth="1"
              />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Formas geométricas no canto superior direito (variam por página e perfil) */}
      <svg
        viewBox="0 0 420 420"
        className="absolute -top-10 -right-10 h-[290px] w-[290px] transition-all duration-500 sm:h-[400px] sm:w-[400px]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradTopId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={theme.gradStart} stopOpacity="0.09" />
            <stop offset="100%" stopColor={theme.gradEnd} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {renderTopRightShape(page, theme, gradTopId)}
      </svg>

      {/* Formas geométricas no canto inferior esquerdo (variam por página e perfil) */}
      <svg
        viewBox="0 0 360 360"
        className="absolute -bottom-10 -left-10 h-[230px] w-[230px] transition-all duration-500 sm:h-[340px] sm:w-[340px]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradBottomId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={theme.gradEnd} stopOpacity="0.10" />
            <stop offset="100%" stopColor={theme.gradStart} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {renderBottomLeftShape(page, theme, gradBottomId)}
      </svg>

      {/* Detalhe geométrico lateral específico do perfil */}
      {renderProfileAccent(profile, theme)}
    </div>
  );
}
