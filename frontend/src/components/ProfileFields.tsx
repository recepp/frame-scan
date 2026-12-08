import React from 'react';
import type { PVCProfile } from '../types';
import { PROFILE_COLORS } from '../types';
import { field } from '../ui';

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
  className = field,
  id,
}) => {
  const pvc = profiles.filter((p) => p.material !== 'Alüminyum');
  const alu = profiles.filter((p) => p.material === 'Alüminyum');
  const option = (p: PVCProfile) => (
    <option key={p.id} value={p.id}>
      {p.brand} {p.model} · {p.system_depth_mm} mm · {p.glass_thickness}
    </option>
  );
  return (
    <select
      id={id}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      className={className}
    >
      {allowEmpty && <option value="">Her pencerede seçilsin</option>}
      {pvc.length > 0 && <optgroup label="PVC">{pvc.map(option)}</optgroup>}
      {alu.length > 0 && <optgroup label="Alüminyum">{alu.map(option)}</optgroup>}
    </select>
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
