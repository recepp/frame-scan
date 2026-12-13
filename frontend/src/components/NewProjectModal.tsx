import React, { useEffect, useState } from 'react';
import { X, FolderPlus } from 'lucide-react';
import type { PricingDefaults, PVCProfile } from '../types';
import { DEFAULT_COLOR_CODE, profileColor } from '../types';
import { ColorSwatches, ProfileSelect } from './ProfileFields';
import { btn, field, label, modal } from '../ui';

interface NewProjectModalProps {
  profiles: PVCProfile[];
  pricingDefaults?: PricingDefaults | null;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    customer: string;
    address: string;
    profile_price_per_mtul: number;
    glass_price_per_m2: number;
    panel_price_per_m2: number;
    vat_rate: number;
    default_profile_id: number | null;
    default_color: string;
  }) => Promise<void>;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  profiles,
  pricingDefaults,
  onClose,
  onCreate,
}) => {
  const [customer, setCustomer] = useState('');
  const [address, setAddress] = useState('');
  const [profilePrice, setProfilePrice] = useState(
    pricingDefaults?.profile_price_per_mtul ?? 550
  );
  const [glassPrice, setGlassPrice] = useState(
    pricingDefaults?.glass_price_per_m2 ?? 1200
  );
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
    const customerName = customer.trim();
    if (!customerName) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: customerName,
        customer: customerName,
        address: address.trim(),
        profile_price_per_mtul: Math.max(0, Number(profilePrice) || 0),
        glass_price_per_m2: Math.max(0, Number(glassPrice) || 0),
        panel_price_per_m2: pricingDefaults?.panel_price_per_m2 ?? 650,
        vat_rate: pricingDefaults?.vat_rate ?? 20,
        default_profile_id: selectedProfileId || profiles[0]?.id || null,
        default_color: selectedColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje oluşturulamadı');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={modal.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className={`${modal.panel} max-w-lg`}>
        <div className={modal.header}>
          <div className="flex items-center gap-3 min-w-0">
            <span className={modal.iconBadge}>
              <FolderPlus className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-fg leading-tight">Yeni Proje Oluştur</h3>
              <p className="text-xs text-fg-muted mt-0.5 truncate">Müşteri ve proje bilgilerini girin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className={modal.closeBtn}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={modal.body}>
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={label}>Müşteri / Firma *</label>
              <input
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                required
                autoFocus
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

          <div className="p-3.5 rounded-2xl bg-inset/45 border border-line/70 space-y-3.5">
            <div>
              <label className={label}>Marka &amp; Profil Serisi *</label>
              <ProfileSelect
                profiles={profiles}
                value={selectedProfileId}
                onChange={(id) => {
                  if (id) setSelectedProfileId(id);
                }}
              />
              <p className="text-[11px] text-fg-subtle mt-1.5">
                Bu belge içindeki tüm pencere ve kapılarda bu marka/seri geçerli olur.
              </p>
            </div>

            <div>
              <label className={label}>
                Varsayılan Profil Rengi:{' '}
                <span className="font-semibold text-fg">{profileColor(selectedColor).label}</span>
              </label>
              <ColorSwatches value={selectedColor} onChange={setSelectedColor} size="sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={label}>Profil Birim Fiyatı (₺/mtül)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={profilePrice}
                onChange={(e) => setProfilePrice(Number(e.target.value))}
                className={`${field} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={label}>Cam Birim Fiyatı (₺/m²)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={glassPrice}
                onChange={(e) => setGlassPrice(Number(e.target.value))}
                className={`${field} font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>

        <div className={`${modal.footer} justify-end`}>
          <button type="submit" disabled={submitting} className={`${btn.accent} h-9.5 px-5`}>
            <FolderPlus className="w-4 h-4" />
            {submitting ? 'Oluşturuluyor...' : 'Projeyi Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
};
