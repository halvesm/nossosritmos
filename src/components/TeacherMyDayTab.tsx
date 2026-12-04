import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Send, Trash2 } from 'lucide-react';
import { SUBJECTS, TURMAS } from '../constants/schoolData.ts';
import { apiRequest } from '../lib/api.ts';
import type { TeacherDayNote, UserProfile } from '../types.ts';

interface TeacherMyDayTabProps {
  user: UserProfile;
}

export function TeacherMyDayTab({ user }: TeacherMyDayTabProps) {
  const [selectedTurma, setSelectedTurma] = useState<string>(
    TURMAS.includes(user.turma) ? user.turma : '2º A'
  );
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [subject, setSubject] = useState<string>(
    user.subjectSpecialty || SUBJECTS[0]
  );
  const [message, setMessage] = useState<string>('');

  const [notes, setNotes] = useState<TeacherDayNote[]>([]);
  const [filterTurma, setFilterTurma] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadNotes = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notes: TeacherDayNote[] }>(
        '/api/teacher-notes?mine=true'
      );
      setNotes(res.notes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotes();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ note: TeacherDayNote }>('/api/teacher-notes', {
        method: 'POST',
        body: JSON.stringify({
          turma: selectedTurma,
          date,
          subject,
          message,
        }),
      });
      setNotes((prev) => [res.note, ...prev]);
      setMessage('');
      setSuccess(
        `Registro enviado para o ${selectedTurma} (${new Date(date + 'T12:00:00').toLocaleDateString('pt-BR')}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/teacher-notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const filteredNotes = useMemo(() => {
    if (!filterTurma) return notes;
    return notes.filter((n) => n.turma === filterTurma);
  }, [notes, filterTurma]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-[#E8D8D3] pb-5">
        <p className="text-xs font-semibold text-[#6B1D2F]">
          Diário de aulas e recados por turma
        </p>
        <h1 className="font-display mt-1 text-2xl font-bold text-[#2B141A] sm:text-3xl">
          Meu Dia
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#6E5057]">
          Escolha a turma em que você deu aula hoje, selecione a data e escreva um recado, resumo ou orientação diretamente para os estudantes dessa turma.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Form to pick from all 12 turmas + date + message */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6"
        >
          <div>
            <label className="mb-2 block text-sm font-bold text-[#2B141A]">
              1. Para qual turma você deu aula?
            </label>
            <div className="grid grid-cols-4 gap-2">
              {TURMAS.map((t) => {
                const active = selectedTurma === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTurma(t)}
                    className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#6B1D2F] bg-[#6B1D2F] text-white'
                        : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#2B141A] hover:border-[#C4838A]'
                    }`}
                  >
                    <span>{t}</span>
                    {active && <Check className="h-3 w-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="myday-date"
                className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
              >
                2. Data da aula
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6E5057]" />
                <input
                  id="myday-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] py-2.5 pr-3 pl-9 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="myday-subject"
                className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
              >
                Matéria / Disciplina
              </label>
              <input
                id="myday-subject"
                type="text"
                list="myday-subjects-list"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex.: Matemática"
                className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
              />
              <datalist id="myday-subjects-list">
                {SUBJECTS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label
              htmlFor="myday-message"
              className="mb-1.5 block text-xs font-semibold text-[#5A343E]"
            >
              3. O que você gostaria de escrever para o {selectedTurma}?
            </label>
            <textarea
              id="myday-message"
              rows={5}
              required
              minLength={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={`Ex.: Hoje avançamos nos exercícios em equipe no ${selectedTurma}. Parabéns pela colaboração! Na próxima aula continuaremos...`}
              className="w-full rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3.5 py-2.5 text-sm text-[#2B141A] placeholder:text-[#9D7F85] focus:border-[#6B1D2F] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#E6B3BA] bg-[#FDF2F4] px-3 py-2 text-xs font-medium text-[#8B1E2B]">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl border border-[#C4838A] bg-[#FBF3F4] px-3 py-2 text-xs font-medium text-[#521523]">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6B1D2F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#521523] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>
              {saving ? 'Publicando...' : `Enviar mensagem para o ${selectedTurma}`}
            </span>
          </button>
        </form>

        {/* Right: Teacher's Posted Notes History */}
        <div className="rounded-2xl border border-[#E8D8D3] bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-col justify-between gap-3 border-b border-[#F3E9E5] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2B141A]">
                Seus registros enviados
              </h2>
              <p className="text-xs text-[#6E5057]">
                Os estudantes da turma selecionada visualizam esses recados.
              </p>
            </div>

            <select
              aria-label="Filtrar registros por turma"
              value={filterTurma}
              onChange={(e) => setFilterTurma(e.target.value)}
              className="rounded-xl border border-[#E8D8D3] bg-[#FBF8F6] px-3 py-1.5 text-xs font-semibold text-[#2B141A] focus:border-[#6B1D2F] focus:outline-none"
            >
              <option value="">Todas as turmas</option>
              {TURMAS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="mt-4 space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-24 animate-pulse rounded-xl bg-[#F3E9E5]" />
              ))}
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6E5057]">
              Nenhum registro publicado{filterTurma ? ` para o ${filterTurma}` : ''} ainda.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#F3E9E5]">
              {filteredNotes.map((item) => (
                <article key={item.id} className="py-4 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5057]">
                      <span className="font-display text-sm font-bold text-[#6B1D2F]">
                        {item.turma}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#2B141A]">{item.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(item.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Excluir registro"
                      onClick={() => handleDelete(item.id)}
                      className="rounded-lg p-1.5 text-[#9D7F85] transition-colors hover:bg-[#FDF2F4] hover:text-[#9B1C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#45272F]">
                    {item.message}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
