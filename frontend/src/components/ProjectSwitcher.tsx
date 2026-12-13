import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { Project } from '../types';

interface ProjectSwitcherProps {
  projects: Project[];
  activeProjectId: number | null;
  onSelect: (projectId: number) => void;
}

export const ProjectSwitcher: React.FC<ProjectSwitcherProps> = ({
  projects,
  activeProjectId,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const activeProjects = projects.filter((p) => p.status !== 'completed');
  const completedProjects = projects.filter((p) => p.status === 'completed');

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (projects.length === 0) return null;

  const isDone = activeProject?.status === 'completed';

  const renderGroup = (title: string, items: Project[], completed: boolean) => (
    <div>
      <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-fg-subtle">
        {title}
      </div>
      <div className="space-y-0.5">
        {items.map((p) => {
          const selected = p.id === activeProjectId;
          return (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                setOpen(false);
                if (!selected) onSelect(p.id);
              }}
              className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                selected
                  ? 'bg-accent-soft/75 text-fg'
                  : 'text-fg-muted hover:bg-hover hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    completed ? 'bg-emerald-500' : 'bg-accent'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-xs truncate ${
                      selected ? 'font-semibold text-fg' : 'font-medium text-fg'
                    }`}
                  >
                    {p.name}
                  </div>
                  {(() => {
                    const subtitle = [
                      p.customer && p.customer !== p.name ? p.customer : null,
                      p.address || null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return subtitle ? (
                      <div className="text-[10px] text-fg-subtle truncate mt-0.5">
                        {subtitle}
                      </div>
                    ) : null;
                  })()}
                </div>
              </div>
              {selected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        aria-label="Aktif proje seç"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`h-8.5 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 sm:gap-2 max-w-full sm:max-w-[240px] min-w-0 transition-all cursor-pointer ${
          open
            ? 'bg-surface border-line-strong text-fg shadow-xs'
            : 'bg-inset/75 border-line text-fg hover:bg-surface hover:border-line-strong'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            isDone ? 'bg-emerald-500' : 'bg-accent'
          }`}
        />
        <span className="truncate">{activeProject?.name ?? 'Proje Seç'}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-fg-subtle shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="fixed left-3 right-3 top-16 w-auto sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-64 sm:max-w-[calc(100vw-24px)] max-h-80 overflow-y-auto rounded-2xl bg-surface border border-line shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-1.5 z-50 animate-[fs-pop_140ms_ease-out]"
        >
          {activeProjects.length > 0 &&
            renderGroup('Devam Eden Projeler', activeProjects, false)}
          {activeProjects.length > 0 && completedProjects.length > 0 && (
            <div className="my-1.5 h-px bg-line/70 mx-2" />
          )}
          {completedProjects.length > 0 &&
            renderGroup('Tamamlanan Projeler', completedProjects, true)}
        </div>
      )}
    </div>
  );
};
