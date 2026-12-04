import React, { useEffect, useState } from 'react';
import { Camera, RotateCcw, Sparkles } from 'lucide-react';
import { MOODS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { MoodId, MoodSticker as MoodStickerType } from '../types.ts';
import { MoodSticker, resizeImageToStickerDataUrl } from './MoodSticker.tsx';

interface TeacherStickersPanelProps {
  onStickersChanged?: (stickers: MoodStickerType[]) => void;
}

export function TeacherStickersPanel({ onStickersChanged }: TeacherStickersPanelProps) {
  const [stickers, setStickers] = useState<MoodStickerType[]>([]);
  const [teacherNames, setTeacherNames] = useState<Record<string, string>>({});
  const [busyMood, setBusyMood] = useState<MoodId | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ stickers: MoodStickerType[] }>('/api/stickers')
      .then((res) => {
        setStickers(res.stickers);
        const names: Record<string, string> = {};
        res.stickers.forEach((s) => {
          if (s.teacherName) names[s.moodId] = s.teacherName;
        });
        setTeacherNames(names);
      })
      .catch(() => {});
  }, []);

  const stickerMap = stickers.reduce<Record<string, MoodStickerType>>((acc, item) => {
    acc[item.moodId] = item;
    return acc;
  }, {});

  const handleFileChange = async (
    moodId: MoodId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyMood(moodId);
    setError(null);
    setFeedback(null);
    try {
      const dataUrl = await resizeImageToStickerDataUrl(file);
      const res = await apiRequest<{ sticker: MoodStickerType }>(
        `/api/stickers/${encodeURIComponent(moodId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            imageUrl: dataUrl,
            teacherName: teacherNames[moodId] || '',
          }),
        }
      );
      const next = [...stickers.filter((s) => s.moodId !== moodId), res.sticker];
      setStickers(next);
      onStickersChanged?.(next);
      setFeedback('Figurinha atualizada! Os estudantes já verão essa foto no Meu Ritmo.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível enviar a foto.'
      );
    } finally {
      setBusyMood(null);
    }
  };

  const handleReset = async (moodId: MoodId) => {
    setBusyMood(moodId);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/stickers/${encodeURIComponent(moodId)}`, {
        method: 'DELETE',
      });
      const next = stickers.filter((s) => s.moodId !== moodId);
      setStickers(next);
      onStickersChanged?.(next);
      setFeedback('Figurinha restaurada para o ícone moderno padrão.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao restaurar ícone.');
    } finally {
      setBusyMood(null);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-2 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6B1D2F]">
            <Sparkles className="h-4 w-4" />
            <span>Personalização do Meu Ritmo</span>
          </div>
          <h2 className="font-display mt-1 text-lg font-bold text-[#2B141A]">
            Figurinhas dos Professores nas Emoções
          </h2>
          <p className="mt-0.5 text-xs text-[#6E5057]">
            Envie fotos dos professores da escola para substituir os ícones das emoções no diário dos estudantes.
          </p>
        </div>
        <span className="tabular-nums text-xs font-semibold text-[#6B1D2F]">
          {stickers.length}/{MOODS.length} personalizadas
        </span>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mt-4 rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
          {feedback}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MOODS.map((mood) => {
          const custom = stickerMap[mood.id];
          const isBusy = busyMood === mood.id;

          return (
            <div
              key={mood.id}
              className="flex flex-col justify-between rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] p-3.5"
            >
              <div className="flex items-center gap-3">
                <MoodSticker moodId={mood.id} sticker={custom} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#2B141A]">
                    {mood.shortLabel}
                  </p>
                  <p className="truncate text-[11px] text-[#6E5057]">
                    {custom
                      ? custom.teacherName || 'Foto personalizada'
                      : 'Ícone moderno'}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  value={teacherNames[mood.id] ?? ''}
                  onChange={(e) =>
                    setTeacherNames((prev) => ({ ...prev, [mood.id]: e.target.value }))
                  }
                  placeholder="Nome do(a) prof. (opcional)"
                  className="w-full rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1.5 text-[11px] text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:outline-none"
                />

                <div className="flex items-center gap-1.5">
                  <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#6B1D2F] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#521523]">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{isBusy ? 'Enviando...' : custom ? 'Trocar foto' : 'Enviar foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isBusy}
                      onChange={(e) => handleFileChange(mood.id, e)}
                      className="sr-only"
                    />
                  </label>

                  {custom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReset(mood.id)}
                      title="Voltar para ícone moderno"
                      aria-label={`Restaurar ícone de ${mood.shortLabel}`}
                      className="rounded-lg border border-[#E8D8D3] bg-white p-1.5 text-[#6E5057] hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
