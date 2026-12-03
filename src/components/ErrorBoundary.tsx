import React from 'react';
import { AlertTriangle, Download, RefreshCw, Trash2 } from 'lucide-react';
import { buildEmergencyBackupPayload, campaignDB } from '../engine/storage';

interface State {
  hasError: boolean;
  message: string;
  confirmReset: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = {
    hasError: false,
    message: '',
    confirmReset: false,
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
      confirmReset: false,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Solo Engine ErrorBoundary caught:', error);
  }

  handleExportEmergencyBackup = async () => {
    try {
      const payload = await buildEmergencyBackupPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `solo_rpg_emergency_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      // ignore export failure in fallback
    }
  };

  handleResetStorage = async () => {
    try {
      await campaignDB.clearAll();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] bg-[#0c0e13] text-[#e8ecf2] flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl bg-[#141821] border border-[#ef4444]/50 p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2.5 text-[#f87171]">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h1 className="font-display text-lg font-semibold m-0">Something went wrong</h1>
          </div>

          <p className="m-0 text-sm text-[#cbd5e1] leading-relaxed">
            Solo Engine hit an unexpected error. Your saves in browser storage are safe—you can download an emergency
            backup or reload right away.
          </p>

          <div className="rounded-xl bg-[#0c0e13] border border-[#2a3242] p-3 font-mono-tab text-xs text-[#94a3b8] break-words">
            {this.state.message}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] px-4 rounded-xl bg-[#d97706] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleExportEmergencyBackup()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1b212e] border border-[#2a3242] text-xs font-semibold text-[#e8ecf2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Save Backup</span>
            </button>
            {this.state.confirmReset ? (
              <button
                type="button"
                onClick={() => void this.handleResetStorage()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#ef4444] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirm Reset</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => this.setState({ confirmReset: true })}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs font-semibold text-[#fca5a5] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Storage</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
