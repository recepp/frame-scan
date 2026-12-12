import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  rightLabel?: string;
  group?: string;
  dotClassName?: string;
}

interface CustomSelectProps<T extends string = string> {
  options: SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  id?: string;
  size?: 'sm' | 'md';
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
}

interface MenuPos {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export function CustomSelect<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = 'Seçiniz...',
  id,
  size = 'md',
  searchable = false,
  searchPlaceholder = 'Ara...',
  className = '',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pos, setPos] = useState<MenuPos | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    if (!searchable || !q) return options;
    return options.filter(
      (o) =>
        o.label.toLocaleLowerCase('tr').includes(q) ||
        (o.group?.toLocaleLowerCase('tr').includes(q) ?? false) ||
        (o.description?.toLocaleLowerCase('tr').includes(q) ?? false) ||
        (o.rightLabel?.toLocaleLowerCase('tr').includes(q) ?? false)
    );
  }, [options, query, searchable]);

  const grouped = useMemo(() => {
    const groups: { name: string | null; items: { opt: SelectOption<T>; flatIndex: number }[] }[] = [];
    const map = new Map<string | null, { opt: SelectOption<T>; flatIndex: number }[]>();
    filteredOptions.forEach((opt, flatIndex) => {
      const key = opt.group ?? null;
      let bucket = map.get(key);
      if (!bucket) {
        bucket = [];
        map.set(key, bucket);
        groups.push({ name: key, items: bucket });
      }
      bucket.push({ opt, flatIndex });
    });
    return groups;
  }, [filteredOptions]);

  const computePos = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const pad = 10;
    const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    const desiredMax = searchable ? 340 : 290;

    const openTop = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(desiredMax, openTop ? spaceAbove : spaceBelow));
    const minW = searchable ? 320 : 180;
    const width = Math.min(Math.max(rect.width, minW), window.innerWidth - pad * 2);
    const left = Math.min(Math.max(pad, rect.left), window.innerWidth - width - pad);

    if (openTop) {
      setPos({
        bottom: window.innerHeight - rect.top + gap,
        left,
        width,
        maxHeight,
        placement: 'top',
      });
    } else {
      setPos({
        top: rect.bottom + gap,
        left,
        width,
        maxHeight,
        placement: 'bottom',
      });
    }
  };

  useLayoutEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    computePos();
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
    // Only re-initialize when open state toggles, not when parent re-renders inline options array
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(filteredOptions.length > 0 ? 0 : -1);
  }, [query, open, filteredOptions.length]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onResize = () => computePos();
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      computePos();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % Math.max(1, filteredOptions.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      } else if (e.key === 'Enter' && activeIndex >= 0 && filteredOptions[activeIndex]) {
        e.preventDefault();
        onChange(filteredOptions[activeIndex].value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, filteredOptions, activeIndex, onChange]);

  const triggerSizing =
    size === 'sm'
      ? 'h-8.5 px-2.5 rounded-lg text-xs'
      : 'h-10 px-3.5 rounded-xl text-sm';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((o) => !o)}
        className={`w-full inline-flex items-center justify-between gap-2 bg-surface border text-left transition-all cursor-pointer ${triggerSizing} ${
          open
            ? 'border-accent ring-3 ring-accent/15'
            : 'border-line-strong/80 hover:border-line-strong'
        } ${className}`}
      >
        <span className="min-w-0 flex-1 flex items-center gap-2 truncate">
          {selected?.dotClassName && (
            <span className={`w-2 h-2 rounded-full shrink-0 ${selected.dotClassName}`} />
          )}
          <span className={`truncate ${selected ? 'text-fg font-medium' : 'text-fg-subtle'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-fg-subtle shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-fg' : ''
          }`}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
            }}
            className="z-[100] flex flex-col overflow-hidden rounded-xl bg-surface border border-line-strong/80 shadow-xl shadow-black/15 dark:shadow-black/50 animate-[fs-pop_120ms_ease-out]"
          >
            {searchable && (
              <div className="p-2 border-b border-line/80 bg-inset/40 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-surface border border-line text-xs text-fg placeholder:text-fg-subtle focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all"
                  />
                </div>
              </div>
            )}
            <div className="overflow-y-auto p-1.5 flex-1">
              {grouped.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-fg-subtle">
                  Sonuç bulunamadı
                </div>
              ) : (
                grouped.map((group, gi) => (
                  <div key={group.name ?? `g-${gi}`} className={gi > 0 ? 'mt-1.5 pt-1.5 border-t border-line' : ''}>
                    {group.name && (
                      <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-fg-subtle select-none">
                        {group.name}
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {group.items.map(({ opt, flatIndex }) => {
                        const isSelected = opt.value === value;
                        const isActive = flatIndex === activeIndex;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => {
                              onChange(opt.value);
                              setOpen(false);
                              triggerRef.current?.focus();
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-accent-soft text-fg'
                                : isActive
                                  ? 'bg-hover text-fg'
                                  : 'text-fg-muted hover:bg-hover hover:text-fg'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                {opt.dotClassName && (
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClassName}`} />
                                )}
                                <span
                                  className={`text-xs truncate ${
                                    isSelected ? 'font-semibold text-fg' : 'font-medium text-fg'
                                  }`}
                                >
                                  {opt.label}
                                </span>
                              </div>
                              {opt.description && (
                                <div className="text-[11px] text-fg-subtle font-mono truncate mt-0.5 pl-3.5">
                                  {opt.description}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {opt.rightLabel && (
                                <span className="text-[11px] font-mono tabular-nums text-fg-muted whitespace-nowrap">
                                  {opt.rightLabel}
                                </span>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5 text-fg shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
