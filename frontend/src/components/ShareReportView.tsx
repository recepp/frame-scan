import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  FileDown,
  ArrowLeft,
  ShieldCheck,
  Box,
  Layers,
  LayoutGrid,
  SquareStack,
  Maximize2,
  Ruler,
} from 'lucide-react';
import { LogoMark, ThemeToggle } from './Brand';
import { btn, card } from '../ui';
import { api } from '../api/client';
import type { Facade, ProjectSummary, WindowWithCalc } from '../types';
import { FacadeVisualizer } from './FacadeVisualizer';
import { Building3DViewer } from './Building3DViewer';
import { WindowDetailPanel } from './WindowDetailPanel';
import { GlassSummaryTable } from './GlassSummaryTable';
import { PricingSummaryCard } from './PricingSummaryCard';
import { Footer } from './Footer';
import { fmtM2 } from '../utils/format';

export const ShareReportView: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFacade, setActiveFacade] = useState<Facade>('Güney');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [selectedWindow, setSelectedWindow] = useState<WindowWithCalc | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .getSharedReport(token)
      .then((data) => {
        setSummary(data);
        if (data.windows.length > 0) {
          setActiveFacade(data.windows[0].facade);
          setSelectedWindow(data.windows[0]);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Rapor yüklenemedi');
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center gap-3 text-fg-muted text-sm">
        <LogoMark className="w-10 h-10 animate-pulse" />
        <span>Paylaşılan şantiye raporu yükleniyor...</span>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center text-center p-6">
        <LogoMark className="w-10 h-10 mb-4 opacity-60" />
        <h1 className="text-lg font-bold text-fg">Rapor Bulunamadı</h1>
        <p className="text-sm text-fg-muted mt-1 max-w-sm">
          {error || 'Geçersiz veya süresi dolmuş paylaşım linki.'}
        </p>
        <Link to="/" className={`${btn.secondary} mt-5`}>
          <ArrowLeft className="w-3.5 h-3.5" /> Ana Uygulamaya Dön
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-fg flex flex-col overflow-x-hidden">
      <header className="border-b border-line bg-surface/85 sticky top-0 z-20 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <LogoMark className="w-9 h-9" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-fg truncate">
                  {summary.project.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Canlı Müşteri Raporu
                </span>
              </div>
              <p className="text-xs text-fg-muted mt-0.5 truncate">
                {summary.project.customer || 'Müşteri Belirtilmedi'} · {summary.project.floor_count} Kat ·{' '}
                {summary.project.address || 'Şantiye'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {token && (
              <a
                href={api.getSharedPDFUrl(token)}
                target="_blank"
                rel="noreferrer"
                className={`${btn.accent} flex-1 sm:flex-none`}
              >
                <FileDown className="w-3.5 h-3.5" /> PDF Raporu İndir
              </a>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 flex-1">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <KpiCard icon={LayoutGrid} label="Toplam Pencere" value={`${summary.total_window_units}`} unit="adet" />
          <KpiCard icon={SquareStack} label="Toplam Cam Parça" value={`${summary.total_glass_panes}`} unit="adet" />
          <KpiCard icon={Maximize2} label="Net Cam Alanı" value={fmtM2(summary.total_glass_area_m2)} unit="m²" highlight />
          <KpiCard icon={Ruler} label="Kaba Boşluk Alanı" value={fmtM2(summary.total_opening_area_m2)} unit="m²" />
        </div>

        {/* Full-width Visualizer + Detail Panel Below */}
        <div className="space-y-4">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1 bg-surface border border-line p-1 rounded-xl shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-3.5 h-8 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === '3d' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-hover'
                }`}
              >
                <Box className="w-3.5 h-3.5" /> 3D Bina Önizleme
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-3.5 h-8 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === '2d' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-hover'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> 2D Teknik Cephe
              </button>
            </div>
            {viewMode === '3d' ? (
              <Building3DViewer
                floorCount={summary.project.floor_count}
                windows={summary.windows}
                selectedWindowId={selectedWindow?.id ?? null}
                onSelectWindow={(w) => {
                  setActiveFacade(w.facade);
                  setSelectedWindow(w);
                }}
              />
            ) : (
              <FacadeVisualizer
                floorCount={summary.project.floor_count}
                windows={summary.windows}
                activeFacade={activeFacade}
                onFacadeChange={setActiveFacade}
                selectedWindowId={selectedWindow?.id ?? null}
                onSelectWindow={(w) => setSelectedWindow(w)}
              />
            )}
          </div>

          <WindowDetailPanel windowItem={selectedWindow} readOnly />
        </div>

        <PricingSummaryCard summary={summary} readOnly />

        <GlassSummaryTable
          summary={summary}
          selectedWindowId={selectedWindow?.id ?? null}
          onSelectWindow={(w) => {
            setActiveFacade(w.facade);
            setSelectedWindow(w);
          }}
        />
      </main>

      <Footer />
    </div>
  );
};

const KpiCard: React.FC<{
  icon: React.FC<{ className?: string }>;
  label: string;
  value: string;
  unit: string;
  highlight?: boolean;
}> = ({ icon: Icon, label, value, unit, highlight }) => (
  <div
    className={`${card} p-4 ${
      highlight ? 'bg-gradient-to-br from-accent-soft/75 to-surface border-accent/25' : ''
    }`}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      <span
        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center ${
          highlight ? 'bg-accent text-accent-fg' : 'bg-inset text-fg-subtle border border-line'
        }`}
      >
        <Icon className="w-3.5 h-3.5" />
      </span>
    </div>
    <div className="mt-2.5 flex items-baseline gap-1.5">
      <span className={`text-2xl font-bold tabular-nums tracking-tight ${highlight ? 'text-accent' : 'text-fg'}`}>
        {value}
      </span>
      <span className="text-xs font-medium text-fg-subtle">{unit}</span>
    </div>
  </div>
);
