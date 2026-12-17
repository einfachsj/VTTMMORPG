import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

import { createAetherfallServer } from '../server/index.js';
import { ICONIC_PRESETS, computeCharacterStats } from '../shared/pf2e/character-engine.js';
import { coinsToCp } from '../shared/pf2e/economy-engine.js';
import { MSG, makePacket } from '../shared/protocol/messages.js';

async function waitForPacket(received, predicate, timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const match = received.find(predicate);
    if (match) return match;
    await new Promise((r) => setTimeout(r, 20));
  }
  return null;
}

test('Full Authoritative MMO Server Integration: HTTP, /api/config, Rule Coach 422, Admin 1234, Unstuck, Door Toggle, Speech Bubble + AI Hook, 20 Hz Realtime Combat (RT_SKILL & MOVE_STEER), P2P Anti-Dupe, World Swap & 100-Bot AOI', async () => {
  const srv = createAetherfallServer({ port: 0, sqlitePath: ':memory:', adminPassword: '1234' });
  const { port, url } = await srv.start();

  try {
    // 1. Health, /api/config, Client, Admin, Docs & standalone web routes!
    const h1 = await fetch(`${url}/api/health`).then((r) => r.json());
    assert.equal(h1.ok, true);
    assert.equal(h1.tickRateHz, 20);

    const cfg = await fetch(`${url}/api/config`).then((r) => r.json());
    assert.equal(cfg.ok, true);
    assert.equal(cfg.config.branding.title, 'VTTMMORPG');
    assert.equal(cfg.config.branding.subtitle, 'Gridless Real-Time Tactical MMO-RPG');
    assert.equal(cfg.config.features.realtimeMmoCombat, true);
    assert.equal(cfg.config.server.tickRateHz, 20);
    assert.equal(cfg.startMapId, 'tavern_unterwegs');

    const htmlMain = await fetch(`${url}/`);
    assert.equal(htmlMain.status, 200);
    assert.ok((htmlMain.headers.get('content-security-policy') || '').includes("'self'"));
    assert.equal((await fetch(`${url}/admin/`)).status, 200);
    assert.equal((await fetch(`${url}/docs/`)).status, 200);

    // 2. Server-Side PF2e Rule Coach Gate: Rejects illegal Fighter with Fireball (HTTP 422)!
    const badChar = { ...ICONIC_PRESETS.bram_fighter, id: 'bad-fighter', spells: ['fireball'] };
    const badRes = await fetch(`${url}/api/characters`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character: badChar }),
    });
    assert.equal(badRes.status, 422);

    // Legal Character passes & persists!
    const goodChar = { ...ICONIC_PRESETS.bram_fighter, id: 'hero-1', name: 'Sir Aldric' };
    const goodRes = await fetch(`${url}/api/characters`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character: goodChar }),
    });
    assert.equal(goodRes.status, 201);

    // 3. Admin Auth ('1234') + Unauthorized Rejection
    const unauth = await fetch(`${url}/api/admin/overview`);
    assert.equal(unauth.status, 401);

    const badLogin = await fetch(`${url}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await fetch(`${url}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: '1234', actor: 'TestMod' }),
    }).then((r) => r.json());
    assert.equal(loginRes.ok, true);
    const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${loginRes.token}` };

    // 4. Live WebSocket Client under /ws + Speech Bubble + Door Toggle + RT_SKILL + MOVE_STEER + 20 Hz Tick + Unstuck + 100-Bot Swarm!
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const received = [];
    const welcome = await new Promise((resolve, reject) => {
      ws.on('error', reject);
      ws.on('message', (data) => {
        const pkt = JSON.parse(String(data));
        received.push(pkt);
        if (pkt.t === MSG.WELCOME) resolve(pkt.p);
      });
    });
    assert.ok(welcome.clientId);
    assert.equal(welcome.scene.id, 'tavern_unterwegs');
    const bramStats = computeCharacterStats(ICONIC_PRESETS.bram_fighter);
    const grokStats = computeCharacterStats(ICONIC_PRESETS.grok_barbarian);
    const selfWelcomeEnt = welcome.entities.find((e) => e.id === welcome.clientId);
    assert.ok(selfWelcomeEnt?.rt, 'Player entity must include compact rt state on WELCOME');
    assert.equal(selfWelcomeEnt.rt.maxPips, 3);
    assert.equal(selfWelcomeEnt.rt.alive, true);
    assert.equal(selfWelcomeEnt.maxHp, bramStats.maxHp, 'Default preset-bram Fighter maxHp should match PF2e stats');

    // Test MSG.HELLO syncing live PF2e stats when switching to Grok Barbarian
    ws.send(JSON.stringify(makePacket(MSG.HELLO, { name: 'Grok Stormcleaver', charId: 'preset-grok' })));
    const helloDelta = await waitForPacket(
      received,
      (m) => m.t === MSG.WORLD_DELTA && m.p.entities?.some((e) => e.id === welcome.clientId && e.maxHp === grokStats.maxHp),
    );
    assert.ok(helloDelta, 'HELLO must sync live player stats immediately');
    const syncedGrok = helloDelta.p.entities.find((e) => e.id === welcome.clientId);
    assert.equal(syncedGrok.ac, grokStats.ac);
    assert.equal(syncedGrok.rt.attackBonus, grokStats.strikes[0].attackBonus);
    assert.equal(syncedGrok.rt.damageFormula, grokStats.strikes[0].damageFormula);

    // Test MSG.MOVE_STEER smooth continuous steering + facingRad update
    ws.send(JSON.stringify(makePacket(MSG.MOVE_STEER, { x: 52.5, y: 51.5, facingRad: 0.75 })));
    const steerDelta = await waitForPacket(
      received,
      (m) => m.t === MSG.WORLD_DELTA && m.p.entities?.some(
        (e) => e.id === welcome.clientId && Math.abs(e.x - 52.5) < 0.2 && Math.abs((e.rt?.facingRad ?? 0) - 0.75) < 0.01,
      ),
    );
    assert.ok(steerDelta, 'MOVE_STEER must move entity smoothly and update entity.rt.facingRad');
    assert.ok(Array.isArray(steerDelta.p.telegraphs), 'WORLD_DELTA must include telegraphs array');

    // Test MSG.RT_SKILL: Strike -> broadcasts MSG.RT_VFX and spends 1 Action Pip + increments MAP!
    ws.send(JSON.stringify(makePacket(MSG.RT_SKILL, { skillId: 'strike', targetX: 58, targetY: 51.5 })));
    const strikeVfx = await waitForPacket(
      received,
      (m) => m.t === MSG.RT_VFX && m.p.skillId === 'strike' && Array.isArray(m.p.vfx) && m.p.vfx.some((v) => v.kind === 'slash'),
    );
    assert.ok(strikeVfx, 'RT_SKILL strike must broadcast MSG.RT_VFX with slash effect');
    const afterStrike = srv.shardManager.findEntity(welcome.clientId).entity;
    assert.ok(afterStrike.rt.pips < 3, 'Strike must consume 1 Action Pip');
    assert.equal(afterStrike.rt.mapCount, 1, 'Strike must increment rolling MAP count');

    // Wait for 20 Hz simulation ticks to decay 0.25s GCD naturally & regenerate pips slightly
    await new Promise((r) => setTimeout(r, 320));
    const afterGcdEnt = srv.shardManager.findEntity(welcome.clientId).entity;
    assert.equal(afterGcdEnt.rt.gcdSec, 0, '20 Hz tick must decay GCD smoothly to 0');

    // Test MSG.RT_SKILL: Raise Shield -> broadcasts MSG.RT_VFX and sets shieldUpSec > 0 + spends 1 Pip!
    const pipsBeforeShield = afterGcdEnt.rt.pips;
    ws.send(JSON.stringify(makePacket(MSG.RT_SKILL, { skillId: 'shield' })));
    const shieldVfx = await waitForPacket(
      received,
      (m) => m.t === MSG.RT_VFX && m.p.skillId === 'shield' && Array.isArray(m.p.vfx) && m.p.vfx.some((v) => v.kind === 'shield'),
    );
    assert.ok(shieldVfx, 'RT_SKILL shield must broadcast MSG.RT_VFX with shield effect');
    assert.ok(
      shieldVfx.p.floatingTexts.some((ft) => ft.text.includes('SHIELD UP')),
      'RT_SKILL shield must include SHIELD UP floating text',
    );
    const shieldDelta = await waitForPacket(
      received,
      (m) => m.t === MSG.WORLD_DELTA && m.p.entities?.some(
        (e) => e.id === welcome.clientId && (e.rt?.shieldUpSec ?? 0) > 0 && (e.rt?.pips ?? 3) < pipsBeforeShield,
      ),
    );
    assert.ok(shieldDelta, 'WORLD_DELTA after shield must expose updated compact rt.pips and rt.shieldUpSec');
    const compactRt = shieldDelta.p.entities.find((e) => e.id === welcome.clientId).rt;
    for (const key of ['pips', 'maxPips', 'mapCount', 'mapDecaySec', 'shieldUpSec', 'reactionCd', 'frightened', 'facingRad', 'windup', 'alive']) {
      assert.ok(key in compactRt, `Compact rt state missing key: ${key}`);
    }

    // Verify 20 Hz direct shard ticking returns active shard output & regenerates pips
    const pipsBeforeTick = srv.shardManager.findEntity(welcome.clientId).entity.rt.pips;
    const rtOut = srv.shardManager.tick(0.05, Date.now());
    assert.ok(Array.isArray(rtOut) && rtOut.some((o) => o.sceneId === 'tavern_unterwegs'), '20 Hz tick must step active player shards');
    assert.ok(
      srv.shardManager.findEntity(welcome.clientId).entity.rt.pips > pipsBeforeTick,
      '20 Hz tick must smoothly regenerate spent Action Pips',
    );

    // Test Speech Bubble broadcast (passes through StoryDirectorHook in pass-through mode!)
    ws.send(JSON.stringify(makePacket(MSG.SPEECH_BUBBLE, { text: 'A mug of ale, innkeeper!' })));
    const bubblePkt = await waitForPacket(
      received,
      (m) => m.t === MSG.SPEECH_BUBBLE && m.p.text === 'A mug of ale, innkeeper!',
    );
    assert.ok(bubblePkt);

    // Test AI StoryDirectorHook extensibility (register mock provider -> verify aiReply broadcast!)
    srv.storyDirector.setEnabled(true).registerProvider(async (ctx) => ({
      handled: true,
      speechBubble: ctx.text,
      aiReply: { speakerId: 'npc-wirt', speakerName: 'Bram the Innkeeper', text: 'Coming right up!' },
    }));
    ws.send(JSON.stringify(makePacket(MSG.SPEECH_BUBBLE, { text: 'Hello innkeeper!' })));
    const aiReplyPkt = await waitForPacket(
      received,
      (m) => m.t === MSG.SPEECH_BUBBLE && m.p.entityId === 'npc-wirt',
    );
    assert.ok(aiReplyPkt);
    assert.equal(aiReplyPkt.p.text, 'Coming right up!');

    // Test Live Door Toggle broadcast!
    ws.send(JSON.stringify(makePacket(MSG.DOOR_TOGGLE, { doorId: 'door-tav-office' })));
    const patchPkt = await waitForPacket(
      received,
      (m) => m.t === MSG.SCENE_PATCH && m.p.toggledDoorId === 'door-tav-office',
    );
    assert.ok(patchPkt);
    assert.equal(patchPkt.p.open, true);

    // Force player stuck inside wall, then rescue via Admin Unstuck endpoint!
    srv.shardManager.forceStuckEntity(welcome.clientId);
    const unstuck = await fetch(`${url}/api/admin/unstuck`, {
      method: 'POST', headers: authHeaders,
      body: JSON.stringify({ entityId: welcome.clientId, forceToSpawn: true }),
    }).then((r) => r.json());
    assert.equal(unstuck.ok, true);
    assert.equal(unstuck.dest.x, 49.5);

    // Spawn 100 Virtual MMO Bots & verify 20 Hz Server Tick < 25ms!
    const botsRes = await fetch(`${url}/api/admin/bots`, {
      method: 'POST', headers: authHeaders,
      body: JSON.stringify({ count: 100, sceneId: 'tavern_unterwegs' }),
    }).then((r) => r.json());
    assert.equal(botsRes.activeBots, 100);
    srv.shardManager.tick(0.05, Date.now());
    assert.ok(srv.shardManager.lastTickMs < 25, `Expected 20 Hz tick < 25ms, got ${srv.shardManager.lastTickMs}ms`);

    ws.close();

    // 5. Atomic P2P Trade Escrow: Coin Conservation + Anti-Bait-and-Switch Dual-Lock!
    const openTr = await fetch(`${url}/api/economy/p2p/open`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ charIdA: 'preset-bram', charIdB: 'preset-aelia' }),
    }).then((r) => r.json());
    assert.equal(openTr.ok, true);

    const tid = openTr.trade.id;
    await fetch(`${url}/api/economy/p2p/${tid}/offer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ charId: 'preset-bram', cp: 100, items: [] }),
    });
    await fetch(`${url}/api/economy/p2p/${tid}/lock`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ charId: 'preset-bram' }),
    });
    // Offer mutation MUST unlock Party A!
    const mutated = await fetch(`${url}/api/economy/p2p/${tid}/offer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ charId: 'preset-aelia', cp: 200, items: [] }),
    }).then((r) => r.json());
    assert.equal(mutated.trade.partyA.locked, false);

    // Dual-lock & Dual-confirm commits atomically!
    await fetch(`${url}/api/economy/p2p/${tid}/lock`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ charId: 'preset-bram' }) });
    await fetch(`${url}/api/economy/p2p/${tid}/lock`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ charId: 'preset-aelia' }) });
    await fetch(`${url}/api/economy/p2p/${tid}/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ charId: 'preset-bram', offerHash: mutated.trade.offerHash }) });
    const committed = await fetch(`${url}/api/economy/p2p/${tid}/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ charId: 'preset-aelia', offerHash: mutated.trade.offerHash }) }).then((r) => r.json());
    assert.equal(committed.committed, true);
    // Bram started 339cp (-100+200 = 439cp), Aelia started 800cp (-200+100 = 700cp) -> total conserved (1139cp)!
    assert.equal(coinsToCp(committed.charA.coins), 439);
    assert.equal(coinsToCp(committed.charB.coins), 700);

    // 6. Custom WorldPack Hot-Swap!
    const swapRes = await fetch(`${url}/api/world/packs`, {
      method: 'POST', headers: authHeaders,
      body: JSON.stringify({
        pack: { name: 'Custom Test World', mode: 'custom-image', imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=' },
        activate: true,
      }),
    }).then((r) => r.json());
    assert.equal(swapRes.ok, true);
    assert.equal(swapRes.world.mode, 'custom-image');

    // 7. Browser ESM Module Graph Crawler under standalone web root!
    async function crawlModuleGraph(entryUrl) {
      const visited = new Set();
      const queue = [entryUrl];
      while (queue.length) {
        const cur = queue.shift();
        if (visited.has(cur)) continue;
        visited.add(cur);
        const res = await fetch(cur);
        assert.equal(res.status, 200, `Failed to load browser ESM module: ${cur}`);
        const code = await res.text();
        const importRe = /from\s+['"]([^'"]+\.js)['"]/g;
        let m;
        while ((m = importRe.exec(code)) !== null) {
          const resolved = new URL(m[1], cur).href;
          if (!visited.has(resolved)) queue.push(resolved);
        }
      }
      return visited.size;
    }

    const rootModules = await crawlModuleGraph(`${url}/js/main.js`);
    assert.ok(rootModules >= 20, `Expected >=20 crawled client+shared modules under /, got ${rootModules}`);
    const adminModules = await crawlModuleGraph(`${url}/admin/admin.js`);
    assert.ok(adminModules >= 4);
  } finally {
    await srv.stop();
  }
});
