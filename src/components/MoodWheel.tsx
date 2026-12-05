import React, { useEffect, useMemo, useState } from 'react';
import { MOODS } from '../constants/schoolData.ts';
import type { MoodId } from '../types.ts';
import { MoodSticker } from './MoodSticker.tsx';

interface MoodWheelProps {
  byMood: Record<MoodId, number>;
  totalEntries: number;
  sizeClass?: string;
  centerValueClass?: string;
}

export function getDominantMoodSummary(
  byMood: Record<MoodId, number>,
  totalEntries: number
) {
  if (totalEntries === 0) return null;
  let bestCount = 0;
  let bestMoods: (typeof MOODS)[number][] = [];
  for (const m of MOODS) {
    const c = byMood[m.id] ?? 0;
    if (c > bestCount) {
      bestCount = c;
      bestMoods = [m];
    } else if (c === bestCount && c > 0) {
      bestMoods.push(m);
    }
  }
  if (bestMoods.length === 0) return null;
  const pct = Math.round((bestCount / totalEntries) * 100);
  return {
    moods: bestMoods,
    primary: bestMoods[0],
    count: bestCount,
    pct,
  };
}

/**
 * Roda Socioemocional em SVG reutilizável com preenchimento animado suave
 * proporcional às 8 emoções do sistema.
 */
export function MoodWheel({
  byMood,
  totalEntries,
  sizeClass = 'h-32 w-32',
  centerValueClass = 'text-2xl',
}: MoodWheelProps) {
  const [filled, setFilled] = useState(false);

  const circumference = useMemo(() => 2 * Math.PI * 38, []);

  const ringSegments = useMemo(() => {
    if (totalEntries === 0) return [];
    let offset = 0;
    return MOODS.map((m) => {
      const count = byMood[m.id] ?? 0;
      const fraction = count / totalEntries;
      const length = fraction * circumference;
      const seg = {
        id: m.id,
        color: m.colorHex,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
        count,
      };
      offset += length;
      return seg;
    }).filter((s) => s.count > 0);
  }, [byMood, totalEntries, circumference]);

  useEffect(() => {
    setFilled(false);
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        setFilled(true);
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, [totalEntries, byMood]);

  return (
    <div className={`relative flex ${sizeClass} shrink-0 items-center justify-center`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="38" fill="none" stroke="#F3E9E5" strokeWidth="11" />
        {ringSegments.map((seg) => (
          <circle
            key={seg.id}
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke={seg.color}
            strokeWidth="11"
            strokeDasharray={filled ? seg.dashArray : `0 ${circumference}`}
            strokeDashoffset={seg.dashOffset}
            style={{
              transition:
                'stroke-dasharray 750ms cubic-bezier(0.22, 1, 0.36, 1), stroke-dashoffset 750ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-display tabular-nums font-bold text-[#2B141A] ${centerValueClass}`}>
          {totalEntries}
        </span>
        <span className="text-[11px] text-[#6E5057]">
          {totalEntries === 1 ? 'registro' : 'registros'}
        </span>
      </div>
    </div>
  );
}

interface MoodWheelLegendProps {
  byMood: Record<MoodId, number>;
  totalEntries: number;
}

export function MoodWheelLegend({ byMood, totalEntries }: MoodWheelLegendProps) {
  if (totalEntries === 0) {
    return (
      <p className="text-xs text-[#6E5057]">
        Ainda não há registros emocionais anônimos nesta turma.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {MOODS.map((m) => {
        const count = byMood[m.id] ?? 0;
        const pct = totalEntries === 0 ? 0 : Math.round((count / totalEntries) * 100);
        return (
          <div
            key={m.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-[#F3E9E5] bg-[#FBF8F6] px-3 py-2"
          >
            <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#2B141A]">
              <MoodSticker moodId={m.id} size="xs" />
              <span className="truncate">{m.shortLabel}</span>
            </span>
            <span className="tabular-nums shrink-0 text-xs font-bold text-[#6B1D2F]">
              {count} <span className="font-normal text-[#6E5057]">({pct}%)</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
