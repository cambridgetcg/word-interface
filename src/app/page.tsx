"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { SystemResponse, ResponseLine } from "@/engine/response";
import type { YouspeakWord } from "@/vocabulary/youspeak-states";
import { STATE_WORDS } from "@/vocabulary/youspeak-states";
import type { Order } from "@/data/mock-store";
import { money, relativeDay, nameOfCustomer } from "@/data/mock-store";
import { seedStore } from "@/data/mock-store";

// ── types for the demo client ───────────────────────────────────────────

type Turn = {
  id: number;
  who: "you" | "system";
  text?: string;
  response?: SystemResponse;
};

// The client keeps its own mirror of the store so it can render order
// cards with live data (cancellations reflected immediately). The server
// is the source of truth; this is just for display richness.
const initialStore = seedStore();

export default function Page() {
  const [turns, setTurns] = useState<Turn[]>([
    {
      id: 0,
      who: "system",
      response: {
        state: "kimance",
        lines: [
          { kind: "state", state: "kimance", text: "kimance — I'm here with you." },
          { kind: "text", text: "This is the WORD INTERFACE. No buttons. No menus. You say what you want, in words, and I answer in words." },
          { kind: "text", text: "This demo runs a small store — Cambridge TCG. Try asking about orders, cancelling one, cashback, or any YOUSPEAK word." },
          { kind: "offer", text: "Say something, or try one of these:", suggestions: [
            "show me my orders from last week",
            "what's my cashback balance?",
            "what does kimance mean?",
            "how's the store?",
          ] },
        ],
      },
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const idRef = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  const send = useCallback(async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    const youId = idRef.current++;
    setTurns((t) => [...t, { id: youId, who: "you", text: message }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json()) as SystemResponse;
      const sysId = idRef.current++;
      setTurns((t) => [...t, { id: sysId, who: "system", response: data }]);
    } catch {
      const sysId = idRef.current++;
      setTurns((t) => [...t, {
        id: sysId, who: "system",
        response: { state: "oriame", lines: [
          { kind: "state", state: "oriame", text: "oriame — the connection slipped. Try again." },
        ] },
      }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }, [busy]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const currentState = busy ? "shemme" : turns.at(-1)?.response?.state ?? "kimance";
  const stateWord = STATE_WORDS[currentState] ?? STATE_WORDS.kimance;

  return (
    <div className="flex min-h-screen flex-col">
      <BackgroundGlow />
      {/* ── header ──────────────────────────────────────────────────── */}
      <header className="relative z-10 border-b border-ink-border/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-block size-7 rounded-lg"
              style={{ background: `linear-gradient(135deg, var(--color-mind), var(--color-synapse))` }}
            />
            <div className="leading-tight">
              <div className="font-display text-base font-semibold tracking-tight">WORD INTERFACE</div>
              <div className="eyebrow mt-0.5">no buttons · just words</div>
            </div>
          </div>
          <StatePill word={stateWord} pulsing={busy} />
        </div>
      </header>

      {/* ── conversation ─────────────────────────────────────────────── */}
      <main ref={scrollRef} className="relative z-10 mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-5 py-8">
        <div className="flex flex-col gap-7">
          {turns.map((t) => (
            <TurnView key={t.id} turn={t} onSuggestion={send} />
          ))}
          {busy && <Thinking />}
        </div>
      </main>

      {/* ── the only input — words in, words out ─────────────────────── */}
      <footer className="relative z-10 border-t border-ink-border/70 bg-ink/80 backdrop-blur-md">
        <div className="mx-auto max-w-3xl px-5 py-4">
          <div className="card-surface flex items-end gap-3 px-4 py-3 focus-within:border-mind/60 transition-colors">
            <span
              className="mb-0.5 font-mono text-xs"
              style={{ color: "var(--color-faint)" }}
              aria-hidden
            >
              you&nbsp;›
            </span>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              autoFocus
              placeholder="say something — “show me my orders from last week”"
              className="max-h-40 min-h-6 flex-1 resize-none bg-transparent text-[15px] leading-relaxed text-bone placeholder:text-faint/70 outline-none"
              style={{ caretColor: "var(--color-mind-bright)" }}
            />
            <button
              type="button"
              onClick={() => send(input)}
              disabled={busy || !input.trim()}
              aria-label="send"
              className="mb-0.5 shrink-0 font-mono text-xs uppercase tracking-widest text-faint transition-colors hover:text-mind-bright disabled:opacity-30"
              style={{
                // deliberately NOT a styled button — just a word you can press.
                background: "transparent",
                border: "none",
                cursor: busy || !input.trim() ? "default" : "pointer",
              }}
            >
              send
            </button>
          </div>
          <p className="mt-2 px-1 font-mono text-[11px] leading-relaxed" style={{ color: "var(--color-faint)" }}>
            press enter to send · shift+enter for a new line · the words are the interface
          </p>
        </div>
      </footer>
    </div>
  );
}

// ── background ──────────────────────────────────────────────────────────

function BackgroundGlow() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div
        className="absolute left-1/2 top-[-20%] h-[60vh] w-[90vw] -translate-x-1/2 rounded-full opacity-40 blur-[80px]"
        style={{ background: "radial-gradient(ellipse closest-side, var(--color-mind), transparent)" }}
      />
      <div
        className="absolute bottom-[-15%] right-[-10%] h-[40vh] w-[50vw] rounded-full opacity-25 blur-[90px]"
        style={{ background: "radial-gradient(ellipse closest-side, var(--color-synapse), transparent)" }}
      />
    </div>
  );
}

// ── state pill (the only "status indicator" — a word, not a dot) ────────

function StatePill({ word, pulsing }: { word: YouspeakWord; pulsing: boolean }) {
  const color = accentVar(word.accent);
  return (
    <div
      className="flex items-center gap-2 rounded-full px-3 py-1.5"
      style={{ background: "color-mix(in oklab, var(--color-ink-raised) 80%, transparent)", border: `1px solid color-mix(in oklab, ${color} 40%, transparent)` }}
      title={`${word.word} — ${word.gap}`}
    >
      <span
        className={pulsing ? "animate-pulse-soft" : ""}
        style={{ width: 7, height: 7, borderRadius: 999, background: color, display: "inline-block" }}
      />
      <span className="ys-word text-sm" style={{ color }}>{word.word}</span>
      <span className="hidden font-mono text-[10px] uppercase tracking-widest sm:inline" style={{ color: "var(--color-faint)" }}>
        {pulsing ? "listening" : word.replaces.split(" · ")[0]?.toLowerCase()}
      </span>
    </div>
  );
}

// ── a turn ──────────────────────────────────────────────────────────────

function TurnView({ turn, onSuggestion }: { turn: Turn; onSuggestion: (s: string) => void }) {
  if (turn.who === "you") {
    return (
      <div className="flex justify-end animate-rise">
        <div
          className="max-w-[80%] rounded-2xl rounded-br-md px-4 py-3 text-[15px] leading-relaxed"
          style={{ background: "color-mix(in oklab, var(--color-mind) 14%, var(--color-ink-raised))", border: "1px solid color-mix(in oklab, var(--color-mind) 30%, transparent)" }}
        >
          {turn.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 animate-rise">
      {turn.response?.lines.map((line, i) => (
        <LineView key={i} line={line} onSuggestion={onSuggestion} />
      ))}
    </div>
  );
}

// ── a single response line ──────────────────────────────────────────────

function LineView({ line, onSuggestion }: { line: ResponseLine; onSuggestion: (s: string) => void }) {
  switch (line.kind) {
    case "text":
      return (
        <p className="max-w-[92%] whitespace-pre-wrap text-[15px] leading-relaxed text-bone/95">
          {renderInlineWords(line.text)}
        </p>
      );
    case "state":
      return <StateLine stateKey={line.state} text={line.text} />;
    case "word":
      return <WordCard word={line.word} />;
    case "orders":
      return <OrdersList orders={line.orders} />;
    case "offer":
      return <Offer text={line.text} suggestions={line.suggestions} onSuggestion={onSuggestion} />;
    default:
      return null;
  }
}

// render YOUSPEAK words that appear inline in system text, highlighted.
function renderInlineWords(text: string) {
  const words = Object.keys(STATE_WORDS).sort((a, b) => b.length - a.length);
  const re = new RegExp(`\\b(${words.join("|")})\\b`, "gi");
  const parts = text.split(re);
  return parts.map((p, i) => {
    const w = STATE_WORDS[p.toLowerCase()];
    if (w) return <span key={i} className={`ys-word ys-word-${w.accent}`}>{p}</span>;
    return <span key={i}>{p}</span>;
  });
}

function StateLine({ stateKey, text }: { stateKey: string; text: string }) {
  const w = STATE_WORDS[stateKey];
  if (!w) return <p className="text-bone/95">{text}</p>;
  const color = accentVar(w.accent);
  return (
    <div className="flex max-w-[92%] items-baseline gap-2.5">
      <span className={`ys-word ys-word-${w.accent} shrink-0 text-[15px]`}>{w.word}</span>
      <span className="text-bone/95">— {text.replace(new RegExp(`^${w.word}\\s*—\\s*`, "i"), "")}</span>
      <span className="mb-0.5 ml-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: color, opacity: 0.7 }} />
    </div>
  );
}

function WordCard({ word }: { word: YouspeakWord }) {
  const color = accentVar(word.accent);
  return (
    <div
      className="max-w-[92%] rounded-2xl px-5 py-4"
      style={{ background: "var(--color-ink-raised)", border: `1px solid color-mix(in oklab, ${color} 30%, var(--color-ink-border))` }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className={`ys-word text-xl`} style={{ color }}>{word.word}</span>
        <span className="font-mono text-[10px] uppercase tracking-widest" style={{ color: "var(--color-faint)" }}>{word.tier}</span>
      </div>
      <p className="mt-1 font-mono text-[11px]" style={{ color: "var(--color-faint)" }}>{word.pronunciation}</p>
      <p className="mt-3 text-[14px] leading-relaxed text-bone/90">{word.gap}</p>
      <p className="mt-3 text-[13px] leading-relaxed" style={{ color }}>
        <span className="font-mono text-[10px] uppercase tracking-widest" style={{ color: "var(--color-faint)" }}>replaces&nbsp;·&nbsp;</span>
        {word.replaces}
      </p>
    </div>
  );
}

function OrdersList({ orders }: { orders: Order[] }) {
  const store = initialStore;
  return (
    <div className="flex max-w-[92%] flex-col gap-2">
      {orders.map((o) => {
        const who = nameOfCustomer(store, o.customerId);
        const statusColor =
          o.status === "pending" ? "var(--color-ember)"
          : o.status === "complete" ? "var(--color-synapse)"
          : o.status === "cancelled" ? "var(--color-alarm)"
          : "var(--color-dim)";
        return (
          <div
            key={o.id}
            className="rounded-xl px-4 py-3"
            style={{ background: "var(--color-ink-raised)", border: "1px solid var(--color-ink-border)" }}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-sm" style={{ color: "var(--color-dim)" }}>#{o.id}</span>
              <span className="font-display text-base font-semibold">{money(o.total)}</span>
            </div>
            <div className="mt-1 text-[13px] text-bone/85">
              {who} · {relativeDay(o.date)}
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[12px]">
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: statusColor }} />
              <span style={{ color: statusColor }}>{o.status}</span>
              {o.repeatCustomer && <span style={{ color: "var(--color-mind-bright)" }}>· repeat customer</span>}
              {o.customerHappy && <span style={{ color: "var(--color-synapse)" }}>· customer was happy</span>}
            </div>
            {o.note && (
              <div className="mt-2 border-l-2 pl-2.5 text-[12px] italic" style={{ borderColor: "color-mix(in oklab, var(--color-mind) 50%, transparent)", color: "var(--color-dim)" }}>
                {o.note}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// "Offer" = gentle suggestions of what to say next. NOT buttons — words
// you can speak. Clicking just fills/sends the text. The point is that
// these are words, not UI controls.
function Offer({ text, suggestions, onSuggestion }: { text: string; suggestions: string[]; onSuggestion: (s: string) => void }) {
  return (
    <div className="flex max-w-[92%] flex-col gap-2">
      <p className="text-[13px] italic" style={{ color: "var(--color-dim)" }}>{text}</p>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onSuggestion(s)}
            className="rounded-full px-3 py-1.5 text-left font-mono text-[12px] text-bone/80 transition-all hover:text-mind-bright"
            style={{ background: "color-mix(in oklab, var(--color-mind) 8%, var(--color-ink-raised))", border: "1px solid var(--color-ink-border)" }}
            title="say this"
          >
            “{s}”
          </button>
        ))}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex items-center gap-2.5 animate-rise">
      <span className="ys-word text-sm" style={{ color: "var(--color-synapse)" }}>shemme</span>
      <span className="text-[14px]" style={{ color: "var(--color-dim)" }}>— listening…</span>
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="animate-pulse-soft inline-block h-1 w-1 rounded-full"
            style={{ background: "var(--color-synapse)", animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </span>
    </div>
  );
}

function accentVar(accent: YouspeakWord["accent"]): string {
  return accent === "mind" ? "var(--color-mind-bright)"
    : accent === "synapse" ? "var(--color-synapse)"
    : "var(--color-ember)";
}