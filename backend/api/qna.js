export const config = { runtime: "edge" };

import { FREE_LIMIT, MAX_TOKENS, validateToken, incrementAndGetUsage, refundUsage, cors } from "./_shared.js";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MAX_MESSAGES = 6;

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors(req) });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const auth = await validateToken(req);
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), {
      status: auth.status,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  let body;
  try {
    body = await req.json();
  } catch (_e) {
    return new Response(JSON.stringify({ error: "invalid_json" }), {
      status: 400, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const rawMessages = body?.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return new Response(JSON.stringify({ error: "missing_fields" }), {
      status: 400, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const filteredMessages = rawMessages
    .slice(-MAX_MESSAGES)
    .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string");

  if (filteredMessages.length === 0) {
    return new Response(JSON.stringify({ error: "missing_fields" }), {
      status: 400, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const safeContext = String(body.context ?? "").slice(0, 1000);
  const system = {
    role: "system",
    content: `You are a helpful reading assistant. The user is asking follow-up questions about this explanation: "${safeContext}". Answer concisely and clearly.`,
  };
  const messages = [system, ...filteredMessages];

  const totalLength = messages.reduce((acc, m) => acc + m.content.length, 0);
  if (totalLength > 60000) {
    return new Response(JSON.stringify({ error: "too_long" }), {
      status: 413, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const { userId } = auth;
  const yearMonth = new Date().toISOString().slice(0, 7);

  let newCount;
  try {
    newCount = await incrementAndGetUsage(userId, yearMonth);
  } catch (_e) {
    return new Response(JSON.stringify({ error: "service_unavailable" }), {
      status: 503, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  if (newCount > FREE_LIMIT) {
    return new Response(JSON.stringify({ error: "limit_reached" }), {
      status: 429, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const groqRes = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      max_tokens: MAX_TOKENS,
      stream: true,
      messages,
    }),
    signal: req.signal,
  }).catch(() => null);

  if (!groqRes || !groqRes.ok) {
    await refundUsage(userId, yearMonth);
    return new Response(JSON.stringify({ error: "upstream_error" }), {
      status: 502,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  return new Response(groqRes.body, {
    headers: {
      ...cors(req),
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
    },
  });
}
