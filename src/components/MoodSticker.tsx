import React from 'react';
import { MOOD_MAP } from '../constants/schoolData.ts';
import type { MoodId } from '../types.ts';

interface MoodStickerProps {
  moodId: MoodId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<MoodStickerProps['size']>, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

export function MoodSticker({ moodId, size = 'md' }: MoodStickerProps) {
  const def = MOOD_MAP[moodId];
  const sizeClass = SIZE_CLASSES[size];

  return (
    <span
      title={def?.label || moodId}
      className={`inline-flex shrink-0 items-center justify-center ${sizeClass}`}
      aria-hidden="true"
    >
      <ModernMoodSvg moodId={moodId} colorHex={def?.colorHex || '#6B1D2F'} />
    </span>
  );
}

function ModernMoodSvg({ moodId, colorHex }: { moodId: MoodId; colorHex: string }) {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full">
      <defs>
        <linearGradient id={`grad-${moodId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colorHex} stopOpacity="0.16" />
          <stop offset="100%" stopColor={colorHex} stopOpacity="0.30" />
        </linearGradient>
      </defs>
      <circle
        cx="20"
        cy="20"
        r="18"
        fill={`url(#grad-${moodId})`}
        stroke={colorHex}
        strokeWidth="2.2"
      />

      {moodId === 'acolhido' && (
        <>
          <path d="M12.5 16.5 Q14.5 13.5 16.5 16.5" fill="none" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M23.5 16.5 Q25.5 13.5 27.5 16.5" fill="none" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M13 22.5 Q20 29 27 22.5" fill="none" stroke={colorHex} strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="11.5" cy="20.5" r="1.6" fill={colorHex} fillOpacity="0.35" />
          <circle cx="28.5" cy="20.5" r="1.6" fill={colorHex} fillOpacity="0.35" />
        </>
      )}

      {moodId === 'animado' && (
        <>
          <path d="M14.5 13 L15.5 15.5 L18 16.5 L15.5 17.5 L14.5 20 L13.5 17.5 L11 16.5 L13.5 15.5 Z" fill={colorHex} />
          <path d="M25.5 13 L26.5 15.5 L29 16.5 L26.5 17.5 L25.5 20 L24.5 17.5 L22 16.5 L24.5 15.5 Z" fill={colorHex} />
          <path d="M13 22.5 Q20 30 27 22.5 Z" fill={colorHex} fillOpacity="0.22" stroke={colorHex} strokeWidth="2" strokeLinejoin="round" />
        </>
      )}

      {moodId === 'tranquilo' && (
        <>
          <circle cx="14.5" cy="16.5" r="1.8" fill={colorHex} />
          <circle cx="25.5" cy="16.5" r="1.8" fill={colorHex} />
          <path d="M14.5 23.5 Q20 27 25.5 23.5" fill="none" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {moodId === 'focado' && (
        <>
          <rect x="11" y="14" width="7" height="5" rx="2" fill="none" stroke={colorHex} strokeWidth="1.9" />
          <rect x="22" y="14" width="7" height="5" rx="2" fill="none" stroke={colorHex} strokeWidth="1.9" />
          <line x1="18" y1="16.5" x2="22" y2="16.5" stroke={colorHex} strokeWidth="1.9" />
          <circle cx="14.5" cy="16.5" r="1.1" fill={colorHex} />
          <circle cx="25.5" cy="16.5" r="1.1" fill={colorHex} />
          <path d="M15 24 Q20 26.5 25 23.5" fill="none" stroke={colorHex} strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}

      {moodId === 'neutro' && (
        <>
          <circle cx="14.5" cy="16.5" r="1.7" fill={colorHex} />
          <circle cx="25.5" cy="16.5" r="1.7" fill={colorHex} />
          <line x1="14.5" y1="24.5" x2="25.5" y2="24.5" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {moodId === 'cansado' && (
        <>
          <path d="M12 17 Q14.5 19 17 17" fill="none" stroke={colorHex} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M23 17 Q25.5 19 28 17" fill="none" stroke={colorHex} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M15.5 25 Q20 23 24.5 25" fill="none" stroke={colorHex} strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}

      {moodId === 'excluido' && (
        <>
          <path d="M12.5 15.5 L16.5 17" fill="none" stroke={colorHex} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M27.5 15.5 L23.5 17" fill="none" stroke={colorHex} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14.5" cy="18.5" r="1.5" fill={colorHex} />
          <circle cx="25.5" cy="18.5" r="1.5" fill={colorHex} />
          <path d="M14 26.5 Q20 21.5 26 26.5" fill="none" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {moodId === 'sobrecarregado' && (
        <>
          <path d="M12 14.5 L16.5 17.5 L12 19.5" fill="none" stroke={colorHex} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28 14.5 L23.5 17.5 L28 19.5" fill="none" stroke={colorHex} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 25.5 Q16.5 23 20 25.5 T27 25.5" fill="none" stroke={colorHex} strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
