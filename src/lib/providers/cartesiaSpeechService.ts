/**
 * CartesiaSpeechService — Unified Speech Abstraction for Sonic-3.6 TTS & Ink-2 STT.
 *
 * Preserves Elena Rostova ("Morgan" - 0ee8beaa-db49-4024-940d-c7ea09b590b3)
 * and Marcus Vance ("Clarkson" - c0f43c66-9f21-4034-b485-8f1d3340d759).
 * Normalizes technical engineering terms for crisp neural pronunciation without
 * degrading display transcripts. Never silently falls back to robotic browser voices.
 */

import {
  CARTESIA_API_VERSION,
  CARTESIA_STT_MODEL,
  CARTESIA_TTS_MODEL,
  CARTESIA_VOICE_IDS,
  createCartesiaSTTAccessToken,
  getVoiceIdForGender,
  streamCartesiaTTS,
  verifyCartesiaKey,
} from "./cartesiaTTSProvider.ts";
import { CartesiaManagedAgentProvider } from "./cartesiaManagedAgentProvider.ts";

const TECHNICAL_PRONUNCIATION_MAP: Array<[RegExp, string]> = [
  [/\bgRPC\b/g, "G R P C"],
  [/\bGraphQL\b/g, "Graph Q L"],
  [/\bp99\b/gi, "P 99"],
  [/\bp95\b/gi, "P 95"],
  [/\bp50\b/gi, "P 50"],
  [/\bCI\/CD\b/g, "C I C D"],
  [/\bOAuth\b/gi, "Oh Auth"],
  [/\bPostgreSQL\b/gi, "Postgres Q L"],
  [/\bSQL\b/g, "S Q L"],
  [/\bNoSQL\b/gi, "No S Q L"],
  [/\bCRUD\b/g, "crud"],
  [/\bACID\b/g, "A C I D"],
  [/\bLRU\b/g, "L R U"],
  [/\bCAP theorem\b/gi, "C A P theorem"],
];

export class CartesiaSpeechService {
  public static readonly TTS_MODEL = CARTESIA_TTS_MODEL;
  public static readonly STT_MODEL = CARTESIA_STT_MODEL;
  public static readonly API_VERSION = CARTESIA_API_VERSION;

  /**
   * Formats technical acronyms cleanly for natural Cartesia Sonic-3.6 pronunciation
   * while removing stray markdown characters.
   */
  public static normalizeForSpeech(text: string): string {
    if (!text) return "";
    let out = text
      .replace(/```[\s\S]*?```/g, " code block ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*+/g, "")
      .replace(/#+/g, "")
      .trim();

    for (const [pattern, replacement] of TECHNICAL_PRONUNCIATION_MAP) {
      out = out.replace(pattern, replacement);
    }
    return out.replace(/\s+/g, " ").trim();
  }

  public static getVoiceForPersona(gender: "male" | "female"): {
    voiceId: string;
    personaName: string;
    expectedCartesiaVoiceName: string;
  } {
    const voiceId = getVoiceIdForGender(gender);
    return gender === "male"
      ? {
          voiceId,
          personaName: "Marcus Vance",
          expectedCartesiaVoiceName: "Clarkson",
        }
      : {
          voiceId,
          personaName: "Elena Rostova",
          expectedCartesiaVoiceName: "Morgan",
        };
  }

  public static async synthesizeSpeechStream(
    text: string,
    gender: "male" | "female"
  ): Promise<Response> {
    const speechReady = this.normalizeForSpeech(text);
    return streamCartesiaTTS(speechReady, gender);
  }

  public static async mintSttToken(expiresInSeconds = 3600): Promise<string> {
    return createCartesiaSTTAccessToken(expiresInSeconds);
  }

  public static async verifyPersonaVoices() {
    const [elena, marcus, health] = await Promise.all([
      CartesiaManagedAgentProvider.verifyVoiceParity("female"),
      CartesiaManagedAgentProvider.verifyVoiceParity("male"),
      verifyCartesiaKey(),
    ]);
    return {
      ttsModel: this.TTS_MODEL,
      sttModel: this.STT_MODEL,
      configuredVoiceIds: CARTESIA_VOICE_IDS,
      elena,
      marcus,
      keyHealth: health,
    };
  }
}
