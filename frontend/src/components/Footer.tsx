import React from 'react';
import { ExternalLink } from 'lucide-react';
import { LogoMark } from './Brand';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full shrink-0 border-t border-line bg-surface/70 backdrop-blur-sm mt-auto pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-fg-muted">
        <div className="flex items-center gap-2 text-center sm:text-left">
          <LogoMark className="w-5 h-5 rounded-md hidden sm:inline-flex" />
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
