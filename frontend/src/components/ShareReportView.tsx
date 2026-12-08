import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { FileDown, ArrowLeft, ShieldCheck, Box, Layers } from 'lucide-react';
import { LogoMark, ThemeToggle } from './Brand';
import { btn } from '../ui';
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
      <div className="min-h-screen bg-inset flex items-center justify-center text-fg-muted text-sm">
        Paylaşılan şantiye raporu yükleniyor...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="min-h-screen bg-inset flex flex-col items-center justify-center text-center p-6">
        <h1 className="text-lg font-semibold text-fg">Rapor Bulunamadı</h1>
        <p className="text-sm text-fg-muted mt-1">{error || 'Geçersiz veya süresi dolmuş paylaşım linki.'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-accent hover:text-accent"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Ana Uygulamaya Dön
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-fg flex flex-col overflow-x-hidden">
      <header className="border-b border-line bg-canvas/85 sticky top-0 z-20 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoMark className="w-8 h-8" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-fg">
                  {summary.project.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                  <ShieldCheck className="w-3 h-3" /> Salt-Okunur Müşteri Raporu
                </span>
              </div>
              <p className="text-xs text-fg-muted">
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
                className={`${btn.primary} flex-1 sm:flex-none`}
              >
                <FileDown className="w-3.5 h-3.5" /> PDF Raporu İndir
              </a>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard label="Toplam Pencere" value={`${summary.total_window_units} Adet`} />
          <KpiCard label="Toplam Cam Parça" value={`${summary.total_glass_panes} Adet`} />
          <KpiCard label="Net Cam Alanı" value={`${fmtM2(summary.total_glass_area_m2)} m²`} highlight />
          <KpiCard label="Kaba Boşluk Alanı" value={`${fmtM2(summary.total_opening_area_m2)} m²`} />
        </div>

        {/* Full-width Visualizer + Detail Panel Below */}
        <div className="space-y-4">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1 bg-surface border border-line p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === '3d' ? 'bg-primary text-primary-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                <Box className="w-3.5 h-3.5" /> 3D İnşaat Önizleme
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === '2d' ? 'bg-primary text-primary-fg' : 'text-fg-muted hover:text-fg'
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

const KpiCard: React.FC<{ label: string; value: string; highlight?: boolean }> = ({
  label,
  value,
  highlight,
}) => (
  <div className="bg-surface border border-line rounded-xl p-3.5">
    <div className="text-[11px] text-fg-muted">{label}</div>
    <div
      className={`text-lg font-bold mt-0.5 font-mono ${
        highlight ? 'text-accent' : 'text-fg'
      }`}
    >
      {value}
    </div>
  </div>
);

