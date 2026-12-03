import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
          compact
            ? 'min-h-[40px] px-3 py-1.5 text-xs bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
            : 'min-h-[44px] px-4 py-2 text-sm bg-[var(--accent)] text-[#0b0d11] hover:opacity-90'
        }`}
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Install on iPhone or iPad"
              className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-display text-lg font-semibold text-[var(--text)]">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[var(--muted)] list-decimal pl-5 mb-4">
                <li>
                  Tap the <strong className="text-[var(--text)]">Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and choose <strong className="text-[var(--text)]">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-[var(--text)]">Add</strong> to launch Solo Engine full-screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elev)] border-b border-[var(--border)] text-[var(--accent)]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline — Saved campaigns, map, gear, and dice work locally; reconnect for AI turns.</span>
    </div>
  );
};
