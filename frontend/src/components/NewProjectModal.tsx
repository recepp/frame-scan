import React, { useEffect, useState } from 'react';
import { X, FolderPlus } from 'lucide-react';
import type { PVCProfile } from '../types';
import { DEFAULT_COLOR_CODE, profileColor } from '../types';
import { ColorSwatches, ProfileSelect } from './ProfileFields';
import { btn, field, label } from '../ui';

interface NewProjectModalProps {
  profiles: PVCProfile[];
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    customer: string;
    address: string;
    floor_count: number;
    profile_price_per_mtul: number;
    glass_price_per_m2: number;
    vat_rate: number;
    default_profile_id: number | null;
    default_color: string;
  }) => Promise<void>;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  profiles,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [customer, setCustomer] = useState('');
  const [address, setAddress] = useState('');
  const [floorCount, setFloorCount] = useState(3);
  const [profilePrice, setProfilePrice] = useState(550);
  const [glassPrice, setGlassPrice] = useState(1200);
  const [selectedProfileId, setSelectedProfileId] = useState<number>(profiles[0]?.id ?? 1);
  const [selectedColor, setSelectedColor] = useState<string>(DEFAULT_COLOR_CODE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profiles.length > 0 && !profiles.some((p) => p.id === selectedProfileId)) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        customer: customer.trim(),
        address: address.trim(),
        floor_count: Math.max(1, Math.min(50, Number(floorCount) || 3)),
        profile_price_per_mtul: Math.max(0, Number(profilePrice) || 0),
        glass_price_per_m2: Math.max(0, Number(glassPrice) || 0),
        vat_rate: 20,
        default_profile_id: selectedProfileId || profiles[0]?.id || null,
        default_color: selectedColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şantiye oluşturulamadı');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 dark:bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-[fs-fade_140ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-surface border border-line rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto animate-[fs-pop_160ms_ease-out]">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between bg-inset/60">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center">
              <FolderPlus className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-fg">Yeni Şantiye Oluştur</h3>
              <p className="text-[11px] text-fg-muted">Yeni şantiye ve proje bilgilerini girin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-hover cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className={label}>Şantiye / Proje Adı *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              placeholder="Örn: Kartal Rezidans B Blok"
              className={field}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Müşteri / Firma</label>
              <input
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Örn: Yenikule İnşaat"
                className={field}
              />
            </div>
            <div>
              <label className={label}>Adres / İlçe</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Örn: Kadıköy, İstanbul"
                className={field}
              />
            </div>
          </div>

          <div>
            <label className={label}>Marka &amp; Profil Serisi *</label>
            <ProfileSelect
              profiles={profiles}
              value={selectedProfileId}
              onChange={(id) => {
                if (id) setSelectedProfileId(id);
              }}
            />
            <p className="text-[11px] text-fg-subtle mt-1">
              Bu belge içindeki tüm pencere ve kapılarda bu marka/seri geçerli olur.
            </p>
          </div>

          <div>
            <label className={label}>
              Varsayılan Profil Rengi: <span className="text-fg">{profileColor(selectedColor).label}</span>
            </label>
            <ColorSwatches value={selectedColor} onChange={setSelectedColor} size="sm" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={label}>Kat Sayısı</label>
              <input
                type="number"
                min={1}
                max={50}
                value={floorCount}
                onChange={(e) => setFloorCount(Number(e.target.value))}
                className={`${field} text-center tabular-nums`}
              />
            </div>
            <div>
              <label className={label}>Profil (₺/mtül)</label>
              <input
                type="number"
                min={0}
                step="10"
                value={profilePrice}
                onChange={(e) => setProfilePrice(Number(e.target.value))}
                className={`${field} tabular-nums`}
              />
            </div>
            <div>
              <label className={label}>Cam (₺/m²)</label>
              <input
                type="number"
                min={0}
                step="10"
                value={glassPrice}
                onChange={(e) => setGlassPrice(Number(e.target.value))}
                className={`${field} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex items-center justify-end pt-2 border-t border-line">
            <button type="submit" disabled={submitting} className={btn.accent}>
              <FolderPlus className="w-3.5 h-3.5" />
              {submitting ? 'Oluşturuluyor...' : 'Şantiyeyi Oluştur'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
