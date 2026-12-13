import React, { useEffect, useState } from 'react';
import { Receipt, Save, Check } from 'lucide-react';
import { btn, card, fieldSm } from '../ui';
import type { ProjectSummary } from '../types';

interface PricingSummaryCardProps {
  summary: ProjectSummary;
  readOnly?: boolean;
  onUpdatePricing?: (payload: {
    glass_price_per_m2: number;
    panel_price_per_m2?: number;
    profile_price_per_mtul: number;
    vat_rate: number;
    accessory_prices?: { name: string; unit: string; unit_price: number }[];
  }) => Promise<void>;
}

const accKey = (desc: string, unit: string, unitPrice: number) =>
  `${desc}|||${unit}|||${unitPrice}`;

const unitLabel = (u: string) => {
  if (u === 'mtul') return 'mtül';
  if (u === 'm2') return 'm²';
  return u;
};

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

export const PricingSummaryCard: React.FC<PricingSummaryCardProps> = ({
  summary,
  readOnly = false,
  onUpdatePricing,
}) => {
  const [profilePrice, setProfilePrice] = useState(summary.project.profile_price_per_mtul);
  const [glassPrice, setGlassPrice] = useState(summary.project.glass_price_per_m2);
  const [panelPrice, setPanelPrice] = useState(summary.project.panel_price_per_m2 ?? 650);
  const [vatRate, setVatRate] = useState(summary.project.vat_rate);
  const [accPrices, setAccPrices] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of summary.pricing.accessory_items ?? []) {
      map[accKey(item.description, item.unit, item.unit_price)] = item.unit_price;
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setProfilePrice(summary.project.profile_price_per_mtul);
    setGlassPrice(summary.project.glass_price_per_m2);
    setPanelPrice(summary.project.panel_price_per_m2 ?? 650);
    setVatRate(summary.project.vat_rate);
  }, [
    summary.project.id,
    summary.project.profile_price_per_mtul,
    summary.project.glass_price_per_m2,
    summary.project.panel_price_per_m2,
    summary.project.vat_rate,
  ]);

  useEffect(() => {
    const map: Record<string, number> = {};
    for (const item of summary.pricing.accessory_items ?? []) {
      map[accKey(item.description, item.unit, item.unit_price)] = item.unit_price;
    }
    setAccPrices(map);
  }, [summary.project.id, summary.pricing.accessory_items]);

  const savePricing = async () => {
    if (!onUpdatePricing) return;
    setSaving(true);
    setSaveError(null);
    try {
      const accessory_prices = (summary.pricing.accessory_items ?? [])
        .map((item) => {
          const key = accKey(item.description, item.unit, item.unit_price);
          const nextPrice = Math.max(0, Number(accPrices[key] ?? item.unit_price) || 0);
          return {
            name: item.description,
            unit: item.unit,
            unit_price: nextPrice,
            changed: nextPrice !== item.unit_price,
          };
        })
        .filter((x) => x.changed)
        .map(({ name, unit, unit_price }) => ({ name, unit, unit_price }));
      await onUpdatePricing({
        profile_price_per_mtul: Math.max(0, Number(profilePrice) || 0),
        glass_price_per_m2: Math.max(0, Number(glassPrice) || 0),
        panel_price_per_m2: Math.max(0, Number(panelPrice) || 0),
        vat_rate: Math.min(100, Math.max(0, Number(vatRate) || 0)),
        accessory_prices,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Fiyatlar güncellenemedi');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePricing();
  };

  const { pricing } = summary;
  const r2 = (v: number) => Math.round(v * 100) / 100;

  const liveItems = pricing.items.map((item) => {
    if (readOnly || !onUpdatePricing) return item;
    let unitPrice = item.unit_price;
    if (item.unit === 'mtül') {
      unitPrice = Math.max(0, Number(profilePrice) || 0);
    } else if (item.description.includes('Cam')) {
      unitPrice = Math.max(0, Number(glassPrice) || 0);
    } else if (item.description.includes('Panel')) {
      unitPrice = Math.max(0, Number(panelPrice) || 0);
    }
    return {
      ...item,
      unit_price: unitPrice,
      total_price: r2(item.quantity * unitPrice),
    };
  });

  const liveBaseSubtotal = r2(liveItems.reduce((s, it) => s + it.total_price, 0));
  const liveAccSubtotal = r2(
    (pricing.accessory_items ?? []).reduce((s, item) => {
      const key = accKey(item.description, item.unit, item.unit_price);
      const uPrice =
        !readOnly && onUpdatePricing
          ? Math.max(0, Number(accPrices[key] ?? item.unit_price) || 0)
          : item.unit_price;
      return s + r2(item.quantity * uPrice);
    }, 0)
  );
  const liveSubtotal = r2(liveBaseSubtotal + liveAccSubtotal);
  const effectiveVatRate =
    !readOnly && onUpdatePricing
      ? Math.min(100, Math.max(0, Number(vatRate) || 0))
      : pricing.vat_rate;
  const liveVatAmount = r2((liveSubtotal * effectiveVatRate) / 100);
  const liveGrandTotal = r2(liveSubtotal + liveVatAmount);

  const isDirty =
    !readOnly &&
    Boolean(onUpdatePricing) &&
    (Number(profilePrice) !== summary.project.profile_price_per_mtul ||
      Number(glassPrice) !== summary.project.glass_price_per_m2 ||
      Number(panelPrice) !== (summary.project.panel_price_per_m2 ?? 650) ||
      Number(vatRate) !== summary.project.vat_rate ||
      (pricing.accessory_items ?? []).some(
        (item) =>
          (accPrices[accKey(item.description, item.unit, item.unit_price)] ?? item.unit_price) !==
          item.unit_price
      ));

  return (
    <div className={`${card} overflow-hidden`}>
      <div className="px-4 sm:px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex w-9 h-9 rounded-xl bg-accent-soft text-accent items-center justify-center shrink-0">
            <Receipt className="w-4.5 h-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-fg tracking-tight">
              Fiyat Teklifi &amp; Metraj Tablosu
            </h3>
            <p className="text-xs text-fg-muted mt-0.5 font-mono flex flex-col sm:block">
              <span>Profil: {fmtTL(pricing.total_profile_mtul)} mtül</span>
              <span className="hidden sm:inline"> · </span>
              <span>Net Cam: {fmtTL(summary.total_glass_area_m2)} m²</span>
            </p>
          </div>
        </div>

        {!readOnly && onUpdatePricing && (
          <form
            onSubmit={handleSave}
            className="grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-2 w-full lg:w-auto"
          >
            <div className="sm:flex-initial">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Profil (₺/mtül)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={profilePrice}
                onChange={(e) => setProfilePrice(Number(e.target.value))}
                className={`${fieldSm} sm:w-28 tabular-nums`}
              />
            </div>
            <div className="sm:flex-initial">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Cam (₺/m²)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={glassPrice}
                onChange={(e) => setGlassPrice(Number(e.target.value))}
                className={`${fieldSm} sm:w-28 tabular-nums`}
              />
            </div>
            <div className="sm:flex-initial">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Panel (₺/m²)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={panelPrice}
                onChange={(e) => setPanelPrice(Number(e.target.value))}
                className={`${fieldSm} sm:w-24 tabular-nums`}
              />
            </div>
            <div className="sm:w-20">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                KDV (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value))}
                className={`${fieldSm} tabular-nums`}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className={`w-full sm:w-auto ${
                saved
                  ? `${btn.secondary} border-emerald-500/40 text-emerald-700 dark:text-emerald-300`
                  : isDirty
                  ? btn.accent
                  : btn.secondary
              }`}
            >
              {saved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Güncellendi
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Kaydediliyor...' : 'Güncelle'}
                </>
              )}
            </button>
          </form>
        )}
      </div>

      {saveError && (
        <div className="mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
          {saveError}
        </div>
      )}

      {/* Pricing Line Items — compact list on phones so the total stays visible */}
      <ul className="sm:hidden divide-y divide-line/70 text-xs">
        {pricing.items.length === 0 && (pricing.accessory_items?.length ?? 0) === 0 ? (
          <li className="px-4 py-8 text-center text-fg-subtle">
            Maliyet hesabı için projeye pencere, kapı veya aksesuar ekleyin.
          </li>
        ) : (
          <>
            {liveItems.map((item, idx) => (
              <li key={`m-i-${idx}`} className="px-3.5 py-2.5 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-fg font-semibold leading-snug min-w-0">
                    {item.description}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                    {fmtTL(item.total_price)} TL
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-fg-muted tabular-nums">
                  <span className="whitespace-nowrap">
                    {fmtTL(item.quantity)} {item.unit}
                  </span>
                  <span className="whitespace-nowrap">
                    × {fmtTL(item.unit_price)} TL
                  </span>
                </div>
              </li>
            ))}
            {(pricing.accessory_items?.length ?? 0) > 0 && (
              <>
                <li className="px-3.5 py-1.5 bg-inset/60 text-[10px] font-bold uppercase tracking-[0.06em] text-fg-subtle">
                  Aksesuar &amp; Ek Kalemler
                </li>
                {(pricing.accessory_items ?? []).map((item, idx) => {
                  const key = accKey(item.description, item.unit, item.unit_price);
                  const currentUnitPrice = accPrices[key] ?? item.unit_price;
                  const liveTotal = Math.round(item.quantity * currentUnitPrice * 100) / 100;
                  return (
                    <li key={`m-a-${idx}`} className="px-3.5 py-2.5 space-y-1.5 bg-inset/20">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-fg font-semibold leading-snug min-w-0">
                          {item.description}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                          {fmtTL(liveTotal)} TL
                        </span>
                      </div>
                      {!readOnly && onUpdatePricing ? (
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-fg-muted tabular-nums">
                          <span className="whitespace-nowrap">
                            {fmtTL(item.quantity)} {unitLabel(item.unit)} ×
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={currentUnitPrice}
                              onChange={(e) =>
                                setAccPrices((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void savePricing();
                                }
                              }}
                              className={`${fieldSm} max-w-24 h-7 text-right font-mono tabular-nums`}
                            />
                            <span className="whitespace-nowrap">TL</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-fg-muted tabular-nums">
                          <span className="whitespace-nowrap">
                            {fmtTL(item.quantity)} {unitLabel(item.unit)}
                          </span>
                          <span className="whitespace-nowrap">
                            × {fmtTL(item.unit_price)} TL
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </>
            )}
          </>
        )}
      </ul>

      {/* Pricing Line Items Table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-inset/80 text-fg-subtle border-b border-line uppercase text-[11px] tracking-[0.04em]">
            <tr>
              <th className="px-5 py-3 font-semibold">Açıklama</th>
              <th className="px-4 py-3 font-semibold text-right">Metraj</th>
              <th className="px-3 py-3 font-semibold text-center">Birim</th>
              <th className="px-4 py-3 font-semibold text-right">Birim Tutar</th>
              <th className="px-5 py-3 font-semibold text-right">Toplam Tutar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {pricing.items.length === 0 && (pricing.accessory_items?.length ?? 0) === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-fg-subtle">
                  Maliyet hesabı için projeye pencere, kapı veya aksesuar ekleyin.
                </td>
              </tr>
            ) : (
              <>
                {liveItems.map((item, idx) => (
                  <tr key={`i-${idx}`} className="hover:bg-hover/40 transition-colors">
                    <td className="px-5 py-3 text-fg font-medium">
                      {item.description}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-fg tabular-nums">
                      {fmtTL(item.quantity)}
                    </td>
                    <td className="px-3 py-3 text-center text-fg-muted">
                      {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-fg-muted tabular-nums">
                      {fmtTL(item.unit_price)} TL
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-fg tabular-nums">
                      {fmtTL(item.total_price)} TL
                    </td>
                  </tr>
                ))}
                {(pricing.accessory_items?.length ?? 0) > 0 && (
                  <>
                    <tr className="bg-inset/50">
                      <td
                        colSpan={5}
                        className="px-5 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-fg-subtle"
                      >
                        Aksesuar &amp; Ek Kalemler
                      </td>
                    </tr>
                    {(pricing.accessory_items ?? []).map((item, idx) => {
                      const key = accKey(item.description, item.unit, item.unit_price);
                      const currentUnitPrice = accPrices[key] ?? item.unit_price;
                      const liveTotal = Math.round(item.quantity * currentUnitPrice * 100) / 100;
                      return (
                        <tr key={`a-${idx}`} className="hover:bg-hover/40 transition-colors">
                          <td className="px-5 py-2.5 text-fg font-medium">
                            {item.description}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-fg tabular-nums">
                            {fmtTL(item.quantity)}
                          </td>
                          <td className="px-3 py-2.5 text-center text-fg-muted">
                            {unitLabel(item.unit)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-fg-muted tabular-nums">
                            {!readOnly && onUpdatePricing ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={currentUnitPrice}
                                  onChange={(e) =>
                                    setAccPrices((prev) => ({
                                      ...prev,
                                      [key]: Number(e.target.value),
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void savePricing();
                                    }
                                  }}
                                  className={`${fieldSm} w-28 h-8 text-right font-mono tabular-nums`}
                                />
                                <span className="text-[11px] text-fg-subtle">TL</span>
                              </div>
                            ) : (
                              `${fmtTL(item.unit_price)} TL`
                            )}
                          </td>
                          <td className="px-5 py-2.5 text-right font-mono font-semibold text-fg tabular-nums">
                            {fmtTL(liveTotal)} TL
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* Totals Strip */}
      {(pricing.items.length > 0 || (pricing.accessory_items?.length ?? 0) > 0) && (
        <>
          {/* Mobile: clean invoice-style breakdown */}
          <div className="sm:hidden px-4 py-3.5 bg-inset/60 border-t border-line space-y-2.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-fg-muted">
                <span>Ara Toplam</span>
                <span className="font-mono tabular-nums text-fg">
                  {fmtTL(liveSubtotal)} TL
                </span>
              </div>
              <div className="flex items-center justify-between text-fg-muted">
                <span>KDV (%{effectiveVatRate})</span>
                <span className="font-mono tabular-nums text-fg">
                  {fmtTL(liveVatAmount)} TL
                </span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-line flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-fg">Genel Toplam</div>
                <div className="text-[10px] text-fg-subtle">KDV dahil</div>
              </div>
              <div className="text-xl font-bold tabular-nums tracking-tight text-fg">
                {fmtTL(liveGrandTotal)}{' '}
                <span className="text-xs font-semibold text-fg-muted">TL</span>
              </div>
            </div>
          </div>

          {/* Desktop: unchanged */}
          <div className="hidden sm:grid px-5 py-4 bg-gradient-to-r from-inset/90 to-accent-soft/45 border-t border-line sm:grid-cols-2 gap-3 text-xs">
            <div className="flex flex-col justify-center gap-1 text-fg-muted">
              <div className="text-[11px] font-mono">
                Ara Toplam: {fmtTL(liveSubtotal)} TL · KDV (%{effectiveVatRate}):{' '}
                {fmtTL(liveVatAmount)} TL
              </div>
            </div>

            <div className="sm:text-right flex flex-col justify-center">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
                Genel Toplam (KDV Dahil)
              </div>
              <div className="text-[26px] font-bold tabular-nums tracking-tight text-fg mt-0.5">
                {fmtTL(liveGrandTotal)}{' '}
                <span className="text-sm font-semibold text-fg-muted">TL</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
