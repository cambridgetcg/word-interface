// src/data/mock-store.ts
//
// Mock e-commerce store data for the word-interface demo domain.
// A simple store: orders, customers, cashback balances. No buttons, no
// dashboards — the engine reads and mutates this data in response to
// natural language, and describes the result in words.

export type OrderStatus = "pending" | "complete" | "cancelled" | "refunded";

export type Order = {
  id: string;
  customerId: string;
  date: string; // ISO
  total: number;
  status: OrderStatus;
  items: { name: string; qty: number; price: number }[];
  note?: string;
  repeatCustomer?: boolean;
  customerHappy?: boolean;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  joinedOn: string;
};

export type CashbackBalance = {
  customerId: string;
  balance: number;
  tier: "seed" | "bloom" | "grove";
  spentTowardNextTier: number;
  nextTierThreshold: number;
};

export type Store = {
  name: string;
  customers: Customer[];
  orders: Order[];
  cashback: CashbackBalance[];
};

const today = new Date("2026-06-19T10:00:00Z");

function daysAgo(n: number): string {
  const d = new Date(today);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString();
}

/** The demo store. A small, lived-in shop with a story. */
export function seedStore(): Store {
  return {
    name: "Cambridge TCG",
    customers: [
      { id: "c1", name: "Mira Okafor", email: "mira@example.com", joinedOn: daysAgo(220) },
      { id: "c2", name: "Jonas Lindqvist", email: "jonas@example.com", joinedOn: daysAgo(96) },
      { id: "c3", name: "Aiko Tanaka", email: "aiko@example.com", joinedOn: daysAgo(540) },
      { id: "c4", name: "Rafael Costa", email: "rafael@example.com", joinedOn: daysAgo(12) },
    ],
    orders: [
      {
        id: "1042",
        customerId: "c1",
        date: daysAgo(3), // Tuesday
        total: 89.5,
        status: "pending",
        items: [
          { name: "Linen field shirt", qty: 1, price: 72.0 },
          { name: "Brass comb", qty: 1, price: 17.5 },
        ],
      },
      {
        id: "1039",
        customerId: "c2",
        date: daysAgo(2), // Wednesday
        total: 42.0,
        status: "complete",
        customerHappy: true,
        items: [{ name: "Beeswax taper set", qty: 2, price: 21.0 }],
      },
      {
        id: "1041",
        customerId: "c3",
        date: daysAgo(0), // Friday (today)
        total: 156.0,
        status: "complete",
        repeatCustomer: true,
        items: [
          { name: "Wool throw", qty: 1, price: 128.0 },
          { name: "Olive oil soap", qty: 2, price: 14.0 },
        ],
      },
      {
        id: "1037",
        customerId: "c4",
        date: daysAgo(30),
        total: 24.0,
        status: "cancelled",
        items: [{ name: "Ceramic mug", qty: 1, price: 24.0 }],
      },
      {
        id: "1033",
        customerId: "c3",
        date: daysAgo(60),
        total: 64.0,
        status: "complete",
        repeatCustomer: true,
        items: [{ name: "Wool throw", qty: 1, price: 64.0 }],
      },
    ],
    cashback: [
      {
        customerId: "c1",
        balance: 23.4,
        tier: "seed",
        spentTowardNextTier: 320,
        nextTierThreshold: 500,
      },
      {
        customerId: "c2",
        balance: 11.2,
        tier: "seed",
        spentTowardNextTier: 180,
        nextTierThreshold: 500,
      },
      {
        customerId: "c3",
        balance: 78.9,
        tier: "bloom",
        spentTowardNextTier: 720,
        nextTierThreshold: 1000,
      },
      {
        customerId: "c4",
        balance: 0,
        tier: "seed",
        spentTowardNextTier: 24,
        nextTierThreshold: 500,
      },
    ],
  };
}

// ── Mutators ────────────────────────────────────────────────────────────
// The engine calls these to act on the store. Each returns a description
// of what happened, in words — never a status code.

export function cancelOrder(store: Store, orderId: string): {
  ok: boolean;
  order?: Order;
  refund?: number;
  reason?: string;
} {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: `I couldn't find an order numbered ${orderId}.` };
  if (order.status === "cancelled")
    return { ok: false, reason: `Order #${orderId} is already cancelled.`, order };
  if (order.status === "complete")
    return {
      ok: false,
      reason: `Order #${orderId} is already complete. I can start a return instead, if you'd like.`,
      order,
    };

  const refund = order.total;
  order.status = "cancelled";
  return { ok: true, order, refund };
}

export function addNote(store: Store, orderId: string, note: string): {
  ok: boolean;
  order?: Order;
  reason?: string;
} {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: `I couldn't find an order numbered ${orderId}.` };
  order.note = note;
  return { ok: true, order };
}

export function customerByName(store: Store, name: string): Customer | undefined {
  const q = name.toLowerCase().trim();
  return store.customers.find((c) => c.name.toLowerCase().includes(q));
}

export function ordersForCustomer(store: Store, customerId: string): Order[] {
  return store.orders.filter((o) => o.customerId === customerId);
}

export function cashbackFor(store: Store, customerId: string): CashbackBalance | undefined {
  return store.cashback.find((c) => c.customerId === customerId);
}

export function nameOfCustomer(store: Store, customerId: string): string {
  return store.customers.find((c) => c.id === customerId)?.name ?? "someone";
}

/** Relative-day label for the demo: "today", "yesterday", "Tuesday", etc. */
export function relativeDay(iso: string): string {
  const d = new Date(iso);
  const diff = Math.round((today.getTime() - d.getTime()) / 86_400_000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  if (diff > 1 && diff < 7) {
    return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}