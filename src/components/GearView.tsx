import React, { useState } from 'react';
import { ArrowRightLeft, Lock, Minus, Plus, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { clamp, uid } from '../engine/rpgEngine';
import type { AbilityEntry, Campaign, InventoryItem } from '../engine/types';

interface Props {
  campaign: Campaign | null;
  godMode: boolean;
  activeSubtab?: number;
  onSubtabChange?: (idx: number) => void;
  onTriggerAbility?: (abilityName: string) => void;
  onUpdateCampaign: (updater: (camp: Campaign) => void) => void;
  onToast: (msg: string) => void;
}

export const GearView: React.FC<Props> = ({
  campaign,
  godMode,
  activeSubtab,
  onSubtabChange,
  onTriggerAbility,
  onUpdateCampaign,
  onToast,
}) => {
  const [internalTab, setInternalTab] = useState(0);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newNotes, setNewNotes] = useState('');

  // Inline + Add Ability/Spell form state
  const [abName, setAbName] = useState('');
  const [abCategory, setAbCategory] = useState('');
  const [abCost, setAbCost] = useState('');
  const [abEffect, setAbEffect] = useState('');
  const [abMaxUses, setAbMaxUses] = useState('');

  if (!campaign) {
    return <div className="p-4 text-sm text-[var(--muted)]">No active campaign loaded.</div>;
  }

  const zones = campaign.hudConfig.zones || ['Equipped', 'Backpack', 'Camp / Vault'];
  const abilitiesLabel = campaign.hudConfig.abilitiesLabel || 'Abilities & Spells';
  const abilities = campaign.abilities || [];

  const rawTab = activeSubtab !== undefined ? activeSubtab : internalTab;
  const currentTab = clamp(rawTab, 0, zones.length);
  const isAbilitiesTab = currentTab === zones.length;
  const activeZone = clamp(currentTab, 0, zones.length - 1);

  const selectTab = (idx: number) => {
    setInternalTab(idx);
    onSubtabChange?.(idx);
  };

  const items = campaign.inventory.filter((it) => (it.zoneIdx || 0) === activeZone);

  const moveZone = (id: string, nextZone: number) => {
    onUpdateCampaign((draft) => {
      const it = draft.inventory.find((x) => x.id === id);
      if (it) it.zoneIdx = nextZone;
    });
  };

  const adjustQty = (id: string, delta: number) => {
    if (!godMode) return;
    onUpdateCampaign((draft) => {
      const idx = draft.inventory.findIndex((x) => x.id === id);
      if (idx < 0) return;
      draft.inventory[idx].qty = (draft.inventory[idx].qty || 1) + delta;
      if (draft.inventory[idx].qty <= 0) draft.inventory.splice(idx, 1);
    });
  };

  const adjustAmmo = (id: string, delta: number) => {
    if (!godMode) return;
    onUpdateCampaign((draft) => {
      const it = draft.inventory.find((x) => x.id === id);
      if (it && Number.isFinite(it.ammo)) {
        it.ammo = clamp((it.ammo ?? 0) + delta, 0, Number.isFinite(it.maxAmmo) ? Number(it.maxAmmo) : 999);
      }
    });
  };

  const deleteItem = (id: string) => {
    if (!godMode) return;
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

  const adjustAbilityUses = (id: string, delta: number) => {
    if (!godMode) return;
    onUpdateCampaign((draft) => {
      const ab = (draft.abilities || []).find((a) => a.id === id);
      if (!ab || ab.uses === null || !Number.isFinite(ab.uses)) return;
      const cap = ab.maxUses !== null && Number.isFinite(ab.maxUses) ? ab.maxUses : Math.max(1, ab.uses);
      ab.maxUses = cap;
      ab.uses = clamp(ab.uses + delta, 0, cap);
    });
  };

  const deleteAbility = (id: string) => {
    if (!godMode) return;
    const target = abilities.find((a) => a.id === id);
    onUpdateCampaign((draft) => {
      draft.abilities = (draft.abilities || []).filter((a) => a.id !== id);
    });
    if (target) onToast(`Removed ${target.name}.`);
  };

  const handleAddAbility = (e: React.FormEvent) => {
    e.preventDefault();
    if (!godMode) return;
    const trimmedName = abName.trim();
    if (!trimmedName) {
      onToast('Enter an ability or spell name first.');
      return;
    }
    const parsedMax = abMaxUses.trim() === '' ? null : clamp(parseInt(abMaxUses, 10) || 1, 1, 99);
    const entry: AbilityEntry = {
      id: uid('ab'),
      name: trimmedName.slice(0, 72),
      category: (abCategory.trim() || 'Ability').slice(0, 32),
      cost: abCost.trim().slice(0, 36),
      effect: abEffect.trim().slice(0, 220),
      uses: parsedMax,
      maxUses: parsedMax,
      notes: '',
    };
    onUpdateCampaign((draft) => {
      if (!Array.isArray(draft.abilities)) draft.abilities = [];
      draft.abilities.push(entry);
    });
    setAbName('');
    setAbCategory('');
    setAbCost('');
    setAbEffect('');
    setAbMaxUses('');
    onToast(`Added ${entry.name} to ${abilitiesLabel}.`);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Segmented Zone + Abilities Selector (4 tabs in crisp 2x2 grid) */}
      <div className="px-3 sm:px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)] shrink-0">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
          {zones.map((z, idx) => {
            const count = campaign.inventory.filter((i) => (i.zoneIdx || 0) === idx).length;
            const selected = !isAbilitiesTab && idx === activeZone;
            return (
              <button
                key={z}
                type="button"
                data-testid={`gear-tab-zone-${idx}`}
                onClick={() => selectTab(idx)}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 min-w-0 ${
                  selected
                    ? 'bg-[var(--accent)] text-[#0b0d11]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
                title={`${z} (${count})`}
              >
                <span className="truncate">{z}</span>
                <span className="font-mono-tab shrink-0">({count})</span>
              </button>
            );
          })}
          <button
            type="button"
            data-testid="gear-tab-abilities"
            onClick={() => selectTab(zones.length)}
            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 min-w-0 ${
              isAbilitiesTab
                ? 'bg-[var(--accent-2)] text-[#0b0d11]'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
            title={`${abilitiesLabel} (${abilities.length})`}
          >
            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{abilitiesLabel}</span>
            <span className="font-mono-tab shrink-0">({abilities.length})</span>
          </button>
        </div>
      </div>

      {/* Subtab Content */}
      {isAbilitiesTab ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
          {/* Compact Skills Summary Strip */}
          {campaign.character.skills.length > 0 && (
            <section
              data-testid="abilities-skills-strip"
              aria-label="Character skills summary"
              className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Core Skills
                </span>
                <span className="text-[11px] font-mono-tab text-[var(--muted)]">
                  {campaign.character.skills.length} tracked
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {campaign.character.skills.map((sk) => (
                  <span
                    key={sk.name}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[11px]"
                  >
                    <span className="text-[var(--text)] font-medium">{sk.name}</span>
                    <span className="font-mono-tab font-bold text-[var(--accent)]">{sk.value}%</span>
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Tracked Abilities / Spells / Runes / Perks List */}
          {abilities.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-sm text-[var(--muted)]">
              No entries in {abilitiesLabel} yet. Learned spells, runes, schematics, or perks appear here automatically during play.
            </div>
          ) : (
            <div className="space-y-2.5" data-testid="abilities-list">
              {abilities.map((ab, idx) => {
                const hasUses = ab.uses !== null && Number.isFinite(ab.uses);
                const maxUses =
                  ab.maxUses !== null && Number.isFinite(ab.maxUses)
                    ? ab.maxUses
                    : hasUses
                      ? Math.max(1, ab.uses as number)
                      : null;
                return (
                  <div
                    key={ab.id}
                    data-testid={`ability-card-${idx}`}
                    className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--text)]">{ab.name}</span>
                          {ab.category && (
                            <span className="text-[10px] font-mono-tab font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--accent-2)]/12 border border-[var(--accent-2)]/40 text-[var(--accent-2)]">
                              {ab.category}
                            </span>
                          )}
                          {ab.cost && (
                            <span className="text-[10px] font-mono-tab font-semibold px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]">
                              {ab.cost}
                            </span>
                          )}
                        </div>
                        {ab.effect && (
                          <p className="m-0 text-xs text-[var(--text)]/90 leading-relaxed">{ab.effect}</p>
                        )}
                        {ab.notes && (
                          <p className="m-0 text-[11px] text-[var(--muted)] leading-snug">{ab.notes}</p>
                        )}
                      </div>
                      {godMode && (
                        <button
                          type="button"
                          data-testid={`ability-delete-${idx}`}
                          onClick={() => deleteAbility(ab.id)}
                          aria-label={`Remove ${ab.name}`}
                          title={`Remove ${ab.name}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-alt)] cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/60">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {hasUses && maxUses !== null && (
                          <>
                            <span
                              data-testid={`ability-uses-${idx}`}
                              className={`font-mono-tab text-[11px] font-bold px-2 py-1 rounded-lg border ${
                                (ab.uses ?? 0) > 0
                                  ? 'bg-[var(--bg)] border-[var(--accent-2)]/45 text-[var(--accent-2)]'
                                  : 'bg-[var(--danger)]/10 border-[var(--danger)]/45 text-[var(--danger)]'
                              }`}
                            >
                              Uses: {ab.uses}/{maxUses}
                            </span>
                            {godMode && (
                              <>
                                <button
                                  type="button"
                                  data-testid={`ability-dec-${idx}`}
                                  disabled={(ab.uses ?? 0) <= 0}
                                  onClick={() => adjustAbilityUses(ab.id, -1)}
                                  aria-label={`Spend 1 use of ${ab.name}`}
                                  className="min-h-[30px] px-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs font-bold hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                                >
                                  -1
                                </button>
                                <button
                                  type="button"
                                  data-testid={`ability-inc-${idx}`}
                                  disabled={(ab.uses ?? 0) >= maxUses}
                                  onClick={() => adjustAbilityUses(ab.id, 1)}
                                  aria-label={`Restore 1 use of ${ab.name}`}
                                  className="min-h-[30px] px-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs font-bold hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                                >
                                  +1
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        data-testid={`ability-use-${idx}`}
                        onClick={() => onTriggerAbility?.(ab.name)}
                        className="min-h-[32px] px-3 rounded-lg bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Use / Cast</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* God-Mode-Gated Inline + Add Ability/Spell Form */}
          {godMode ? (
            <form
              data-testid="add-ability-form"
              onSubmit={handleAddAbility}
              className="rounded-2xl bg-[var(--surface)] border border-[var(--accent-2)]/50 p-3.5 space-y-2.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-2)] m-0">
                + Add {abilitiesLabel.split('&')[0].trim() || 'Ability'} / Spell (God Mode)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  data-testid="ability-input-name"
                  value={abName}
                  onChange={(e) => setAbName(e.target.value)}
                  placeholder="Name (e.g. Ward of Embers)"
                  aria-label="Ability name"
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)]"
                />
                <input
                  type="text"
                  data-testid="ability-input-category"
                  value={abCategory}
                  onChange={(e) => setAbCategory(e.target.value)}
                  placeholder="Category (Spell, Rune, Perk...)"
                  aria-label="Ability category"
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  data-testid="ability-input-cost"
                  value={abCost}
                  onChange={(e) => setAbCost(e.target.value)}
                  placeholder="Cost (Passive, 1 Charge...)"
                  aria-label="Ability cost"
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)]"
                />
                <input
                  type="number"
                  min={1}
                  max={99}
                  data-testid="ability-input-uses"
                  value={abMaxUses}
                  onChange={(e) => setAbMaxUses(e.target.value)}
                  placeholder="Max Uses (blank = passive)"
                  aria-label="Ability max uses"
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="ability-input-effect"
                  value={abEffect}
                  onChange={(e) => setAbEffect(e.target.value)}
                  placeholder="Effect / mechanical rule"
                  aria-label="Ability effect"
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)]"
                />
                <button
                  type="submit"
                  data-testid="ability-submit-btn"
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent-2)] text-[#0b0d11] text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          ) : (
            <div
              data-testid="abilities-godmode-lock"
              className="rounded-xl bg-[var(--surface)]/70 border border-[var(--border)] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--muted)]"
            >
              <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
              <span>
                Use / Cast abilities freely. Unlock God Mode in Sheet or Settings to add, delete, or adjust ability charges manually.
              </span>
            </div>
          )}
        </div>
      ) : (
        /* Item List + God-Mode-Gated Add Form */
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

                    {godMode && Number.isFinite(it.ammo) && (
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
                        <button
                          type="button"
                          disabled={Number.isFinite(it.maxAmmo) && (it.ammo ?? 0) >= Number(it.maxAmmo)}
                          onClick={() => adjustAmmo(it.id, 1)}
                          aria-label={`Restore charge of ${it.name}`}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        >
                          Refill +1
                        </button>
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
            <div
              data-testid="gear-godmode-lock"
              className="rounded-xl bg-[var(--surface)]/70 border border-[var(--border)] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--muted)]"
            >
              <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
              <span>
                Equip or stow gear freely. Unlock God Mode in Sheet or Settings to add, delete, or adjust item quantities and charges.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
