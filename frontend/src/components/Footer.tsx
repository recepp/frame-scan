import React from 'react';
import { ExternalLink } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-800/90 bg-slate-900/70 mt-auto">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-400">
        <div className="text-center sm:text-left">
          <span className="font-semibold text-slate-200">FrameScan</span>,{' '}
          <span className="text-slate-300 font-medium">Yenikule İnşaat</span> &amp;{' '}
          <span className="text-slate-300 font-medium">Kartezya Teknoloji</span> girişimidir.
        </div>

        <div className="flex items-center gap-4">
          <a
            href="https://yenikule.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 transition-colors font-medium"
          >
            yenikule.com <ExternalLink className="w-3 h-3" />
          </a>
          <span className="text-slate-700">·</span>
          <a
            href="https://kartezya.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 transition-colors font-medium"
          >
            kartezya.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </footer>
  );
};
