import React, { useState } from 'react';
import { X, Plus } from 'lucide-react';
import type { Facade, OpeningType, PVCProfile } from '../types';
import { FACADES, OPENING_OPTIONS } from '../types';

interface WindowFormModalProps {
  floorCount: number;
  profiles: PVCProfile[];
  defaultFacade: Facade;
  nextLabel: string;
  onClose: () => void;
  onSubmit: (payload: {
    label: string;
    floor: number;
    facade: Facade;
    axis_index: number;
    opening_width_mm: number;
    opening_height_mm: number;
    profile_id: number;
    opening_type: OpeningType;
    hinge_side: string;
    quantity: number;
  }) => Promise<void>;
}

export const WindowFormModal: React.FC<WindowFormModalProps> = ({
  floorCount,
  profiles,
  defaultFacade,
  nextLabel,
  onClose,
  onSubmit,
}) => {
  const [label, setLabel] = useState(nextLabel);
  const [floor, setFloor] = useState(0);
  const [facade, setFacade] = useState<Facade>(defaultFacade);
  const [axisIndex, setAxisIndex] = useState(1);
  const [openingWidth, setOpeningWidth] = useState(1400);
  const [openingHeight, setOpeningHeight] = useState(1500);
  const [profileId, setProfileId] = useState<number>(profiles[0]?.id || 1);
  const [openingType, setOpeningType] = useState<OpeningType>('double_casement');
  const [hingeSide, setHingeSide] = useState('left');
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        label,
        floor,
        facade,
        axis_index: axisIndex,
        opening_width_mm: openingWidth,
        opening_height_mm: openingHeight,
        profile_id: profileId,
        opening_type: openingType,
        hinge_side: hingeSide,
        quantity,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pencere eklenemedi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            Yeni Pencere Boşluğu Ekle
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Pencere Kodu</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                placeholder="P-01"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Cephe</label>
              <select
                value={facade}
                onChange={(e) => setFacade(e.target.value as Facade)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {FACADES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Kat</label>
              <select
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {Array.from({ length: Math.max(1, floorCount) }, (_, idx) => (
                  <option key={idx} value={idx}>
                    {idx === 0 ? 'Zemin Kat' : `${idx}. Kat`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Boşluk Eni (mm)</label>
              <input
                type="number"
                min={350}
                max={4500}
                value={openingWidth}
                onChange={(e) => setOpeningWidth(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Boşluk Boyu (mm)</label>
              <input
                type="number"
                min={350}
                max={3500}
                value={openingHeight}
                onChange={(e) => setOpeningHeight(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Aks Sırası (A1..A6)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={axisIndex}
                onChange={(e) => setAxisIndex(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Profil Marka / Seri (PVC &amp; Alüminyum)
            </label>
            <select
              value={profileId}
              onChange={(e) => setProfileId(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <optgroup label="PVC Profil Serileri">
                {profiles
                  .filter((p) => p.material !== 'Alüminyum')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      [PVC] {p.brand} {p.model} ({p.system_depth_mm}mm · {p.glass_thickness})
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Alüminyum Profil Serileri (Dükkan / Vitrin / Isı Yalıtımlı)">
                {profiles
                  .filter((p) => p.material === 'Alüminyum')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      [Alüminyum] {p.brand} {p.model} ({p.system_depth_mm}mm · {p.glass_thickness})
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Açılım Tipi</label>
              <select
                value={openingType}
                onChange={(e) => {
                  const next = e.target.value as OpeningType;
                  setOpeningType(next);
                  // Suggest realistic standard mm dimensions when choosing French balcony / triple / sliding
                  if (next === 'french_single') {
                    setOpeningWidth(1000);
                    setOpeningHeight(2150);
                  } else if (next === 'french_double') {
                    setOpeningWidth(1600);
                    setOpeningHeight(2150);
                  } else if (next === 'french_triple') {
                    setOpeningWidth(2100);
                    setOpeningHeight(2150);
                  } else if (next === 'triple_center_sash') {
                    setOpeningWidth(2100);
                    setOpeningHeight(1400);
                  } else if (next === 'sliding_double') {
                    setOpeningWidth(2000);
                    setOpeningHeight(2100);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {OPENING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Adet</label>
              <input
                type="number"
                min={1}
                max={500}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {(openingType === 'single_casement' || openingType === 'tilt_turn') && (
            <div>
              <label className="block text-xs text-slate-400 mb-1">Menteşe Yönü</label>
              <div className="flex gap-2">
                {(['left', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setHingeSide(side)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      hingeSide === side
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    {side === 'left' ? 'Sol Menteşe' : 'Sağ Menteşe'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Hesaplanıyor...' : 'Pencere Ekle ve Hesapla'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

