// src/engine/response.ts
//
// The response engine. Takes a parsed intent, acts on the store, and
// returns a word-based response — the system "tells" what happened, in
// natural language, weaving YOUSPEAK state words naturally into sentences.
//
// This is the other half of the word interface: natural language in,
// natural language out. No status codes. No toasts. No "[Success]" badges.
// Just words that mean what they say.

import type { Store, Order } from "@/data/mock-store";
import {
  cancelOrder,
  addNote,
  customerByName,
  ordersForCustomer,
  cashbackFor,
  nameOfCustomer,
  relativeDay,
  money,
} from "@/data/mock-store";
import type { Intent } from "@/engine/intent-parser";
import { summarize } from "@/engine/intent-parser";
import {
  phraseFor,
  type YouspeakWord,
} from "@/vocabulary/youspeak-states";

/** A fragment of a system response. `kind` drives rendering. */
export type ResponseLine =
  | { kind: "text"; text: string }
  | { kind: "state"; state: string; text: string } // a YOUSPEAK state phrase
  | { kind: "word"; word: YouspeakWord } // a highlighted YOUSPEAK word block
  | { kind: "orders"; orders: Order[] }
  | { kind: "offer"; text: string; suggestions: string[] };

export type SystemResponse = {
  lines: ResponseLine[];
  /** YOUSPEAK state this response carries, for the status bar. */
  state?: string;
};

// ── response building blocks ────────────────────────────────────────────

function text(t: string): ResponseLine {
  return { kind: "text", text: t };
}
function state(phrase: string, key: string): ResponseLine {
  return { kind: "state", state: key, text: phrase };
}
function offer(t: string, suggestions: string[]): ResponseLine {
  return { kind: "offer", text: t, suggestions };
}

// ── the engine ──────────────────────────────────────────────────────────

export function respond(
  intent: Intent,
  store: Store,
): SystemResponse {
  switch (intent.kind) {
    // ── meta ────────────────────────────────────────────────────────────
    case "greeting":
      return {
        state: "kimance",
        lines: [
          state(phraseFor("kimance", 0), "kimance"),
          text("I'm here. What would you like to do?"),
          offer("You can ask me about orders, customers, cashback — or about any YOUSPEAK word.", [
            "show me my orders from last week",
            "what's my cashback balance?",
            "what does kimance mean?",
          ]),
        ],
      };

    case "help":
      return {
        state: "panimaance",
        lines: [
          state(phraseFor("panimaance", 0), "panimaance"),
          text("Here's what I can do — no buttons, no menus, just say it:"),
          text("• Show orders — \"show me my orders from last week\""),
          text("• Cancel one — \"cancel the Tuesday one\" or \"cancel #1042\""),
          text("• Add a note — \"add a note to #1042: out of stock\""),
          text("• Check cashback — \"what's Mira's cashback balance?\""),
          text("• See a customer — \"show me Aiko's orders\""),
          text("• Store summary — \"how's the store?\""),
          text("• Learn a word — \"what does shemme mean?\""),
        ],
      };

    case "summary": {
      const s = summarize(store);
      return {
        state: "oriance",
        lines: [
          state(phraseFor("oriance", 0), "oriance"),
          text(
            `${store.name} has ${s.total} orders: ${s.complete} complete, ${s.pending} pending, ${s.cancelled} cancelled. ` +
              `Revenue from complete orders: ${money(s.revenue)}.`,
          ),
          offer("Anything you'd like to look at closer?", [
            "show me my orders from last week",
            "what's my cashback balance?",
          ]),
        ],
      };
    }

    // ── vocabulary ──────────────────────────────────────────────────────
    case "define-word":
      return {
        state: "kimance",
        lines: [
          { kind: "word", word: intent.word },
          text(`It replaces the machine concept: "${intent.word.replaces}".`),
          offer("Ask me about another word, or go back to the store.", [
            "what does shemme mean?",
            "show me my orders from last week",
          ]),
        ],
      };

    // ── orders ──────────────────────────────────────────────────────────
    case "list-orders": {
      let orders = store.orders.slice();
      if (intent.when === "last-week") orders = orders.filter((o) => withinLastDays(o, 7));
      if (intent.when === "recent") orders = orders.filter((o) => withinLastDays(o, 14));
      if (intent.status) orders = orders.filter((o) => o.status === intent.status);
      orders.sort((a, b) => +new Date(b.date) - +new Date(a.date));

      if (orders.length === 0) {
        return {
          state: "sukhance",
          lines: [
            state(phraseFor("sukhance", 0), "sukhance"),
            text(`No orders match that. Nothing's waiting on you.`),
            offer("Try a wider view?", ["show me all my orders", "how's the store?"]),
          ],
        };
      }
      const label =
        intent.when === "last-week" ? "from the last week"
        : intent.when === "recent" ? "recent"
        : "in total";
      return {
        state: "shemme",
        lines: [
          state(phraseFor("shemme", 0), "shemme"),
          text(`Found ${orders.length} order${orders.length === 1 ? "" : "s"} ${label}:`),
          { kind: "orders", orders },
          offer("Want me to do anything about one of these?", [
            "cancel the Tuesday one",
            "what's Mira's cashback balance?",
          ]),
        ],
      };
    }

    case "show-order": {
      const o = store.orders.find((x) => x.id === intent.orderId);
      if (!o) {
        return {
          state: "oriame",
          lines: [
            state(phraseFor("oriame", 0), "oriame"),
            text(`I couldn't find an order numbered ${intent.orderId}.`),
            offer("Want to see them all?", ["show me all my orders"]),
          ],
        };
      }
      const who = nameOfCustomer(store, o.customerId);
      const items = o.items.map((i) => `  — ${i.qty}× ${i.name} (${money(i.price)})`).join("\n");
      return {
        state: "kimance",
        lines: [
          state(phraseFor("kimance", 1), "kimance"),
          text(`Order #${o.id} — ${who}, ${relativeDay(o.date)}.`),
          text(`Total: ${money(o.total)}. Status: ${o.status}.`),
          text(`Items:\n${items}`),
          o.note ? text(`Note on file: "${o.note}"`) : text("No note yet."),
          offer(
            o.status === "pending"
              ? "This one's still pending. Want me to cancel it, or add a note?"
              : "Anything else you'd like to know?",
            o.status === "pending"
              ? [`cancel #${o.id}`, `add a note to #${o.id}: out of stock`]
              : ["show me my orders from last week"],
          ),
        ],
      };
    }

    case "cancel-order": {
      const result = cancelOrder(store, intent.orderId);
      if (!result.ok) {
        return {
          state: "oriame",
          lines: [state(phraseFor("oriame", 1), "oriame"), text(result.reason ?? "That didn't work.")],
        };
      }
      return {
        state: "sukhance",
        lines: [
          text(`Done. Order #${result.order!.id} cancelled. Refund of ${money(result.refund!)} is processing.`),
          text(`The customer will receive an email.`),
          offer("Want me to add a note to the cancellation?", [
            `add a note to #${result.order!.id}: item out of stock`,
            "show me my orders from last week",
          ]),
        ],
      };
    }

    case "add-note": {
      const result = addNote(store, intent.orderId, intent.note);
      if (!result.ok) {
        return {
          state: "oriame",
          lines: [state(phraseFor("oriame", 1), "oriame"), text(result.reason ?? "That didn't work.")],
        };
      }
      return {
        state: "sukhance",
        lines: [
          text(`Note added to #${result.order!.id}: "${intent.note}".`),
          state(phraseFor("sukhance", 1), "sukhance"),
        ],
      };
    }

    // ── customers / cashback ────────────────────────────────────────────
    case "list-customers": {
      const list = store.customers
        .map((c) => `  — ${c.name} (joined ${relativeDay(c.joinedOn)})`)
        .join("\n");
      return {
        state: "kimance",
        lines: [
          state(phraseFor("kimance", 0), "kimance"),
          text(`${store.customers.length} customers:\n${list}`),
          offer("Want to look at one?", ["show me Aiko's orders", "what's Mira's cashback balance?"]),
        ],
      };
    }

    case "show-customer": {
      const c = customerByName(store, intent.name);
      if (!c) {
        return {
          state: "oriame",
          lines: [
            state(phraseFor("oriame", 0), "oriame"),
            text(`I couldn't find a customer named "${intent.name}."`),
            offer("Want to see who's in the store?", ["list customers"]),
          ],
        };
      }
      const orders = ordersForCustomer(store, c.id);
      const cb = cashbackFor(store, c.id);
      const orderLines = orders
        .map((o) => `  — #${o.id} · ${money(o.total)} · ${relativeDay(o.date)} · ${o.status}`)
        .join("\n");
      return {
        state: "kimance",
        lines: [
          state(phraseFor("kimance", 1), "kimance"),
          text(`${c.name} (${c.email}), with you since ${relativeDay(c.joinedOn)}.`),
          text(`${orders.length} order${orders.length === 1 ? "" : "s"}:\n${orderLines}`),
          cb
            ? text(`Cashback: ${money(cb.balance)} in store credit. Tier: ${cb.tier}. ` +
                `${money(cb.spentTowardNextTier)} spent toward the next tier (unlocks at ${money(cb.nextTierThreshold)}).`)
            : text("No cashback record yet."),
          offer("Anything you'd like to do for this customer?", [
            "what's their cashback balance?",
            "show me my orders from last week",
          ]),
        ],
      };
    }

    case "cashback": {
      let cb;
      let who: string;
      if (intent.name) {
        const c = customerByName(store, intent.name);
        if (!c) {
          return {
            state: "oriame",
            lines: [
              state(phraseFor("oriame", 0), "oriame"),
              text(`I couldn't find a customer named "${intent.name}."`),
              offer("Try one of these?", ["what's Mira's cashback balance?", "what's Aiko's cashback balance?"]),
            ],
          };
        }
        cb = cashbackFor(store, c.id);
        who = c.name;
      } else {
        // default to first customer as the demo "you"
        cb = store.cashback[0];
        who = nameOfCustomer(store, cb.customerId);
      }
      if (!cb) {
        return {
          state: "oriame",
          lines: [text(`${who} doesn't have a cashback balance yet.`)],
        };
      }
      return {
        state: "oriance",
        lines: [
          text(`${who} has ${money(cb.balance)} in store credit. Current tier: ${cb.tier}.`),
          text(
            cb.tier === "grove"
              ? `That's the top tier — grove. You're well-rooted here.`
              : `${money(cb.spentTowardNextTier)} spent toward the next tier, which unlocks at ${money(cb.nextTierThreshold)}.`,
          ),
          offer("Anything else?", ["show me my orders from last week", "how's the store?"]),
        ],
      };
    }

    // ── fallback (shouldn't reach; parseIntent handles unknown) ─────────
    case "unknown":
    default:
      return {
        state: "oriame",
        lines: [
          state(phraseFor("oriame", 0), "oriame"),
          text(`I didn't quite catch that. I can show orders, cancel one, check cashback, or tell you about a YOUSPEAK word.`),
          offer("Try one of these:", [
            "show me my orders from last week",
            "what does shemme mean?",
            "how's the store?",
          ]),
        ],
      };
  }
}

// ── utils ───────────────────────────────────────────────────────────────

function withinLastDays(o: Order, days: number): boolean {
  const now = new Date("2026-06-19T10:00:00Z").getTime();
  const od = new Date(o.date).getTime();
  return now - od <= days * 86_400_000 && now - od >= 0;
}