import React, { useEffect, useState } from 'react';
import { X, Pencil, Save, Trash2 } from 'lucide-react';
import type { Project, PVCProfile } from '../types';
import { DEFAULT_COLOR_CODE, profileColor } from '../types';
import { ColorSwatches, ProfileSelect } from './ProfileFields';
import { btn, field, label, modal } from '../ui';

export interface UpdateProjectPayload {
  name: string;
  customer: string;
  address: string;
  profile_price_per_mtul: number;
  glass_price_per_m2: number;
  panel_price_per_m2: number;
  vat_rate: number;
  default_profile_id: number | null;
  default_color: string;
}

interface EditProjectModalProps {
  project: Project;
  profiles: PVCProfile[];
  onClose: () => void;
  onSave: (projectId: number, payload: UpdateProjectPayload) => Promise<void>;
  onDelete: (project: Project) => Promise<boolean>;
}

export const EditProjectModal: React.FC<EditProjectModalProps> = ({
  project,
  profiles,
  onClose,
  onSave,
  onDelete,
}) => {
  const [customer, setCustomer] = useState(project.name || project.customer || '');
  const [address, setAddress] = useState(project.address || '');
  const [profilePrice, setProfilePrice] = useState(project.profile_price_per_mtul ?? 550);
  const [glassPrice, setGlassPrice] = useState(project.glass_price_per_m2 ?? 1200);
  const [panelPrice, setPanelPrice] = useState(project.panel_price_per_m2 ?? 650);
  const [vatRate, setVatRate] = useState(project.vat_rate ?? 20);
  const [selectedProfileId, setSelectedProfileId] = useState<number>(
    project.default_profile_id ?? profiles[0]?.id ?? 1
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    project.default_color || DEFAULT_COLOR_CODE
  );
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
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
      await onSave(project.id, {
        name: customerName,
        customer: customerName,
        address: address.trim(),
        profile_price_per_mtul: Math.max(0, Number(profilePrice) || 0),
        glass_price_per_m2: Math.max(0, Number(glassPrice) || 0),
        panel_price_per_m2: Math.max(0, Number(panelPrice) || 0),
        vat_rate: Math.min(100, Math.max(0, Number(vatRate) || 0)),
        default_profile_id: selectedProfileId || profiles[0]?.id || null,
        default_color: selectedColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje güncellenemedi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async () => {
    setDeleting(true);
    setError(null);
    try {
      const deleted = await onDelete(project);
      if (deleted) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje silinemedi');
    } finally {
      setDeleting(false);
    }
  };

  const busy = submitting || deleting;

  return (
    <div
      className={modal.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className={`${modal.panel} max-w-lg`}>
        <div className={modal.header}>
          <div className="flex items-center gap-3 min-w-0">
            <span className={modal.iconBadge}>
              <Pencil className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-fg leading-tight">Proje Ayarlarını Düzenle</h3>
              <p className="hidden sm:block text-xs text-fg-muted mt-0.5 truncate">
                Müşteri, profil ve fiyat bilgilerini güncelleyin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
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
                Yeni eklenen pencere ve kapılarda bu varsayılan marka/seri kullanılır.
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
            <div>
              <label className={label}>Panel Birim Fiyatı (₺/m²)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={panelPrice}
                onChange={(e) => setPanelPrice(Number(e.target.value))}
                className={`${field} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={label}>KDV Oranı (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value))}
                className={`${field} font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>

        <div className={modal.footer}>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteClick}
            aria-label={deleting ? 'Siliniyor...' : 'Projeyi Sil'}
            title={deleting ? 'Siliniyor...' : 'Projeyi Sil'}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium h-9.5 max-sm:w-9.5 max-sm:px-0 sm:px-3.5 text-red-600 dark:text-red-400 bg-red-500/8 hover:bg-red-500/15 border border-red-500/20 transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">{deleting ? 'Siliniyor...' : 'Projeyi Sil'}</span>
          </button>

          <button
            type="submit"
            disabled={busy}
            aria-label={submitting ? 'Kaydediliyor...' : 'Kaydet'}
            title={submitting ? 'Kaydediliyor...' : 'Kaydet'}
            className={`${btn.accent} h-9.5 max-sm:w-9.5 max-sm:px-0 sm:px-5`}
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">{submitting ? 'Kaydediliyor...' : 'Kaydet'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
