import React, { useMemo, useState } from 'react';
import { X, SlidersHorizontal, Save, RotateCcw, Package, Layers } from 'lucide-react';
import type { AccessoryCatalogItem, PricingDefaults } from '../types';
import { btn, field, fieldSm, label, modal } from '../ui';

const SYSTEM_BASE_DEFAULTS = {
  profile_price_per_mtul: 550,
  glass_price_per_m2: 1200,
  panel_price_per_m2: 650,
  vat_rate: 20,
};

const SYSTEM_ACCESSORY_PRICES: Record<string, number> = {
  menteseli_sineklik: 750,
  plise_sineklik: 1350,
  surme_sineklik: 1600,
  panjur_manuel: 2600,
  panjur_motorlu: 3800,
  denizlik_mermer: 650,
  denizlik_aluminyum: 450,
  denizlik_pvc: 320,
  wc_kilit_kol: 650,
  barelli_kilit_kol: 1150,
  aluminyum_esik: 420,
  havalandirma_menfez: 280,
  agir_mentese_3d: 550,
  'kapi_kapatıcı': 1450,
  cocuk_kilidi: 220,
  cift_acilim_mekanizma: 480,
  montaj_sarf: 350,
};

const unitLabel = (u: string) => {
  if (u === 'mtul') return 'mtül';
  if (u === 'm2') return 'm²';
  return 'adet';
};

interface DefaultPricesModalProps {
  defaults: PricingDefaults;
  accessoryCatalog: AccessoryCatalogItem[];
  onClose: () => void;
  onSave: (payload: PricingDefaults) => Promise<void>;
}

type ModalTab = 'general' | 'accessories';

export const DefaultPricesModal: React.FC<DefaultPricesModalProps> = ({
  defaults,
  accessoryCatalog,
  onClose,
  onSave,
}) => {
  const [tab, setTab] = useState<ModalTab>('general');
  const [profilePrice, setProfilePrice] = useState(defaults.profile_price_per_mtul);
  const [glassPrice, setGlassPrice] = useState(defaults.glass_price_per_m2);
  const [panelPrice, setPanelPrice] = useState(defaults.panel_price_per_m2);
  const [vatRate, setVatRate] = useState(defaults.vat_rate);
  const [accPrices, setAccPrices] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of accessoryCatalog) {
      map[item.code] = defaults.accessory_prices?.[item.code] ?? item.default_price;
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groupedAccessories = useMemo(() => {
    const groups: { label: string; items: AccessoryCatalogItem[] }[] = [];
    const byLabel = new Map<string, AccessoryCatalogItem[]>();
    for (const item of accessoryCatalog) {
      const key = item.category_label || 'Diğer';
      let list = byLabel.get(key);
      if (!list) {
        list = [];
        byLabel.set(key, list);
        groups.push({ label: key, items: list });
      }
      list.push(item);
    }
    return groups;
  }, [accessoryCatalog]);

  const handleReset = () => {
    setProfilePrice(SYSTEM_BASE_DEFAULTS.profile_price_per_mtul);
    setGlassPrice(SYSTEM_BASE_DEFAULTS.glass_price_per_m2);
    setPanelPrice(SYSTEM_BASE_DEFAULTS.panel_price_per_m2);
    setVatRate(SYSTEM_BASE_DEFAULTS.vat_rate);
    const resetAcc: Record<string, number> = {};
    for (const item of accessoryCatalog) {
      resetAcc[item.code] = SYSTEM_ACCESSORY_PRICES[item.code] ?? item.default_price;
    }
    setAccPrices(resetAcc);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const cleanedAcc: Record<string, number> = {};
      for (const item of accessoryCatalog) {
        cleanedAcc[item.code] = Math.max(0, Number(accPrices[item.code]) || 0);
      }
      await onSave({
        profile_price_per_mtul: Math.max(0, Number(profilePrice) || 0),
        glass_price_per_m2: Math.max(0, Number(glassPrice) || 0),
        panel_price_per_m2: Math.max(0, Number(panelPrice) || 0),
        vat_rate: Math.min(100, Math.max(0, Number(vatRate) || 0)),
        accessory_prices: cleanedAcc,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Varsayılan fiyatlar kaydedilemedi');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={modal.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className={`${modal.panel} max-w-2xl`}>
        <div className={modal.header}>
          <div className="flex items-center gap-3 min-w-0">
            <span className={modal.iconBadge}>
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-fg leading-tight">Varsayılan Fiyatlar</h3>
              <p className="text-xs text-fg-muted mt-0.5 truncate">
                Yeni projeler ve aksesuarlar için başlangıç fiyatlarını ayarlayın
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Kapat"
            className={modal.closeBtn}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 sm:px-6 pt-3.5 pb-0 border-b border-line/70 flex items-center gap-1.5 bg-surface shrink-0">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer -mb-px ${
              tab === 'general'
                ? 'border-accent text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Profil, Cam &amp; KDV
          </button>
          <button
            type="button"
            onClick={() => setTab('accessories')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer -mb-px ${
              tab === 'accessories'
                ? 'border-accent text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Aksesuarlar ({accessoryCatalog.length})
          </button>
        </div>

        <div className={modal.body}>
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          {tab === 'general' ? (
            <div className="space-y-4">
              <p className="text-xs text-fg-muted">
                Bu fiyatlar yeni bir proje oluşturduğunuzda otomatik olarak gelir. Mevcut projelerin fiyatları değişmez.
              </p>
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
                  <label className={label}>Panel / Lambri Birim Fiyatı (₺/m²)</label>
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
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-fg-muted">
                Pencere, kapı veya proje aksesuarı eklerken kullanılacak varsayılan birim fiyatları belirleyin.
              </p>
              {groupedAccessories.map((group) => (
                <div
                  key={group.label}
                  className="rounded-2xl border border-line/70 bg-inset/35 overflow-hidden"
                >
                  <div className="px-3.5 py-2 border-b border-line/60 bg-inset/60 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                    {group.label}
                  </div>
                  <div className="divide-y divide-line/50">
                    {group.items.map((item) => (
                      <div
                        key={item.code}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-fg truncate">{item.name}</div>
                          <div className="text-[11px] text-fg-subtle">
                            Birim: {unitLabel(item.unit)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={accPrices[item.code] ?? item.default_price}
                            onChange={(e) =>
                              setAccPrices((prev) => ({
                                ...prev,
                                [item.code]: Number(e.target.value),
                              }))
                            }
                            className={`${fieldSm} w-28 text-right font-mono tabular-nums`}
                          />
                          <span className="text-[11px] text-fg-subtle w-10">
                            ₺/{unitLabel(item.unit)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={modal.footer}>
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className={btn.ghost}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Varsayılanlara Sıfırla
          </button>

          <button type="submit" disabled={saving} className={`${btn.accent} h-9 px-5`}>
            <Save className="w-4 h-4" />
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
};
