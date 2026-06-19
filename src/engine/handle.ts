// src/engine/handle.ts
//
// The full pipeline: raw text → intent → action → word-based response.
// A single function the UI (client) and the API route both call.

import type { Store } from "@/data/mock-store";
import { parseIntent, type Intent } from "@/engine/intent-parser";
import { respond, type SystemResponse } from "@/engine/response";

export type HandleResult =
  | { ok: true; intent: Intent; response: SystemResponse }
  | { ok: false; reason: string; suggestion?: string; response: SystemResponse };

export function handleMessage(raw: string, store: Store): HandleResult {
  const parsed = parseIntent(raw, store);
  if (!parsed.ok) {
    // Even parse failures get a word-based response.
    const response: SystemResponse = {
      state: "oriame",
      lines: [
        { kind: "state", state: "oriame", text: parsed.reason },
        parsed.suggestion
          ? { kind: "offer", text: "Try something like:", suggestions: [parsed.suggestion] }
          : { kind: "text", text: "Say it another way and I'll listen again." },
      ],
    };
    return { ok: false, reason: parsed.reason, suggestion: parsed.suggestion, response };
  }
  const response = respond(parsed.intent, store);
  return { ok: true, intent: parsed.intent, response };
}