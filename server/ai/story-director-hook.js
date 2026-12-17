/**
 * unterwegs // AI Story Director Hook (Erweiterungsschnittstelle / Extension Point)
 * ==============================================================================
 *
 * Diese Datei ist die bewusst vorgesehene ("angestupste") Andockstelle für eine
 * zukünftige KI-Story-Engine (LLM / lokales Modell / Narrativ-Director).
 *
 * Aktuelles Standardverhalten (Pass-Through):
 *   Solange kein Provider registriert ist oder der Hook deaktiviert bleibt,
 *   gibt `onPlayerSpeech(...)` unverändert zurück:
 *     `{ handled: false, speechBubble: text, aiReply: null, storyPatch: null }`
 *
 * Integrationsbeispiel für zukünftige KI-Entwickler:
 * ```js
 * import { StoryDirectorHook } from './server/ai/story-director-hook.js';
 *
 * const storyDirector = new StoryDirectorHook({ enabled: true, timeoutMs: 8000 });
 *
 * storyDirector.registerProvider(async (ctx, { signal }) => {
 *   // ctx enthält: { playerId, playerName, character, text, sceneId, positionFt, nearbyNpcs, recentHistory }
 *   if (!ctx.text.toLowerCase().includes('wirtin')) {
 *     return { handled: false, speechBubble: ctx.text, aiReply: null, storyPatch: null };
 *   }
 *
 *   return {
 *     handled: true,
 *     speechBubble: ctx.text,
 *     aiReply: {
 *       speakerId: 'npc_wirtin_mira',
 *       speakerName: 'Wirtin Mira',
 *       text: 'Willkommen in der Taverne Unterwegs! Habt ihr die Nebellichter am Osttor gesehen?',
 *       mood: 'mysterious',
 *       positionFt: { x: 35, y: 25 },
 *     },
 *     storyPatch: {
 *       sceneFlags: { quest_osttor_offered: true },
 *       updateNpcs: [{ id: 'npc_wirtin_mira', mood: 'mysterious' }],
 *       spawnNpcs: [],
 *       triggerEvents: [{ type: 'quest_hint', id: 'osttor_nebel' }],
 *       journalEntries: [
 *         { title: 'Gerücht am Tresen', content: 'Wirtin Mira sprach von seltsamen Nebellichtern am Osttor.' },
 *       ],
 *     },
 *   };
 * }, { name: 'custom-llm-director', version: '1.0.0' });
 * ```
 */

/**
 * @typedef {Object} PositionFt
 * @property {number} x - X-Koordinate des Tokens in Fuß (ft)
 * @property {number} y - Y-Koordinate des Tokens in Fuß (ft)
 */

/**
 * @typedef {Object} PlayerSpeechInput
 * @property {string} playerId - Eindeutige Client-/Spieler-ID
 * @property {string} playerName - Anzeigename des Spielers
 * @property {Object|null} [character] - Aktiver PF2e-Charakterbogen (Name, Ancestry, Class, Level, Conditions, ...)
 * @property {string} text - Eingabetext aus der zentrierten Text-Bubble
 * @property {string} [sceneId] - Aktuelle Szenen-ID (z. B. "tavern_unterwegs")
 * @property {PositionFt|null} [positionFt] - Aktuelle Token-Position in Fuß
 * @property {Array<Object>} [nearbyNpcs] - Optionale Liste naher NPCs in Hörweite
 * @property {Object|null} [worldContext] - Optionaler Szenen-/Weltzustand (Zeit, Wetter, Flags)
 */

/**
 * @typedef {Object} StoryAiReply
 * @property {string} speakerId - ID des antwortenden NPCs oder "narrator"
 * @property {string} speakerName - Anzeigename für Sprechblase & Chatlog
 * @property {string} text - Antworttext des NPCs / Erzählers
 * @property {string|null} [mood] - Optionale Stimmung ("warm", "suspicious", "urgent", ...)
 * @property {PositionFt|null} [positionFt] - Optionale Position für die NPC-Sprechblase
 */

/**
 * @typedef {Object} StoryPatch
 * @property {Array<Object>} [spawnNpcs] - Neu zu spawnende NPCs/Kreaturen in der Szene
 * @property {Array<Object>} [updateNpcs] - Live-Änderungen an bestehenden NPCs (Mood, Position, Dialog)
 * @property {Record<string, unknown>} [sceneFlags] - Story-/Quest-Flags für die Szene oder Kampagne
 * @property {Array<Object>} [triggerEvents] - Live-Welt- oder Szenen-Events (Wetter, Licht, Hinterhalt, Tür)
 * @property {Array<Object>} [journalEntries] - Freigeschaltete Lore-/Tagebucheinträge
 * @property {Object|null} [combatTrigger] - Optionaler PF2e-Encounter-Startimpuls
 */

/**
 * @typedef {Object} StoryDirectorResult
 * @property {boolean} handled - True, falls ein KI-Provider die Eingabe aktiv verarbeitet hat
 * @property {string} speechBubble - Text, der über dem Spieler-Token in der Sprechblase erscheint
 * @property {StoryAiReply|null} aiReply - Optionale NPC-/Erzähler-Antwort
 * @property {StoryPatch|null} storyPatch - Optionale Live-Änderung an Story, NPCs oder Events
 */

/**
 * @callback StoryProviderFn
 * @param {PlayerSpeechInput & { timestamp: number, recentHistory: Array<Object> }} context
 * @param {{ signal: AbortSignal }} runtime
 * @returns {Promise<Partial<StoryDirectorResult>|null|undefined>|Partial<StoryDirectorResult>|null|undefined}
 */

function normalizePosition(positionFt) {
  if (!positionFt || typeof positionFt !== 'object') return null;
  const x = Number(positionFt.x);
  const y = Number(positionFt.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function normalizeAiReply(reply) {
  if (!reply || typeof reply !== 'object') return null;
  const text = typeof reply.text === 'string' ? reply.text.trim() : '';
  if (!text) return null;
  return {
    speakerId: String(reply.speakerId || 'narrator'),
    speakerName: String(reply.speakerName || 'Erzähler'),
    text,
    mood: reply.mood ? String(reply.mood) : null,
    positionFt: normalizePosition(reply.positionFt),
  };
}

function normalizeStoryPatch(patch) {
  if (!patch || typeof patch !== 'object') return null;
  const normalized = {
    spawnNpcs: Array.isArray(patch.spawnNpcs) ? patch.spawnNpcs : [],
    updateNpcs: Array.isArray(patch.updateNpcs) ? patch.updateNpcs : [],
    sceneFlags: patch.sceneFlags && typeof patch.sceneFlags === 'object' && !Array.isArray(patch.sceneFlags)
      ? { ...patch.sceneFlags }
      : {},
    triggerEvents: Array.isArray(patch.triggerEvents) ? patch.triggerEvents : [],
    journalEntries: Array.isArray(patch.journalEntries) ? patch.journalEntries : [],
    combatTrigger: patch.combatTrigger && typeof patch.combatTrigger === 'object' ? { ...patch.combatTrigger } : null,
  };

  const hasContent = (
    normalized.spawnNpcs.length > 0
    || normalized.updateNpcs.length > 0
    || Object.keys(normalized.sceneFlags).length > 0
    || normalized.triggerEvents.length > 0
    || normalized.journalEntries.length > 0
    || normalized.combatTrigger !== null
  );

  return hasContent ? normalized : null;
}

export class StoryDirectorHook {
  /**
   * @param {Object} [options]
   * @param {boolean} [options.enabled=true] - Globales Feature-Gate (kann via config/game.config.json gesteuert werden)
   * @param {number} [options.timeoutMs=8000] - Maximale Antwortzeit eines externen KI-Providers in ms
   * @param {number} [options.maxContextMessages=20] - Größe des Kontext-Ringpuffers für Dialoghistorie
   * @param {boolean} [options.allowStoryPatches=true] - Erlaubt Live-Story-Patches durch den KI-Provider
   * @param {boolean} [options.allowNpcSpeech=true] - Erlaubt NPC-/Erzähler-Antworten durch den KI-Provider
   * @param {{ warn?: Function, info?: Function }} [options.logger=console] - Optionaler Logger
   */
  constructor(options = {}) {
    this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;
    this.timeoutMs = Math.max(250, Number(options.timeoutMs ?? 8000) || 8000);
    this.maxContextMessages = Math.max(0, Number(options.maxContextMessages ?? 20) || 20);
    this.allowStoryPatches = options.allowStoryPatches !== undefined ? Boolean(options.allowStoryPatches) : true;
    this.allowNpcSpeech = options.allowNpcSpeech !== undefined ? Boolean(options.allowNpcSpeech) : true;
    this.logger = options.logger || console;

    /** @type {StoryProviderFn|null} */
    this._provider = null;
    /** @type {{ name: string, version: string, registeredAt: number }|null} */
    this._providerMeta = null;
    /** @type {Array<Object>} */
    this._history = [];
    this._stats = {
      invocations: 0,
      passThroughs: 0,
      handled: 0,
      errors: 0,
      timeouts: 0,
    };
  }

  /**
   * Registriert eine externe KI-/LLM-Story-Provider-Funktion.
   *
   * @param {StoryProviderFn} fn - Synchrone oder asynchrone Handler-Funktion `(context, { signal }) => result`
   * @param {{ name?: string, version?: string }} [meta] - Optionale Provider-Metadaten für Telemetrie & Admin-HUD
   * @returns {StoryDirectorHook}
   */
  registerProvider(fn, meta = {}) {
    if (typeof fn !== 'function') {
      throw new TypeError('StoryDirectorHook.registerProvider(fn) erwartet eine Funktion als Provider.');
    }
    this._provider = fn;
    this._providerMeta = {
      name: String(meta.name || fn.name || 'custom-story-provider'),
      version: String(meta.version || '1.0.0'),
      registeredAt: Date.now(),
    };
    return this;
  }

  /**
   * Entfernt den registrierten Provider und schaltet sauber zurück in den Pass-Through-Modus.
   *
   * @returns {StoryDirectorHook}
   */
  unregisterProvider() {
    this._provider = null;
    this._providerMeta = null;
    return this;
  }

  /**
   * Aktiviert oder deaktiviert den Hook zur Laufzeit (z. B. über Admin-Dashboard oder Feature-Flag).
   *
   * @param {boolean} enabled
   * @returns {StoryDirectorHook}
   */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    return this;
  }

  /**
   * Gibt zurück, ob aktuell ein KI-Provider aktiv eingeschaltet ist.
   *
   * @returns {boolean}
   */
  isActive() {
    return Boolean(this.enabled && this._provider);
  }

  /**
   * Liefert den aktuellen Status & Telemetrie-Zähler für Health-Checks, Admin-Dashboard und F3 Debug HUD.
   */
  getStatus() {
    return {
      enabled: this.enabled,
      hasProvider: Boolean(this._provider),
      active: this.isActive(),
      provider: this._providerMeta ? { ...this._providerMeta } : null,
      timeoutMs: this.timeoutMs,
      allowStoryPatches: this.allowStoryPatches,
      allowNpcSpeech: this.allowNpcSpeech,
      historySize: this._history.length,
      stats: { ...this._stats },
    };
  }

  /**
   * Gibt die letzten Dialog-Einträge aus dem Kontext-Ringpuffer zurück (optional nach Szene gefiltert).
   *
   * @param {string|null} [sceneId=null]
   * @returns {Array<Object>}
   */
  getHistory(sceneId = null) {
    if (!sceneId) return this._history.map((entry) => ({ ...entry }));
    return this._history
      .filter((entry) => entry.sceneId === sceneId)
      .map((entry) => ({ ...entry }));
  }

  /**
   * Leert den Dialog-Kontext-Ringpuffer.
   */
  clearHistory() {
    this._history.length = 0;
  }

  _recordHistory(entry) {
    if (this.maxContextMessages <= 0) return;
    this._history.push(entry);
    while (this._history.length > this.maxContextMessages) {
      this._history.shift();
    }
  }

  /**
   * Haupt-Hook für Spielereingaben aus der zentrierten Sprechblasen-Eingabe.
   *
   * Im Standardzustand ohne registrierten Provider (oder bei `enabled: false`)
   * arbeitet die Methode als sauberer Pass-Through und liefert exakt:
   *   `{ handled: false, speechBubble: text, aiReply: null, storyPatch: null }`
   *
   * Fehler oder Timeouts eines externen KI-Providers werden abgefangen und fallen
   * fehlertolerant auf Pass-Through zurück, sodass Chat & Spielbetrieb nie blockieren.
   *
   * @param {PlayerSpeechInput} input
   * @returns {Promise<StoryDirectorResult>}
   */
  async onPlayerSpeech({
    playerId,
    playerName,
    character = null,
    text,
    sceneId = 'tavern_unterwegs',
    positionFt = null,
    nearbyNpcs = [],
    worldContext = null,
  } = {}) {
    this._stats.invocations += 1;

    const speechText = typeof text === 'string' ? text : String(text ?? '');
    /** @type {StoryDirectorResult} */
    const passThrough = {
      handled: false,
      speechBubble: speechText,
      aiReply: null,
      storyPatch: null,
    };

    const normalizedPos = normalizePosition(positionFt);
    const timestamp = Date.now();

    if (speechText.trim().length > 0) {
      this._recordHistory({
        role: 'player',
        playerId: String(playerId || 'unknown'),
        playerName: String(playerName || 'Reisender'),
        characterName: character?.name ? String(character.name) : null,
        sceneId: String(sceneId || 'tavern_unterwegs'),
        positionFt: normalizedPos,
        text: speechText,
        timestamp,
      });
    }

    // Pass-Through, solange Feature deaktiviert, kein Provider angedockt oder Text leer ist
    if (!this.enabled || !this._provider || speechText.trim().length === 0) {
      this._stats.passThroughs += 1;
      return passThrough;
    }

    const context = {
      playerId: String(playerId || 'unknown'),
      playerName: String(playerName || 'Reisender'),
      character: character && typeof character === 'object' ? character : null,
      text: speechText,
      sceneId: String(sceneId || 'tavern_unterwegs'),
      positionFt: normalizedPos,
      nearbyNpcs: Array.isArray(nearbyNpcs) ? nearbyNpcs : [],
      worldContext: worldContext && typeof worldContext === 'object' ? worldContext : null,
      timestamp,
      recentHistory: this.getHistory(String(sceneId || 'tavern_unterwegs')),
    };

    const controller = new AbortController();
    let timeoutHandle = null;
    let timedOut = false;

    try {
      const providerPromise = Promise.resolve().then(() => this._provider(context, { signal: controller.signal }));
      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new Error(`StoryDirectorHook provider timed out after ${this.timeoutMs}ms`));
        }, this.timeoutMs);
      });

      const raw = await Promise.race([providerPromise, timeoutPromise]);

      if (!raw || typeof raw !== 'object') {
        this._stats.passThroughs += 1;
        return passThrough;
      }

      const aiReply = this.allowNpcSpeech ? normalizeAiReply(raw.aiReply) : null;
      const storyPatch = this.allowStoryPatches ? normalizeStoryPatch(raw.storyPatch) : null;
      const handled = Boolean(raw.handled || aiReply || storyPatch);
      const speechBubble = typeof raw.speechBubble === 'string' ? raw.speechBubble : speechText;

      if (aiReply) {
        this._recordHistory({
          role: 'ai',
          speakerId: aiReply.speakerId,
          speakerName: aiReply.speakerName,
          sceneId: context.sceneId,
          positionFt: aiReply.positionFt,
          text: aiReply.text,
          timestamp: Date.now(),
        });
      }

      if (handled) {
        this._stats.handled += 1;
      } else {
        this._stats.passThroughs += 1;
      }

      return {
        handled,
        speechBubble,
        aiReply,
        storyPatch,
      };
    } catch (err) {
      this._stats.errors += 1;
      if (timedOut) this._stats.timeouts += 1;
      this.logger?.warn?.('[StoryDirectorHook] Provider-Fehler, falle auf Pass-Through zurück:', err?.message || err);
      this._stats.passThroughs += 1;
      return passThrough;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }
}

/**
 * Erstellt eine konfigurierte StoryDirectorHook-Instanz aus `config/game.config.json`.
 *
 * @param {Object} [gameConfig]
 * @returns {StoryDirectorHook}
 */
export function createStoryDirectorFromConfig(gameConfig = {}) {
  const aiCfg = gameConfig?.aiStoryDirector || {};
  const featureFlag = gameConfig?.features?.aiStoryHookEnabled;
  return new StoryDirectorHook({
    enabled: featureFlag !== undefined ? Boolean(featureFlag) : false,
    timeoutMs: aiCfg.timeoutMs ?? 8000,
    maxContextMessages: aiCfg.maxContextMessages ?? 20,
    allowStoryPatches: aiCfg.allowStoryPatches ?? true,
    allowNpcSpeech: aiCfg.allowNpcSpeech ?? true,
  });
}

export const storyDirectorHook = new StoryDirectorHook({ enabled: false });
export default StoryDirectorHook;
