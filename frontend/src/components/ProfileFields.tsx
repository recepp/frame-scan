import React, { useMemo } from 'react';
import type { PVCProfile } from '../types';
import { PROFILE_COLORS } from '../types';
import { CustomSelect, type SelectOption } from './CustomSelect';

export const profileLabel = (p?: PVCProfile | null) => (p ? `${p.brand} ${p.model}` : 'Seçilmedi');

interface ProfileSelectProps {
  profiles: PVCProfile[];
  value: number | null;
  onChange: (id: number | null) => void;
  /** Adds an empty "no default" option (used for project defaults). */
  allowEmpty?: boolean;
  className?: string;
  id?: string;
}

/** Profile series picker grouped by material. */
export const ProfileSelect: React.FC<ProfileSelectProps> = ({
  profiles,
  value,
  onChange,
  allowEmpty = false,
  className = '',
  id,
}) => {
  const options = useMemo<SelectOption<string>[]>(() => {
    const list: SelectOption<string>[] = [];
    if (allowEmpty) {
      list.push({
        value: '',
        label: 'Her pencerede seçilsin',
        description: 'Varsayılan profil atanmaz',
      });
    }
    const pvc = profiles.filter((p) => p.material !== 'Alüminyum');
    const alu = profiles.filter((p) => p.material === 'Alüminyum');
    for (const p of pvc) {
      list.push({
        value: String(p.id),
        label: `${p.brand} ${p.model}`,
        description: `${p.system_depth_mm} mm · ${p.glass_thickness}`,
        group: 'PVC',
        dotClassName: 'bg-accent',
      });
    }
    for (const p of alu) {
      list.push({
        value: String(p.id),
        label: `${p.brand} ${p.model}`,
        description: `${p.system_depth_mm} mm · ${p.glass_thickness}`,
        group: 'Alüminyum',
        dotClassName: 'bg-amber-500',
      });
    }
    return list;
  }, [profiles, allowEmpty]);

  return (
    <CustomSelect
      id={id}
      options={options}
      value={value !== null ? String(value) : ''}
      onChange={(next) => onChange(next ? Number(next) : null)}
      placeholder="Profil serisi seçin..."
      className={className}
    />
  );
};

interface ColorSwatchesProps {
  value: string;
  onChange: (code: string) => void;
  size?: 'sm' | 'md';
}

export const ColorSwatches: React.FC<ColorSwatchesProps> = ({ value, onChange, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Profil rengi">
      {PROFILE_COLORS.map((c) => {
        const active = value === c.code;
        return (
          <button
            key={c.code}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(c.code)}
            title={c.ral ? `${c.label} (RAL ${c.ral})` : c.label}
            data-testid={`color-${c.code}`}
            className={`${dim} rounded-md cursor-pointer transition-shadow ring-offset-2 ring-offset-surface ${
              active ? 'ring-2 ring-fg' : 'ring-1 ring-line-strong hover:ring-fg-subtle'
            }`}
            style={{ backgroundColor: c.hex }}
          >
            <span className="sr-only">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
};
