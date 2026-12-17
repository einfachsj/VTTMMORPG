/**
 * VTTMMORPG // Canonical Network Protocol (vttmmorpg.v2)
 * Shared between the authoritative MMO server and the browser VTT client.
 */

export const PROTOCOL_VERSION = 'vttmmorpg.v2';

export const MSG = Object.freeze({
  // Connection & Auth
  HELLO: 'hello',
  WELCOME: 'welcome',
  PING: 'ping',
  PONG: 'pong',
  ERROR: 'error',

  // World, Scenes, LOD & Gridless Movement
  SCENE_JOIN: 'scene_join',
  SCENE_SNAPSHOT: 'scene_snapshot',
  WORLD_DELTA: 'world_delta',
  MOVE_INTENT: 'move_intent',
  MOVE_STEER: 'move_steer',
  TOKEN_TELEPORT: 'token_teleport',
  SCENE_PATCH: 'scene_patch',
  DOOR_TOGGLE: 'door_toggle',
  WORLD_SWAPPED: 'world_swapped',
  SIT_CHAIR: 'sit_chair',
  CHUNK_TRANSITION: 'chunk_transition',
  WORLD_TIME_SYNC: 'world_time_sync',

  // Speech Bubbles, AI Story Hook, Dice & Social
  CHAT_SEND: 'chat_send',
  CHAT_MESSAGE: 'chat_message',
  SPEECH_BUBBLE: 'speech_bubble',
  STORY_EVENT: 'story_event',
  DICE_ROLL: 'dice_roll',
  PING_CANVAS: 'ping_canvas',

  // Authoritative PF2e & Realtime Action Combat
  COMBAT_START: 'combat_start',
  COMBAT_STATE: 'combat_state',
  COMBAT_ACTION: 'combat_action',
  COMBAT_STEP_AI: 'combat_step_ai',
  COMBAT_END_TURN: 'combat_end_turn',
  COMBAT_RESET: 'combat_reset',
  RT_SKILL: 'rt_skill',
  RT_VFX: 'rt_vfx',
  RT_TELEGRAPH: 'rt_telegraph',

  // P2P Trade Escrow & Market
  TRADE_INVITE: 'trade_invite',
  TRADE_UPDATE: 'trade_update',
  TRADE_LOCK: 'trade_lock',
  TRADE_CONFIRM: 'trade_confirm',
  TRADE_CANCEL: 'trade_cancel',
  TRADE_STATE: 'trade_state',
  MARKET_TICK: 'market_tick',

  // Admin / Live GM / Moderator Mode
  ADMIN_ELEVATE: 'admin_elevate',
  ADMIN_UNSTUCK: 'admin_unstuck',
  ADMIN_MOVE_TOKEN: 'admin_move_token',
  ADMIN_SPAWN_NPC: 'admin_spawn_npc',
  ADMIN_HEAL_ALL: 'admin_heal_all',
  ADMIN_PAUSE_WORLD: 'admin_pause_world',

  // F3 Debug HUD & Bot Swarm
  DEBUG_BOT_SWARM: 'debug_bot_swarm',
  DEBUG_FORCE_STUCK: 'debug_force_stuck',
  DEBUG_TELEMETRY: 'debug_telemetry',
  DEBUG_SET_TIME: 'debug_set_time',
});

export function makePacket(type, payload = {}, reqId = null) {
  const pkt = { v: PROTOCOL_VERSION, t: type, ts: Date.now(), p: payload };
  if (reqId) pkt.reqId = reqId;
  return pkt;
}
