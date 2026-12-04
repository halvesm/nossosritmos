import React from 'react';
import { MOOD_MAP } from '../constants/schoolData.ts';
import type { MoodId, MoodSticker as MoodStickerType } from '../types.ts';

interface MoodStickerProps {
  moodId: MoodId;
  sticker?: MoodStickerType | null;
  preferModernIcon?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<MoodStickerProps['size']>, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

/**
 * Modern editorial vector emotion icons + optional custom teacher photo sticker.
 */
export function MoodSticker({
  moodId,
  sticker,
  preferModernIcon = false,
  size = 'md',
}: MoodStickerProps) {
  const def = MOOD_MAP[moodId];
  const sizeClass = SIZE_CLASSES[size];

  if (sticker && sticker.imageUrl && !preferModernIcon) {
    return (
      <span
        title={
          sticker.teacherName
            ? `${def?.label || moodId} · ${sticker.teacherName}`
            : def?.label || moodId
        }
        style={{ borderColor: def?.colorHex || '#6B1D2F' }}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-white shadow-xs ring-2 ring-white ${sizeClass}`}
      >
        <img
          src={sticker.imageUrl}
          alt={sticker.teacherName || def?.label || moodId}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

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
  // Sleek, flat-modern editorial vector badges with expressive minimalist faces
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

/**
 * Crops and compresses an uploaded teacher photo into a 220x220 square JPEG data URL
 * so custom teacher stickers stay lightweight and crisp.
 */
export function resizeImageToStickerDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        const size = 220;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
