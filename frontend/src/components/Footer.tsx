import React from 'react';
import { ExternalLink } from 'lucide-react';
import { LogoMark } from './Brand';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full shrink-0 border-t border-line bg-surface/70 backdrop-blur-sm mt-auto pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3.5 sm:pt-4">
      {/* Mobile: minimal centered layout */}
      <div className="sm:hidden px-4 flex flex-col items-center gap-1.5 text-center">
        <p className="text-[11px] text-fg-subtle leading-relaxed">
          <span className="font-semibold text-fg">FrameScan</span> · Yenikule İnşaat &amp; Kartezya Teknoloji
        </p>
        <div className="flex items-center gap-2 text-[11px] text-fg-muted">
          <a
            href="https://yenikule.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-accent transition-colors font-medium"
          >
            yenikule.com <ExternalLink className="w-2.5 h-2.5 opacity-70" />
          </a>
          <span className="text-line-strong">·</span>
          <a
            href="https://kartezya.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-accent transition-colors font-medium"
          >
            kartezya.com <ExternalLink className="w-2.5 h-2.5 opacity-70" />
          </a>
        </div>
      </div>

      {/* Desktop: unchanged */}
      <div className="hidden sm:flex max-w-[1600px] mx-auto px-6 flex-row items-center justify-between gap-3 text-xs text-fg-muted">
        <div className="flex items-center gap-2 text-left">
          <LogoMark className="w-5 h-5 rounded-md" />
          <span>
            <span className="font-semibold text-fg">FrameScan</span>,{' '}
            <span className="font-medium text-fg-muted">Yenikule İnşaat</span> &amp;{' '}
            <span className="font-medium text-fg-muted">Kartezya Teknoloji</span> girişimidir.
          </span>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="https://yenikule.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors font-medium"
          >
            yenikule.com <ExternalLink className="w-3 h-3" />
          </a>
          <span className="text-line-strong">·</span>
          <a
            href="https://kartezya.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors font-medium"
          >
            kartezya.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </footer>
  );
};
