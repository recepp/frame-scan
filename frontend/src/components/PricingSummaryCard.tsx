import React, { useEffect, useState } from 'react';
import { Receipt, Save, Check } from 'lucide-react';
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
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-amber-400" />
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Fiyat Teklifi & Metraj Tablosu
            </h3>
            <p className="text-[11px] text-slate-400">
              Toplam PVC Profil: {fmtTL(pricing.total_profile_mtul)} mtül · Net Cam:{' '}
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
              <label className="block text-[10px] text-slate-400 mb-0.5">
                Profil (TL/mtül)
              </label>
              <input
                type="number"
                min={0}
                step="10"
                value={profilePrice}
                onChange={(e) => setProfilePrice(Number(e.target.value))}
                className="w-full sm:w-28 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex-1 sm:flex-initial min-w-[110px]">
              <label className="block text-[10px] text-slate-400 mb-0.5">
                Cam (TL/m²)
              </label>
              <input
                type="number"
                min={0}
                step="10"
                value={glassPrice}
                onChange={(e) => setGlassPrice(Number(e.target.value))}
                className="w-full sm:w-28 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="w-20">
              <label className="block text-[10px] text-slate-400 mb-0.5">
                KDV (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="1"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer h-[32px]"
            >
              {saved ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Güncellendi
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
      <ul className="sm:hidden divide-y divide-slate-800/70 text-xs">
        {pricing.items.length === 0 ? (
          <li className="px-4 py-6 text-center text-slate-500">
            Maliyet hesabı için projeye pencere ekleyin.
          </li>
        ) : (
          pricing.items.map((item, idx) => (
            <li key={idx} className="px-4 py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-slate-200 font-medium">{item.description}</div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {fmtTL(item.quantity)} {item.unit} × {fmtTL(item.unit_price)} TL
                </div>
              </div>
              <div className="shrink-0 text-right font-mono font-semibold text-slate-100">
                {fmtTL(item.total_price)} TL
              </div>
            </li>
          ))
        )}
      </ul>

      {/* Pricing Line Items Table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-2.5 font-medium">Açıklama</th>
              <th className="px-4 py-2.5 font-medium text-right">Metraj</th>
              <th className="px-3 py-2.5 font-medium text-center">Birim</th>
              <th className="px-4 py-2.5 font-medium text-right">Birim Tutar</th>
              <th className="px-4 py-2.5 font-medium text-right">Toplam Tutar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {pricing.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Maliyet hesabı için projeye pencere ekleyin.
                </td>
              </tr>
            ) : (
              pricing.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 text-slate-200 font-medium">
                    {item.description}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-200">
                    {fmtTL(item.quantity)}
                  </td>
                  <td className="px-3 py-2.5 text-center text-slate-400">
                    {item.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-300">
                    {fmtTL(item.unit_price)} TL
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-100">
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
        <div className="px-4 py-3 bg-slate-950/70 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="flex flex-col justify-center gap-1 text-slate-400">
            <div>
              Profil Toplamı (Camsız, KDV Dahil):{' '}
              <span className="font-mono font-bold text-amber-400">
                {fmtTL(pricing.without_glass_total_tl)} TL
              </span>
            </div>
            <div className="text-[11px]">
              Pozlar Toplamı: {fmtTL(pricing.subtotal_tl)} TL · KDV (%{pricing.vat_rate}):{' '}
              {fmtTL(pricing.vat_amount_tl)} TL
            </div>
          </div>

          <div className="sm:text-right flex flex-col justify-center">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              GENEL TOPLAM (KDV DAHİL)
            </div>
            <div className="text-xl font-bold font-mono text-emerald-400">
              {fmtTL(pricing.grand_total_tl)} TL
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

