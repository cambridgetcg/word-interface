// src/app/api/chat/route.ts
//
// The word interface's single endpoint. POST a message, get back a
// word-based response. No REST resources, no CRUD verbs — one conversation.

import { seedStore, type Store } from "@/data/mock-store";
import { handleMessage } from "@/engine/handle";

// In a real app this would be per-session. For the demo, a single in-memory
// store mutated across turns — so "cancel #1042" actually sticks.
let store: Store = seedStore();

export async function POST(request: Request) {
  let body: { message?: string; reset?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON with a 'message' field." }, { status: 400 });
  }

  if (body.reset) {
    store = seedStore();
    return Response.json({
      reply: {
        state: "kimance",
        lines: [{ kind: "state", state: "kimance", text: "kimance — I'm here. Fresh start." }],
      },
    });
  }

  const message = (body.message ?? "").trim();
  if (!message) {
    return Response.json({ error: "Empty message." }, { status: 400 });
  }

  const result = handleMessage(message, store);
  return Response.json(result.response);
}