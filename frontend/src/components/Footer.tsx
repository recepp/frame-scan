import React from 'react';
import { ExternalLink } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full shrink-0 border-t border-line/90 bg-surface/90 mt-auto pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-fg-muted">
        <div className="text-center sm:text-left">
          <span className="font-semibold text-fg">FrameScan</span>,{' '}
          <span className="text-fg-muted font-medium">Yenikule İnşaat</span> &amp;{' '}
          <span className="text-fg-muted font-medium">Kartezya Teknoloji</span> girişimidir.
        </div>

        <div className="flex items-center gap-4">
          <a
            href="https://yenikule.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent hover:text-accent transition-colors font-medium"
          >
            yenikule.com <ExternalLink className="w-3 h-3" />
          </a>
          <span className="text-fg-subtle">·</span>
          <a
            href="https://kartezya.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent hover:text-accent transition-colors font-medium"
          >
            kartezya.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </footer>
  );
};
