import React, { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  SKILLS,
  SKILL_SECTIONS,
  type SkillPillarId,
} from '../constants/schoolData.ts';
import type { SkillId } from '../types.ts';

interface SkillSectionsPickerProps {
  selected: SkillId[];
  onToggle: (id: SkillId) => void;
  variant?: 'cards' | 'compact';
  /** No celular (< 640px), inicia as seções minimizadas para economizar espaço na tela. */
  defaultMobileCollapsed?: boolean;
}

function getInitialOpenSections(defaultMobileCollapsed: boolean): Record<SkillPillarId, boolean> {
  const isMobile =
    defaultMobileCollapsed &&
    typeof window !== 'undefined' &&
    window.innerWidth < 640;

  return {
    comunicacao: !isMobile,
    producao: !isMobile,
    analise: !isMobile,
    articulacao: !isMobile,
  };
}

export function SkillSectionsPicker({
  selected,
  onToggle,
  variant = 'cards',
  defaultMobileCollapsed = true,
}: SkillSectionsPickerProps) {
  const [openSections, setOpenSections] = useState<Record<SkillPillarId, boolean>>(() =>
    getInitialOpenSections(defaultMobileCollapsed)
  );

  const skillsBySection = useMemo(
    () =>
      SKILL_SECTIONS.map((section) => ({
        section,
        items: SKILLS.filter((skill) => skill.pillar === section.id),
      })),
    []
  );

  const allOpen = SKILL_SECTIONS.every((s) => openSections[s.id]);

  const toggleSection = (id: SkillPillarId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    const next = !allOpen;
    setOpenSections({
      comunicacao: next,
      producao: next,
      analise: next,
      articulacao: next,
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#6E5057]">
          Toque em uma seção para expandir ou minimizar
        </span>
        <button
          type="button"
          aria-expanded={allOpen}
          onClick={toggleAll}
          className="rounded-lg border border-[#E8D8D3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B1D2F] transition-colors hover:border-[#C4838A] hover:bg-[#FBF3F4] whitespace-nowrap"
        >
          {allOpen ? 'Minimizar tudo' : 'Expandir tudo'}
        </button>
      </div>

      <div className="space-y-2.5">
        {skillsBySection.map(({ section, items }) => {
          const isOpen = openSections[section.id];
          const selectedInSection = items.filter((item) => selected.includes(item.id)).length;

          return (
            <details
              key={section.id}
              open={isOpen}
              onToggle={(e) => {
                const nextOpen = (e.currentTarget as HTMLDetailsElement).open;
                if (nextOpen !== isOpen) {
                  setOpenSections((prev) => ({ ...prev, [section.id]: nextOpen }));
                }
              }}
              className="nr-skill-details overflow-hidden rounded-xl border border-[#E8D8D3] bg-[#FBF8F6]/90 transition-colors open:border-[#D8BFC4] open:bg-white"
            >
              <summary
                onClick={(e) => {
                  e.preventDefault();
                  toggleSection(section.id);
                }}
                className="flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 select-none hover:bg-[#FBF3F4]/70 focus-visible:outline-2 focus-visible:outline-[#6B1D2F]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ChevronDown className="nr-chevron h-4 w-4 shrink-0 text-[#6B1D2F]" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-[#2B141A] sm:text-sm">
                      {section.title}
                    </span>
                    {variant === 'cards' && (
                      <span className="hidden text-[11px] text-[#6E5057] sm:block">
                        {section.subtitle}
                      </span>
                    )}
                  </span>
                </span>

                <span
                  className={`tabular-nums shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                    selectedInSection > 0
                      ? 'border-[#C4838A] bg-[#FBF3F4] text-[#6B1D2F]'
                      : 'border-[#E8D8D3] bg-white text-[#6E5057]'
                  }`}
                >
                  {selectedInSection}/{items.length}
                </span>
              </summary>

              <div className="border-t border-[#F3E9E5] p-3">
                {variant === 'cards' ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((skill) => {
                      const isSelected = selected.includes(skill.id);
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => onToggle(skill.id)}
                          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                            isSelected
                              ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                              : 'border-[#E8D8D3] bg-[#FBF8F6] text-[#45272F] hover:border-[#C4838A]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{skill.label}</span>
                            {isSelected && (
                              <Check className="h-4 w-4 shrink-0 text-[#6B1D2F]" />
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed opacity-80">
                            {skill.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {items.map((skill) => {
                      const isSelected = selected.includes(skill.id);
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => onToggle(skill.id)}
                          className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            isSelected
                              ? 'border-[#6B1D2F] bg-[#FBF3F4] text-[#521523]'
                              : 'border-[#E8D8D3] bg-white text-[#5A343E] hover:border-[#C4838A]'
                          }`}
                        >
                          <span className="truncate">{skill.shortLabel}</span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#6B1D2F]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
