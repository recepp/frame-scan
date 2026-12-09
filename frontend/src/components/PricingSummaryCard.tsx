import React, { useEffect, useState } from 'react';
import { Receipt, Save, Check } from 'lucide-react';
import { btn, card, fieldSm } from '../ui';
import type { ProjectSummary } from '../types';

interface PricingSummaryCardProps {
  summary: ProjectSummary;
  readOnly?: boolean;
  onUpdatePricing?: (payload: {
    glass_price_per_m2: number;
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
  const [vatRate, setVatRate] = useState(summary.project.vat_rate);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setProfilePrice(summary.project.profile_price_per_mtul);
    setGlassPrice(summary.project.glass_price_per_m2);
    setVatRate(summary.project.vat_rate);
  }, [
    summary.project.id,
    summary.project.profile_price_per_mtul,
    summary.project.glass_price_per_m2,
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
          <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
            <Receipt className="w-4.5 h-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-fg tracking-tight">
              Fiyat Teklifi &amp; Metraj Tablosu
            </h3>
            <p className="text-xs text-fg-muted mt-0.5 font-mono">
              Profil: {fmtTL(pricing.total_profile_mtul)} mtül · Net Cam:{' '}
              {fmtTL(summary.total_glass_area_m2)} m²
            </p>
          </div>
        </div>

        {!readOnly && onUpdatePricing && (
          <form
            onSubmit={handleSave}
            className="flex flex-wrap items-end gap-2 w-full lg:w-auto"
          >
            <div className="flex-1 sm:flex-initial min-w-[110px]">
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
            <div className="flex-1 sm:flex-initial min-w-[110px]">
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
            <div className="w-20">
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
              className={saved ? `${btn.secondary} border-emerald-500/40 text-emerald-700 dark:text-emerald-300` : btn.secondary}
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
        {pricing.items.length === 0 ? (
          <li className="px-4 py-8 text-center text-fg-subtle">
            Maliyet hesabı için projeye pencere ekleyin.
          </li>
        ) : (
          pricing.items.map((item, idx) => (
            <li key={idx} className="px-4 py-3 flex items-start justify-between gap-3">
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
          ))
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
            {pricing.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-fg-subtle">
                  Maliyet hesabı için projeye pencere ekleyin.
                </td>
              </tr>
            ) : (
              pricing.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-hover/40 transition-colors">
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
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Totals Strip */}
      {pricing.items.length > 0 && (
        <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-inset/90 to-accent-soft/45 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="flex flex-col justify-center gap-1 text-fg-muted">
            <div>
              Profil Toplamı (Camsız, KDV Dahil):{' '}
              <span className="font-mono font-semibold text-fg">
                {fmtTL(pricing.without_glass_total_tl)} TL
              </span>
            </div>
            <div className="text-[11px] font-mono">
              Ara Toplam: {fmtTL(pricing.subtotal_tl)} TL · KDV (%{pricing.vat_rate}):{' '}
              {fmtTL(pricing.vat_amount_tl)} TL
            </div>
          </div>

          <div className="sm:text-right flex flex-col justify-center">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
              Genel Toplam (KDV Dahil)
            </div>
            <div className="text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight text-fg mt-0.5">
              {fmtTL(pricing.grand_total_tl)}{' '}
              <span className="text-sm font-semibold text-fg-muted">TL</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
