import React, { useState } from 'react';
import { Pencil, SlidersHorizontal } from 'lucide-react';
import type { Project, PVCProfile } from '../types';
import { DEFAULT_COLOR_CODE, profileColor } from '../types';
import { btn, caption } from '../ui';
import { ColorSwatches, ProfileSelect, profileLabel } from './ProfileFields';

interface ProjectDefaultsBarProps {
  project: Project;
  profiles: PVCProfile[];
  onSave: (payload: { default_profile_id: number | null; default_color: string }) => Promise<void>;
}

/** Shows and edits the profile series and colour that new windows of the project start with. */
export const ProjectDefaultsBar: React.FC<ProjectDefaultsBarProps> = ({ project, profiles, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [profileId, setProfileId] = useState<number | null>(project.default_profile_id ?? null);
  const [color, setColor] = useState(project.default_color || DEFAULT_COLOR_CODE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = profiles.find((p) => p.id === project.default_profile_id) ?? null;
  const currentColor = profileColor(project.default_color);

  const startEdit = () => {
    setProfileId(project.default_profile_id ?? null);
    setColor(project.default_color || DEFAULT_COLOR_CODE);
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({ default_profile_id: profileId, default_color: color });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Varsayılan Seri
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-line text-fg">
            <span className="text-fg-subtle">Profil:</span>
            <span className="font-semibold">{current ? profileLabel(current) : 'Seçilmedi'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-line text-fg">
            <span className="text-fg-subtle">Renk:</span>
            <span
              className="inline-block w-3 h-3 rounded-sm ring-1 ring-line-strong"
              style={{ backgroundColor: currentColor.hex }}
            />
            <span className="font-semibold">{currentColor.label}</span>
          </span>
        </div>
        <button type="button" onClick={startEdit} className={`${btn.ghost} h-7.5 px-2.5 text-accent hover:bg-accent-soft`}>
          <Pencil className="w-3 h-3" /> Değiştir
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1 min-w-0 sm:max-w-sm">
        <div className={`${caption} mb-1.5`}>Varsayılan profil serisi</div>
        <ProfileSelect profiles={profiles} value={profileId} onChange={setProfileId} allowEmpty />
      </div>
      <div>
        <div className={`${caption} mb-1.5`}>Varsayılan renk</div>
        <ColorSwatches value={color} onChange={setColor} size="sm" />
      </div>
      <div className="flex items-center gap-2 sm:ml-auto">
        {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
        <button type="button" onClick={() => setEditing(false)} className={btn.ghost}>
          Vazgeç
        </button>
        <button type="button" onClick={save} disabled={saving} className={btn.accent}>
          {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </div>
    </div>
  );
};
