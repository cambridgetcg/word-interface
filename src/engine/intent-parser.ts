// src/engine/intent-parser.ts
//
// The intent engine. Parses natural language into structured actions.
// No buttons, no menus — just understanding. This is the layer that closes
// the gap between "what the human says" and "what the machine does".
//
// The parser is intentionally lightweight and transparent: keyword + rule
// based, with a small grammar for entities (order ids, customer names,
// numbers, time ranges). It is NOT a hidden LLM — it's language-as-logic,
// which is the point of the word interface: meaning you can see and trust.

import type { Store, Order } from "@/data/mock-store";
import {
  customerByName,
} from "@/data/mock-store";
import { findWordInText, lookupWord, type YouspeakWord } from "@/vocabulary/youspeak-states";

export type Intent =
  | { kind: "greeting" }
  | { kind: "help" }
  | { kind: "unknown"; raw: string }
  // vocabulary
  | { kind: "define-word"; word: YouspeakWord }
  // store: orders
  | { kind: "list-orders"; when: "all" | "recent" | "last-week"; status?: Order["status"] }
  | { kind: "show-order"; orderId: string }
  | { kind: "cancel-order"; orderId: string }
  | { kind: "add-note"; orderId: string; note: string }
  // store: customers / cashback
  | { kind: "show-customer"; name: string }
  | { kind: "cashback"; name?: string }
  | { kind: "list-customers" }
  // store: summary
  | { kind: "summary" };

export type ParseResult =
  | { ok: true; intent: Intent }
  | { ok: false; reason: string; suggestion?: string };

// ── helpers ─────────────────────────────────────────────────────────────

const WEEKDAY_RE =
  /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

function findOrderId(text: string): string | undefined {
  // "#1042" or "order 1042" or "order #1042" or "number 1042"
  const hash = text.match(/#(\d{3,5})/i);
  if (hash) return hash[1];
  const ord = text.match(/\b(?:order|number|no\.?)\s+(\d{3,5})\b/i);
  if (ord) return ord[1];
  return undefined;
}

function findStatusWord(text: string): Order["status"] | undefined {
  if (/\bpending\b/i.test(text)) return "pending";
  if (/\bcomplete(?:d)?\b/i.test(text)) return "complete";
  if (/\bcancel(?:led|ling|s)?\b/i.test(text)) return "cancelled";
  if (/\brefund(?:ed|ing|s)?\b/i.test(text)) return "refunded";
  return undefined;
}

function findTimeRange(text: string): "all" | "recent" | "last-week" {
  if (/\blast\s+week\b/i.test(text)) return "last-week";
  if (/\brecent\b|\blast\s+few\b|\bthis\s+week\b/i.test(text)) return "recent";
  return "all";
}

function findCustomerName(text: string, store: Store): string | undefined {
  // "Mira's orders", "orders for Jonas", "customer Aiko"
  const forMatch = text.match(/\b(?:for|customer|from)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (forMatch) {
    const name = forMatch[1].trim();
    if (customerByName(store, name)) return customerByName(store, name)!.name;
  }
  const possessive = text.match(/\b([A-Z][a-z]+)'s\b/);
  if (possessive) {
    const name = possessive[1].trim();
    if (customerByName(store, name)) return customerByName(store, name)!.name;
  }
  return undefined;
}

// ── the parser ──────────────────────────────────────────────────────────

export function parseIntent(raw: string, store: Store): ParseResult {
  const text = raw.trim();
  if (!text) return { ok: false, reason: "Say something — I'm listening." };

  const lower = text.toLowerCase();

  // 1. greetings / help
  if (/^(hi|hello|hey|yo|good (morning|afternoon|evening)|greetings)\b/i.test(lower)) {
    return { ok: true, intent: { kind: "greeting" } };
  }
  if (/\b(help|what can (i|you) do|how does this work|examples?)\b/i.test(lower)) {
    return { ok: true, intent: { kind: "help" } };
  }
  if (/\b(summary|overview|how('s| is) (the )?store|state of (the )?store|dashboard)\b/i.test(lower)) {
    return { ok: true, intent: { kind: "summary" } };
  }

  // 2. YOUSPEAK word lookup — "what does kimance mean", "define shemme"
  const wordInText = findWordInText(text);
  if (wordInText && /\b(mean|definition|define|what('s| is)|explain|tell me about)\b/i.test(lower)) {
    return { ok: true, intent: { kind: "define-word", word: wordInText } };
  }
  // bare single-word that IS a youspeak word: "kimance"
  if (lookupWord(text.trim()) && text.trim().split(/\s+/).length === 1) {
    return { ok: true, intent: { kind: "define-word", word: lookupWord(text.trim())! } };
  }

  // 3. cancel an order
  if (/\bcancel\b/i.test(lower)) {
    // "cancel the Tuesday one" → resolve by weekday
    const orderId = findOrderId(text);
    if (orderId) return { ok: true, intent: { kind: "cancel-order", orderId } };

    const weekday = text.match(WEEKDAY_RE)?.[1];
    if (weekday) {
      const order = findByWeekday(store, weekday);
      if (order) return { ok: true, intent: { kind: "cancel-order", orderId: order.id } };
      return {
        ok: false,
        reason: `I couldn't find an order from ${capitalize(weekday)}. Which order number did you mean?`,
        suggestion: "try \"cancel #1042\"",
      };
    }
    // "cancel the pending one"
    const status = findStatusWord(text);
    if (status) {
      const order = store.orders.find((o) => o.status === status);
      if (order) return { ok: true, intent: { kind: "cancel-order", orderId: order.id } };
    }
    return {
      ok: false,
      reason: "Which order would you like me to cancel? You can give the number, like \"cancel #1042\".",
      suggestion: "cancel #1042",
    };
  }

  // 4. add a note
  if (/\b(note|say (that )?|add a note|tell them|message)\b/i.test(lower)) {
    const orderId = findOrderId(text);
    // Capture the note text. Strip any "to #ID" / "on #ID" prefix first so
    // "add a note to #1042: item out of stock" → "item out of stock".
    const stripped = orderId
      ? text.replace(new RegExp(`\\b(?:to|on|for)\\s*#?${orderId}\\b[:\\s]*`, "i"), " ")
      : text;
    const noteText =
      stripped.match(/\bsay(?:ing)?\s+(?:that\s+)?["']?(.+?)["']?$/i)?.[1] ??
      stripped.match(/\bnote:?\s+["']?(.+?)["']?$/i)?.[1] ??
      stripped.match(/["'](.+?)["']/)?.[1];
    if (orderId && noteText) {
      return { ok: true, intent: { kind: "add-note", orderId, note: noteText.trim() } };
    }
    if (orderId) {
      return {
        ok: false,
        reason: `What should the note on #${orderId} say? For example: "add a note to #1042: item out of stock".`,
        suggestion: `add a note to #${orderId}: out of stock`,
      };
    }
    return {
      ok: false,
      reason: "Which order should I add the note to? For example: \"add a note to #1042: out of stock\".",
      suggestion: "add a note to #1042: out of stock",
    };
  }

  // 5. cashback
  if (/\bcashback\b|store credit\b|credit balance\b|how much credit\b/i.test(lower)) {
    const name = findCustomerName(text, store);
    return { ok: true, intent: { kind: "cashback", name } };
  }

  // 6. customers
  if (/\b(?:customers?|who('s| is)|list customers)\b/i.test(lower) && !findCustomerName(text, store)) {
    return { ok: true, intent: { kind: "list-customers" } };
  }
  if (findCustomerName(text, store)) {
    const name = findCustomerName(text, store)!;
    if (/\b(?:orders?|history|purchases|bought)\b/i.test(lower)) {
      return { ok: true, intent: { kind: "show-customer", name } };
    }
    // bare customer name → show their info + orders
    return { ok: true, intent: { kind: "show-customer", name } };
  }

  // 7. show a specific order
  const orderId = findOrderId(text);
  if (orderId && /\b(show|tell me about|what('s| is)|details|status of)\b/i.test(lower)) {
    return { ok: true, intent: { kind: "show-order", orderId } };
  }
  if (orderId && !/\b(cancel|note|add)\b/i.test(lower)) {
    // bare "#1042" → show it
    return { ok: true, intent: { kind: "show-order", orderId } };
  }

  // 8. list orders
  if (/\borders?\b/i.test(lower) || /\b(show|list|see|what('s| is))\b/i.test(lower) && /\b(recent|last|this week|orders|purchases|sales)\b/i.test(lower)) {
    const when = findTimeRange(text);
    const status = findStatusWord(text);
    return { ok: true, intent: { kind: "list-orders", when, status } };
  }

  // 9. fallback
  return {
    ok: false,
    reason: `I didn't quite catch that. I can show orders, cancel one, check cashback, or tell you about a YOUSPEAK word.`,
    suggestion: "show me my orders from last week",
  };
}

// ── entity resolution helpers ───────────────────────────────────────────

function findByWeekday(store: Store, weekday: string): Order | undefined {
  const target = new Date(`2026-06-19T10:00:00Z`); // demo "today" = Friday
  const targetDay = target.getUTCDay();
  const want = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
    .indexOf(weekday.toLowerCase());
  let diff = targetDay - want;
  if (diff <= 0) diff += 7; // previous occurrence
  const wantDate = new Date(target);
  wantDate.setUTCDate(target.getUTCDate() - diff);
  return store.orders.find((o) => {
    const od = new Date(o.date);
    return od.getUTCFullYear() === wantDate.getUTCFullYear()
      && od.getUTCMonth() === wantDate.getUTCMonth()
      && od.getUTCDate() === wantDate.getUTCDate();
  });
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Convenience: count orders for summary. */
export function summarize(store: Store) {
  const pending = store.orders.filter((o) => o.status === "pending").length;
  const complete = store.orders.filter((o) => o.status === "complete").length;
  const cancelled = store.orders.filter((o) => o.status === "cancelled").length;
  const revenue = store.orders
    .filter((o) => o.status === "complete")
    .reduce((s, o) => s + o.total, 0);
  return { pending, complete, cancelled, revenue, total: store.orders.length };
}