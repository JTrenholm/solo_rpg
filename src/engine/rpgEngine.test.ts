import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterCampaign } from './defaults';
import {
  advanceClock,
  applyStateDeltas,
  buildCompactStateSnapshot,
  buildSlashCommandResponse,
  extractStreamingProse,
  formatClock,
  parseDiceExpr,
  parseGameplayOutput,
  resolveD100Roll,
  resolvePendingRollFromSheet,
  rollDiceExpr,
  safeParseJson,
} from './rpgEngine';

test('clock formatting and day rollover work accurately', () => {
  const clock = { day: 1, minutes: 1410 }; // 23:30
  assert.equal(formatClock(clock), 'D1 23:30');
  advanceClock(clock, 45);
  assert.equal(formatClock(clock), 'D2 00:15');
});

test('dice expression parser and roller handle standard and modified dice', () => {
  const parsed = parseDiceExpr('2d6+3');
  assert.deepEqual(parsed, { count: 2, sides: 6, mod: 3, label: '2d6+3' });
  assert.equal(parseDiceExpr('invalid'), null);

  const rolled = rollDiceExpr('2d6+3', () => 0.5); // each die => floor(3)+1 = 4
  assert.ok(rolled);
  assert.equal(rolled.total, 11);
  assert.equal(rolled.detail, '2d6+3 = 11 [4, 4] +3');
});

test('d100 roll resolution handles crits, clean hits, success with a cost / costly hit, hard fails, and fumbles', () => {
  assert.equal(resolveD100Roll('Stealth', 60, 4).outcome, 'CRITICAL SUCCESS');
  assert.equal(resolveD100Roll('Stealth', 60, 55).outcome, 'CLEAN SUCCESS');
  const swc = resolveD100Roll('Stealth', 60, 75);
  assert.equal(swc.outcome, 'SUCCESS WITH A COST');
  assert.equal(swc.tone, 'warn');
  const costlyCombat = resolveD100Roll('Ranged', 60, 75, { combatActive: true });
  assert.equal(costlyCombat.outcome, 'COSTLY HIT (TRADE BLOWS)');
  assert.equal(costlyCombat.tone, 'warn');
  assert.equal(resolveD100Roll('Stealth', 60, 76).outcome, 'HARD FAILURE');
  assert.equal(resolveD100Roll('Stealth', 60, 99).outcome, 'CRITICAL FUMBLE');
});

test('safeParseJson strips think blocks, fences, trailing commas, and repairs truncated JSON', () => {
  const raw = `<think>calculating odds</think>\n\`\`\`json\n{"choices":["Sneak","Talk",],"pending_roll":null}\n\`\`\``;
  const parsed = safeParseJson<{ choices: string[]; pending_roll: null }>(raw);
  assert.deepEqual(parsed.choices, ['Sneak', 'Talk']);

  const truncated = '{"narrative":"You pry open the iron grate.","choices":["Descend","Listen"';
  const repaired = safeParseJson<{ narrative: string; choices: string[] }>(truncated);
  assert.equal(repaired.narrative, 'You pry open the iron grate.');
  assert.deepEqual(repaired.choices, ['Descend', 'Listen']);
});

test('extractStreamingProse hides state marker while streaming narrative cleanly', () => {
  const s1 = extractStreamingProse('<think>planning</think>You step onto the mossy stairs.');
  assert.equal(s1.prose, 'You step onto the mossy stairs.');
  assert.equal(s1.inStateBlock, false);

  const s2 = extractStreamingProse('You step onto the mossy stairs.\n<<<STATE>>>{"choices":["A"]}');
  assert.equal(s2.prose, 'You step onto the mossy stairs.');
  assert.equal(s2.inStateBlock, true);
});

test('parseGameplayOutput splits prose and structured state deltas cleanly', () => {
  const raw = `Torchlight flickers off wet stone.\n\n<<<STATE>>>\n{"choices":["Check alcove","Draw blade"],"pending_roll":null,"state_deltas":{"currency1_delta":15,"currency1_reason":"Goblin pouch","time_minutes_elapsed":10}}\n<<<END>>>`;
  const out = parseGameplayOutput(raw);
  assert.equal(out.narrative, 'Torchlight flickers off wet stone.');
  assert.deepEqual(out.choices, ['Check alcove', 'Draw blade']);
  assert.equal(out.state_deltas?.currency1_delta, 15);
});

test('applyStateDeltas updates resources, blocks duplicate payouts, tracks gear/NPCs, and triggers permadeath', () => {
  const camp = createStarterCampaign(1);
  const startGold = camp.character.currency1;

  const r1 = applyStateDeltas(camp, {
    currency1_delta: 50,
    currency1_reason: 'Crate bounty',
    currency2_delta: 40,
    currency2_reason: 'Cleared Gatehouse',
    local_threat_delta: 2,
    items_add: [{ name: 'Iron Key', zoneIdx: 1, qty: 1 }],
    items_ammo_delta: [{ name: 'Pitch Torches', delta: -1 }],
    npcs_upsert: [{ name: 'Marta Greaves', trust_delta: 10 }],
    messages_add: [{ sender: 'Garrik Ironhand', text: 'Swing by when you want that blade honed.' }],
  });

  assert.equal(camp.character.currency1, startGold + 50);
  assert.equal(camp.character.currency2, 40);
  assert.equal(camp.character.localThreat, 2);
  assert.equal(camp.inventory.some((i) => i.name === 'Iron Key'), true);
  assert.equal(camp.inventory.find((i) => i.name === 'Pitch Torches')?.ammo, 2);
  assert.equal(camp.npcs.find((n) => n.name === 'Marta Greaves')?.trust, 25);
  assert.equal(r1.gotMessage, true);

  // Duplicate payout within 3 turns should be blocked
  const rDup = applyStateDeltas(camp, {
    currency1_delta: 50,
    currency1_reason: 'Crate bounty',
  });
  assert.equal(camp.character.currency1, startGold + 50);
  assert.ok(rDup.pills.some((p) => p.text.includes('Blocked dup')));

  // Permadeath check
  const rDead = applyStateDeltas(camp, { is_dead: true, cause_of_death: 'Crushed by portcullis.' });
  assert.equal(camp.status, 'DEAD');
  assert.equal(camp.character.harmTier, 4);
  assert.equal(rDead.diedCause, 'Crushed by portcullis.');
  assert.ok(camp.obituary);
});

test('slash commands and compact state snapshot produce clean summaries', () => {
  const camp = createStarterCampaign(1);
  const statusOut = buildSlashCommandResponse(camp, '/status');
  assert.ok(statusOut && statusOut.includes('Rowan Vale'));

  const questsOut = buildSlashCommandResponse(camp, '/quests');
  assert.ok(questsOut && questsOut.includes('Recover the Stolen Supply Crates'));

  const snap = buildCompactStateSnapshot(camp, true);
  assert.equal(snap.world, 'Brindleford & The Sunken Keep');
  assert.equal(snap.loc?.id, 'brindleford');
});

test('applyStateDeltas audits threat math with before->after pills, caps spikes, and coerces string numbers', () => {
  const camp = createStarterCampaign(1);
  assert.equal(camp.character.localThreat, 0);

  // String-encoded "+2" advances 0 -> 2 with audited pill
  const r1 = applyStateDeltas(camp, {
    local_threat_delta: '+2' as unknown as number,
  });
  assert.equal(camp.character.localThreat, 2);
  assert.ok(r1.pills.some((p) => p.text === 'Danger +2 (0→2)'));

  // Excessive single-turn jump (+9) is capped to +2 (2 -> 4), never printing misleading "+9"
  const r2 = applyStateDeltas(camp, {
    local_threat_delta: 9,
  });
  assert.equal(camp.character.localThreat, 4);
  assert.ok(r2.pills.some((p) => p.text === 'Danger +2 (2→4)'));

  // Push to cap 5/5, then another +2 yields 0 actual change and emits no phantom "+2" pill
  applyStateDeltas(camp, { local_threat_delta: 1 });
  assert.equal(camp.character.localThreat, 5);
  const r3 = applyStateDeltas(camp, {
    local_threat_delta: 2,
  });
  assert.equal(camp.character.localThreat, 5);
  assert.equal(r3.pills.some((p) => p.text.includes('Danger +2')), false);

  // harm_tier_delta increments harm cleanly and audits before->after
  const rHarm = applyStateDeltas(camp, {
    harm_tier_delta: 1,
  });
  assert.equal(camp.character.harmTier, 1);
  assert.ok(rHarm.pills.some((p) => p.text.includes('Harm')));
});

test('resolvePendingRollFromSheet enforces authoritative sheet skill % and non-duplicated injury penalty', () => {
  const camp = createStarterCampaign(1);
  // Rowan Vale has Stealth: 65 in starter campaign; AI sends hallucinated base_pct: 90 and wrong target_pct: 95
  camp.character.injuries = [{ id: 'inj_1', name: 'Sprained Ankle', tier: 1, penaltyPct: -15 }];
  const stealthSkill = camp.character.skills.find((s) => s.name.toLowerCase().includes('stealth'));
  assert.ok(stealthSkill, 'starter campaign should have Stealth skill');

  const resolved = resolvePendingRollFromSheet(
    {
      skill: 'stealth',
      base_pct: 90,
      modifiers: [{ label: 'Dark Shadows', value: 10 }],
      target_pct: 95,
      stakes: 'Slip past the watchman.',
    },
    camp.character
  );
  assert.equal(resolved.base_pct, stealthSkill.value);
  assert.equal(resolved.target_pct, stealthSkill.value + 10 - 15);
  assert.ok(resolved.modifiers.some((m) => m.label.includes('Sprained Ankle') && m.value === -15));

  // If AI already included an injury modifier, do not double-penalize
  const resolvedNoDup = resolvePendingRollFromSheet(
    {
      skill: 'Stealth',
      base_pct: 50,
      modifiers: [{ label: 'Injury penalty', value: -15 }],
      target_pct: 35,
      stakes: 'Sneak quietly.',
    },
    camp.character
  );
  assert.equal(resolvedNoDup.modifiers.length, 1);
  assert.equal(resolvedNoDup.target_pct, stealthSkill.value - 15);
});

