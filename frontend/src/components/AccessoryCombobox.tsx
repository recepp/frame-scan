import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { AccessoryCatalogItem } from '../types';
import { fieldSm } from '../ui';

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

const unitLabel = (u: string) => {
  if (u === 'mtul') return 'mtül';
  if (u === 'm2') return 'm²';
  return 'adet';
};

interface AccessoryComboboxProps {
  catalog: AccessoryCatalogItem[];
  value: string;
  selectedCode: string;
  onChangeText: (text: string) => void;
  onSelectCatalog: (item: AccessoryCatalogItem) => void;
  placeholder?: string;
}

export const AccessoryCombobox: React.FC<AccessoryComboboxProps> = ({
  catalog,
  value,
  selectedCode,
  onChangeText,
  onSelectCatalog,
  placeholder = 'Aksesuar seçin veya adını yazın...',
}) => {
  const [open, setOpen] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFilterActive(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const grouped = useMemo(() => {
    const q = filterActive ? value.trim().toLocaleLowerCase('tr') : '';
    const groups: { label: string; items: AccessoryCatalogItem[] }[] = [];
    const map = new Map<string, AccessoryCatalogItem[]>();

    for (const item of catalog) {
      if (
        q &&
        !item.name.toLocaleLowerCase('tr').includes(q) &&
        !(item.category_label || '').toLocaleLowerCase('tr').includes(q)
      ) {
        continue;
      }
      const key = item.category_label || 'Diğer';
      let list = map.get(key);
      if (!list) {
        list = [];
        map.set(key, list);
        groups.push({ label: key, items: list });
      }
      list.push(item);
    }
    return groups;
  }, [catalog, value, filterActive]);

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setFilterActive(false);
          }}
          onChange={(e) => {
            onChangeText(e.target.value);
            setOpen(true);
            setFilterActive(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setFilterActive(false);
            }
          }}
          className={`${fieldSm} pr-8`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Kataloğu aç"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open) {
              setOpen(false);
              setFilterActive(false);
            } else {
              setOpen(true);
              setFilterActive(false);
              inputRef.current?.focus();
            }
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md inline-flex items-center justify-center text-fg-subtle hover:text-fg cursor-pointer transition-colors"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 max-h-72 overflow-y-auto rounded-2xl bg-surface border border-line/90 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.2)] dark:shadow-[0_14px_40px_-10px_rgba(0,0,0,0.65)] p-1.5 z-50 animate-[fs-fade_120ms_ease-out]">
          {grouped.length === 0 ? (
            <div className="px-3 py-2.5 text-[11px] text-fg-muted">
              Katalogda eşleşme yok —{' '}
              <span className="font-semibold text-fg">“{value.trim()}”</span> özel kalem olarak
              eklenecek.
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.label} className="mb-1 last:mb-0">
                <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-fg-subtle">
                  {g.label}
                </div>
                <div className="space-y-0.5">
                  {g.items.map((item) => {
                    const isSelected =
                      selectedCode === item.code &&
                      value.trim().toLocaleLowerCase('tr') ===
                        item.name.trim().toLocaleLowerCase('tr');
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onSelectCatalog(item);
                          setOpen(false);
                          setFilterActive(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-accent-soft/80 text-fg font-semibold'
                            : 'text-fg hover:bg-hover'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5 min-w-0">
                          {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-fg-muted shrink-0">
                          {fmtTL(item.default_price)} ₺/{unitLabel(item.unit)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
