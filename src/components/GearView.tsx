import React, { useState } from 'react';
import { ArrowRightLeft, Lock, Minus, Plus, Trash2 } from 'lucide-react';
import { clamp, uid } from '../engine/rpgEngine';
import type { Campaign, InventoryItem } from '../engine/types';

interface Props {
  campaign: Campaign | null;
  godMode: boolean;
  onUpdateCampaign: (updater: (camp: Campaign) => void) => void;
  onToast: (msg: string) => void;
}

export const GearView: React.FC<Props> = ({ campaign, godMode, onUpdateCampaign, onToast }) => {
  const [zoneIdx, setZoneIdx] = useState(0);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newNotes, setNewNotes] = useState('');

  if (!campaign) {
    return <div className="p-4 text-sm text-[var(--muted)]">No active campaign loaded.</div>;
  }

  const zones = campaign.hudConfig.zones || ['Equipped', 'Backpack', 'Camp / Vault'];
  const activeZone = clamp(zoneIdx, 0, zones.length - 1);
  const items = campaign.inventory.filter((it) => (it.zoneIdx || 0) === activeZone);

  const moveZone = (id: string, nextZone: number) => {
    onUpdateCampaign((draft) => {
      const it = draft.inventory.find((x) => x.id === id);
      if (it) it.zoneIdx = nextZone;
    });
  };

  const adjustQty = (id: string, delta: number) => {
    onUpdateCampaign((draft) => {
      const idx = draft.inventory.findIndex((x) => x.id === id);
      if (idx < 0) return;
      draft.inventory[idx].qty = (draft.inventory[idx].qty || 1) + delta;
      if (draft.inventory[idx].qty <= 0) draft.inventory.splice(idx, 1);
    });
  };

  const adjustAmmo = (id: string, delta: number) => {
    onUpdateCampaign((draft) => {
      const it = draft.inventory.find((x) => x.id === id);
      if (it && Number.isFinite(it.ammo)) {
        it.ammo = clamp((it.ammo ?? 0) + delta, 0, Number.isFinite(it.maxAmmo) ? Number(it.maxAmmo) : 999);
      }
    });
  };

  const deleteItem = (id: string) => {
    onUpdateCampaign((draft) => {
      draft.inventory = draft.inventory.filter((x) => x.id !== id);
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!godMode) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      onToast('Enter an item name first.');
      return;
    }
    const qty = Math.max(1, parseInt(newQty || '1', 10) || 1);
    const item: InventoryItem = {
      id: uid('it'),
      name: trimmed,
      zoneIdx: activeZone,
      concealed: false,
      qty,
      ammo: null,
      maxAmmo: null,
      condition: 'Good',
      hot: false,
      notes: newNotes.trim(),
    };
    onUpdateCampaign((draft) => {
      draft.inventory.push(item);
    });
    setNewName('');
    setNewQty('1');
    setNewNotes('');
    onToast(`Added ${trimmed} to ${zones[activeZone]}.`);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Segmented Zone Selector */}
      <div className="px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)] shrink-0">
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
          {zones.map((z, idx) => {
            const count = campaign.inventory.filter((i) => (i.zoneIdx || 0) === idx).length;
            const selected = idx === activeZone;
            return (
              <button
                key={z}
                type="button"
                onClick={() => setZoneIdx(idx)}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors truncate cursor-pointer ${
                  selected
                    ? 'bg-[var(--accent)] text-[#0b0d11]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {z} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Item List + God-Mode-Gated Add Form */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-sm text-[var(--muted)]">
            Nothing stored in {zones[activeZone]} yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((it) => (
              <div
                key={it.id}
                className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text)]">
                      {it.name}
                      {it.qty > 1 && !(Number.isFinite(it.ammo) && it.maxAmmo === it.qty) && (
                        <span className="ml-1.5 font-mono-tab text-xs text-[var(--muted)]">
                          ×{it.qty}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>{it.condition || 'Good'}</span>
                      {it.concealed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--success)]">Concealed</span>
                        </>
                      )}
                      {it.hot && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--danger)] font-semibold">Marked / Hot</span>
                        </>
                      )}
                      {Number.isFinite(it.ammo) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tab text-[var(--accent-2)]">
                            Uses {it.ammo}
                            {Number.isFinite(it.maxAmmo) ? `/${it.maxAmmo}` : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {godMode && (
                    <button
                      type="button"
                      onClick={() => deleteItem(it.id)}
                      aria-label={`Remove ${it.name}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-alt)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {it.notes && <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">{it.notes}</p>}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {godMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => adjustQty(it.id, -1)}
                        aria-label={`Decrease quantity of ${it.name}`}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" /> Qty
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustQty(it.id, 1)}
                        aria-label={`Increase quantity of ${it.name}`}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Qty
                      </button>
                    </>
                  )}

                  {Number.isFinite(it.ammo) && (
                    <>
                      <button
                        type="button"
                        disabled={(it.ammo ?? 0) <= 0}
                        onClick={() => adjustAmmo(it.id, -1)}
                        aria-label={`Use charge of ${it.name}`}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                      >
                        Use -1
                      </button>
                      {godMode && (
                        <button
                          type="button"
                          disabled={Number.isFinite(it.maxAmmo) && (it.ammo ?? 0) >= Number(it.maxAmmo)}
                          onClick={() => adjustAmmo(it.id, 1)}
                          aria-label={`Restore charge of ${it.name}`}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        >
                          Refill +1
                        </button>
                      )}
                    </>
                  )}

                  {zones.map((z, zIdx) =>
                    zIdx === activeZone ? null : (
                      <button
                        key={z}
                        type="button"
                        onClick={() => moveZone(it.id, zIdx)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3 text-[var(--muted)]" aria-hidden="true" />
                        <span>{z.split('/')[0].trim()}</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* God Mode Gated Add Item Form */}
        {godMode ? (
          <form
            onSubmit={handleAddItem}
            className="rounded-2xl bg-[var(--surface)] border border-[var(--accent)]/60 p-4 space-y-2.5"
          >
            <h3 className="text-sm font-semibold text-[var(--text)] m-0">
              Add Item to {zones[activeZone]} (God Mode)
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Item name"
                aria-label="New item name"
                className="col-span-2 min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                placeholder="Qty"
                aria-label="New item quantity"
                className="min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Notes or mechanical bonus (optional)"
                aria-label="New item notes"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-sm font-semibold hover:opacity-90 cursor-pointer shrink-0"
              >
                Add Item
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl bg-[var(--surface)]/70 border border-[var(--border)] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--muted)]">
            <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            <span>
              Equip, stow, or spend charges freely. Unlock God Mode in Sheet or Settings to spawn or delete items manually.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
