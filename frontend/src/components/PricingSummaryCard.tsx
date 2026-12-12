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
  }) => Promise<void>;
}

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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdatePricing) return;
    setSaving(true);
    try {
      await onUpdatePricing({
        profile_price_per_mtul: Number(profilePrice) || 0,
        glass_price_per_m2: Number(glassPrice) || 0,
        panel_price_per_m2: Number(panelPrice) || 0,
        vat_rate: Number(vatRate) || 0,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const { pricing } = summary;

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
                step="10"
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
                step="10"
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
                step="10"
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
                step="1"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value))}
                className={`${fieldSm} tabular-nums`}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className={`w-full sm:w-auto ${saved ? `${btn.secondary} border-emerald-500/40 text-emerald-700 dark:text-emerald-300` : btn.secondary}`}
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

      {/* Pricing Line Items — compact list on phones so the total stays visible */}
      <ul className="sm:hidden divide-y divide-line/70 text-xs">
        {pricing.items.length === 0 && (pricing.accessory_items?.length ?? 0) === 0 ? (
          <li className="px-4 py-8 text-center text-fg-subtle">
            Maliyet hesabı için projeye pencere, kapı veya aksesuar ekleyin.
          </li>
        ) : (
          <>
            {pricing.items.map((item, idx) => (
              <li key={`m-i-${idx}`} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-fg font-semibold">{item.description}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-fg-muted">
                    {fmtTL(item.quantity)} {item.unit} × {fmtTL(item.unit_price)} TL
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono font-semibold text-fg">
                  {fmtTL(item.total_price)} TL
                </div>
              </li>
            ))}
            {(pricing.accessory_items ?? []).map((item, idx) => (
              <li key={`m-a-${idx}`} className="px-4 py-3 flex items-start justify-between gap-3 bg-inset/25">
                <div className="min-w-0">
                  <div className="text-fg font-semibold">{item.description}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-fg-muted">
                    Aksesuar · {fmtTL(item.quantity)} {item.unit} × {fmtTL(item.unit_price)} TL
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono font-semibold text-fg">
                  {fmtTL(item.total_price)} TL
                </div>
              </li>
            ))}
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
                {pricing.items.map((item, idx) => (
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
                    {(pricing.accessory_items ?? []).map((item, idx) => (
                      <tr key={`a-${idx}`} className="hover:bg-hover/40 transition-colors">
                        <td className="px-5 py-2.5 text-fg font-medium">
                          {item.description}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-fg tabular-nums">
                          {fmtTL(item.quantity)}
                        </td>
                        <td className="px-3 py-2.5 text-center text-fg-muted">
                          {item.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-fg-muted tabular-nums">
                          {fmtTL(item.unit_price)} TL
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono font-semibold text-fg tabular-nums">
                          {fmtTL(item.total_price)} TL
                        </td>
                      </tr>
                    ))}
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
                  {fmtTL(pricing.subtotal_tl)} TL
                </span>
              </div>
              <div className="flex items-center justify-between text-fg-muted">
                <span>KDV (%{pricing.vat_rate})</span>
                <span className="font-mono tabular-nums text-fg">
                  {fmtTL(pricing.vat_amount_tl)} TL
                </span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-line flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-fg">Genel Toplam</div>
                <div className="text-[10px] text-fg-subtle">KDV dahil</div>
              </div>
              <div className="text-xl font-bold tabular-nums tracking-tight text-fg">
                {fmtTL(pricing.grand_total_tl)}{' '}
                <span className="text-xs font-semibold text-fg-muted">TL</span>
              </div>
            </div>
          </div>

          {/* Desktop: unchanged */}
          <div className="hidden sm:grid px-5 py-4 bg-gradient-to-r from-inset/90 to-accent-soft/45 border-t border-line sm:grid-cols-2 gap-3 text-xs">
            <div className="flex flex-col justify-center gap-1 text-fg-muted">
              <div className="text-[11px] font-mono">
                Ara Toplam: {fmtTL(pricing.subtotal_tl)} TL · KDV (%{pricing.vat_rate}):{' '}
                {fmtTL(pricing.vat_amount_tl)} TL
              </div>
            </div>

            <div className="sm:text-right flex flex-col justify-center">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
                Genel Toplam (KDV Dahil)
              </div>
              <div className="text-[26px] font-bold tabular-nums tracking-tight text-fg mt-0.5">
                {fmtTL(pricing.grand_total_tl)}{' '}
                <span className="text-sm font-semibold text-fg-muted">TL</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
