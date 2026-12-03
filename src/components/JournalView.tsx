import React, { useState } from 'react';
import { BookOpen, Mail, Radio, RefreshCw, Reply, Users } from 'lucide-react';
import { clamp } from '../engine/rpgEngine';
import type { Campaign } from '../engine/types';

type JournalSubtab = 'messages' | 'contacts' | 'scanner' | 'chronicle';

interface Props {
  campaign: Campaign | null;
  isBusy: boolean;
  onReplySender: (sender: string) => void;
  onForceCompress: () => void;
}

export const JournalView: React.FC<Props> = ({
  campaign,
  isBusy,
  onReplySender,
  onForceCompress,
}) => {
  const [subtab, setSubtab] = useState<JournalSubtab>('messages');

  if (!campaign) {
    return <div className="p-4 text-sm text-[var(--muted)]">No active campaign loaded.</div>;
  }

  const commsKey = (campaign.hudConfig.commsLabel || 'Journal').toLowerCase();
  const labels =
    commsKey.includes('comm')
      ? { messages: 'Messages', contacts: 'Contacts', scanner: 'Net Feed', chronicle: 'Chronicle' }
      : commsKey.includes('case')
        ? { messages: 'Notes', contacts: 'Witnesses', scanner: 'Wire', chronicle: 'Case Log' }
        : commsKey.includes('subspace')
          ? { messages: 'Transmissions', contacts: 'Contacts', scanner: 'Scanner', chronicle: 'Ship Log' }
          : commsKey.includes('radio')
            ? { messages: 'Dispatches', contacts: 'Contacts', scanner: 'Broadcasts', chronicle: 'Chronicle' }
            : commsKey.includes('logbook')
              ? { messages: 'Letters', contacts: 'Crew & NPCs', scanner: 'Rumors', chronicle: 'Logbook' }
              : { messages: 'Notes', contacts: 'NPCs', scanner: 'Rumors', chronicle: 'Chronicle' };

  const tabs: Array<{ id: JournalSubtab; label: string; icon: React.ReactNode }> = [
    { id: 'messages', label: `${labels.messages} (${campaign.messages.length})`, icon: <Mail className="w-3.5 h-3.5" /> },
    { id: 'contacts', label: `${labels.contacts} (${campaign.npcs.length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'scanner', label: `${labels.scanner} (${campaign.scanner.length})`, icon: <Radio className="w-3.5 h-3.5" /> },
    { id: 'chronicle', label: labels.chronicle, icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubtab(t.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                subtab === t.id
                  ? 'bg-[var(--accent)] text-[#0b0d11]'
                  : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        {subtab === 'messages' &&
          (campaign.messages.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-sm text-[var(--muted)]">
              No letters, notices, or messages received yet.
            </div>
          ) : (
            campaign.messages.map((m) => (
              <article
                key={m.id}
                className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text)] m-0">{m.sender}</h3>
                  <span className="font-mono-tab text-xs text-[var(--muted)]">{m.time}</span>
                </div>
                <p className="m-0 text-sm text-[var(--text)]/90 whitespace-pre-wrap leading-relaxed">
                  {m.text}
                </p>
                <button
                  type="button"
                  onClick={() => onReplySender(m.sender)}
                  className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Respond in Scene</span>
                </button>
              </article>
            ))
          ))}

        {subtab === 'contacts' &&
          (campaign.npcs.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-sm text-[var(--muted)]">
              No characters recorded yet.
            </div>
          ) : (
            campaign.npcs.map((n) => {
              const pct = clamp(((n.trust || 0) + 100) / 2, 0, 100);
              const color =
                n.trust >= 25
                  ? 'var(--success)'
                  : n.trust <= -25
                    ? 'var(--danger)'
                    : 'var(--accent)';
              return (
                <article
                  key={n.id}
                  className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                        {n.name}{' '}
                        <span className="font-normal text-[var(--muted)]">· {n.role || 'NPC'}</span>
                      </h3>
                      <div className="text-xs text-[var(--muted)] mt-0.5">
                        {n.faction || 'Independent'} · {n.location || 'Unknown location'}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        n.status === 'ALIVE' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                      }`}
                    >
                      {n.status || 'ALIVE'}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[var(--muted)]">Trust</span>
                      <span className="font-mono-tab font-semibold" style={{ color }}>
                        {n.trust > 0 ? `+${n.trust}` : n.trust || 0}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>

                  {n.debt && (
                    <div className="text-xs text-[var(--accent)] font-medium">Favor / Debt: {n.debt}</div>
                  )}
                  {n.notes && <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">{n.notes}</p>}
                </article>
              );
            })
          ))}

        {subtab === 'scanner' &&
          (campaign.scanner.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-sm text-[var(--muted)]">
              No world rumors or notices yet.
            </div>
          ) : (
            campaign.scanner.map((s) => (
              <article
                key={s.id}
                className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text)] m-0">{s.headline}</h3>
                  <span className="font-mono-tab text-xs text-[var(--muted)] shrink-0">{s.time}</span>
                </div>
                {s.detail && <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">{s.detail}</p>}
              </article>
            ))
          ))}

        {subtab === 'chronicle' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)] m-0">Auto-Chronicle</h3>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onForceCompress}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Compress Now</span>
                </button>
              </div>
              {campaign.chronicle.length === 0 ? (
                <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">
                  Silent background memory compression runs automatically every 6–10 turns to preserve key canon, deals, and character arcs.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {campaign.chronicle.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 space-y-1"
                    >
                      <div className="font-mono-tab text-[11px] font-semibold text-[var(--accent)]">
                        {c.turnRange}
                      </div>
                      <p className="m-0 text-xs text-[var(--text)] leading-relaxed">{c.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                Dynamic Lorebook ({campaign.lorebook.length})
              </h3>
              {campaign.lorebook.length === 0 ? (
                <p className="m-0 text-xs text-[var(--muted)]">
                  World secrets, factions, and discoveries extracted during play appear here automatically.
                </p>
              ) : (
                <div className="space-y-2">
                  {campaign.lorebook.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 space-y-1"
                    >
                      <div className="text-sm font-semibold text-[var(--text)]">{l.title}</div>
                      <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">{l.summary}</p>
                      <div className="font-mono-tab text-[11px] text-[var(--muted)]">
                        Keywords: {(l.keywords || []).join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
