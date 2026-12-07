// The Museum of You — curator endpoint.
//
// One Netlify Function, three AI curators (Anthropic / OpenAI / Google),
// all reached through Netlify AI Gateway. Each provider SDK is instantiated
// with NO arguments: Netlify injects the provider credentials + base URL at
// runtime, so this project holds zero API keys and needed no provider accounts.
//
// If the chosen curator fails, the request is handed to the next curator in
// line. If every curator is unreachable, we return 502 { fallback: true } and
// the client hangs an honestly-labelled offline keepsake instead of an error.

import { createHash } from "node:crypto";

const CURATORS = {
  claude: {
    label: "Claude, the Poet",
    provider: "Anthropic",
    model: process.env.CURATOR_CLAUDE_MODEL || "claude-haiku-5-5",
    voice:
      "You are Claude, the Poet — a museum curator who writes lyrical, quietly wondering exhibition plaques. Warm, specific, never saccharine.",
  },
  gpt: {
    label: "GPT, the Archivist",
    provider: "OpenAI",
    model: process.env.CURATOR_GPT_MODEL || "gpt-5-mini",
    voice:
      "You are GPT, the Archivist — a museum curator who catalogues a life with precision and dry wit. Exact, wry, secretly tender.",
  },
  gemini: {
    label: "Gemini, the Optimist",
    provider: "Google",
    model: process.env.CURATOR_GEMINI_MODEL || "gemini-3.1-flash-lite",
    voice:
      "You are Gemini, the Optimist — a museum curator who hangs every year in the best possible light. Sunlit, generous, forward-leaning, never naive.",
  },
};
const ORDER = ["claude", "gpt", "gemini"];
const ROOMS = ["Gallery I · The Triumph", "Gallery II · The Plot Twist", "Gallery III · The Relic", "Gallery IV · The Unfinished Wing"];

// Best-effort in-memory guards (per warm instance): rate limit + result cache.
// They exist to protect the free-plan credit pool from accidental hammering.
const hits = new Map(); // ip -> [timestamps]
const cache = new Map(); // hash -> { at, payload }
const RATE_LIMIT = 20; // curations per IP per hour
const CACHE_TTL_MS = 60 * 60 * 1000;

function clean(value, max) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_LIMIT;
}

function buildPrompt(input, curator) {
  const who = input.name ? `The visitor's name is ${input.name}.` : "The visitor did not give a name; address them as 'you'.";
  return `${curator.voice}

You curate "The Museum of You": a one-room exhibition of a single person's 2026.
${who} They gave you five small truths:

- THE TRIUMPH (proudest of): ${input.triumph}
- THE PLOT TWIST (what changed everything): ${input.twist}
- THE RELIC (a small thing that carried the year): ${input.relic}
- THE NUMBER (one figure that defined 2026): ${input.number}
- ONE WORD for 2027: ${input.word}

Curate the exhibition. Rules:
- Write in English. Be specific to THEIR details — quote or echo their words; never generic horoscope filler.
- Do not invent biographical facts beyond playful interpretation of what they gave you.
- Be kind. If a truth sounds painful, hang it with dignity, not pity. No medical or financial advice.
- Exhibit titles are evocative artwork titles in title case, 3-8 words.
- Plaques are 35-55 words, written like real museum wall text, second person.
- "medium" is a playful museum medium line, e.g. "Medium: one shipped app, 400 strangers, 2 a.m. light".
- "rarity" is one of: "★ Rare exhibit", "★ One of one", "★ On permanent loan", "★ Handle with care", "★ Crowd favourite".
- Gallery IV, The Unfinished Wing, is about the word they carry into 2027 — the room still being built.
- Stats: 4 playful measurements. At least one must use their number. Values are short ("214", "9/10", "∞-ish").
- The audio guide is 55-75 words, spoken aloud, starting "Welcome to the Museum of ${input.name || "You"}."
- The fortune is 1-2 sentences for 2027, tied to their word, hopeful but earned.
- The archetype is who they became this year, e.g. "The Reluctant Founder". The tagline is one italic-worthy line.

Respond with ONLY a JSON object, no markdown fences, exactly this shape:
{
  "archetype": "string",
  "tagline": "string",
  "exhibits": [
    {"title": "string", "plaque": "string", "medium": "string", "rarity": "string"},
    {"title": "string", "plaque": "string", "medium": "string", "rarity": "string"},
    {"title": "string", "plaque": "string", "medium": "string", "rarity": "string"},
    {"title": "string", "plaque": "string", "medium": "string", "rarity": "string"}
  ],
  "stats": [
    {"label": "string", "value": "string", "note": "string"},
    {"label": "string", "value": "string", "note": "string"},
    {"label": "string", "value": "string", "note": "string"},
    {"label": "string", "value": "string", "note": "string"}
  ],
  "audioGuide": "string",
  "fortune": "string",
  "curatorNote": "one sentence, signed in character, e.g. '— Claude, the Poet'"
}`;
}

function parseExhibition(text) {
  const raw = String(text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object in model output");
  const data = JSON.parse(raw.slice(start, end + 1));

  const str = (v, max, fallback) => clean(v, max) || fallback;
  if (!Array.isArray(data.exhibits) || data.exhibits.length < 4) throw new Error("exhibits missing");
  if (!Array.isArray(data.stats) || data.stats.length < 4) throw new Error("stats missing");

  return {
    archetype: str(data.archetype, 60, "The One Who Kept Going"),
    tagline: str(data.tagline, 140, "A year that refused to be ordinary."),
    exhibits: data.exhibits.slice(0, 4).map((e, i) => ({
      room: ROOMS[i],
      title: str(e?.title, 80, "Untitled (2026)"),
      plaque: str(e?.plaque, 420, "The curator is still writing this plaque."),
      medium: str(e?.medium, 140, "Medium: one unforgettable year"),
      rarity: str(e?.rarity, 40, "★ One of one"),
    })),
    stats: data.stats.slice(0, 4).map((s) => ({
      label: str(s?.label, 40, "Courage index"),
      value: str(s?.value, 16, "—"),
      note: str(s?.note, 90, ""),
    })),
    audioGuide: str(data.audioGuide, 700, "Welcome to the Museum of You. Take your time — every room here was earned."),
    fortune: str(data.fortune, 320, "2027 is already hanging your next room. Walk in."),
    curatorNote: str(data.curatorNote, 160, ""),
  };
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);
}

async function askClaude(prompt, model) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic(); // AI Gateway injects ANTHROPIC_API_KEY + ANTHROPIC_BASE_URL
  const res = await client.messages.create({
    model,
    max_tokens: 1100,
    messages: [{ role: "user", content: prompt }],
  });
  return (res.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
}

async function askGpt(prompt, model) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI(); // AI Gateway injects OPENAI_API_KEY + OPENAI_BASE_URL
  const res = await client.responses.create({
    model,
    input: [{ role: "user", content: prompt }],
    reasoning: { effort: "minimal" },
    max_output_tokens: 1400,
  });
  return res.output_text || "";
}

async function askGemini(prompt, model) {
  const { GoogleGenAI } = await import("@google/genai");
  const client = new GoogleGenAI({}); // AI Gateway injects GEMINI_API_KEY + GOOGLE_GEMINI_BASE_URL
  const res = await client.models.generateContent({
    model,
    contents: prompt,
    config: { maxOutputTokens: 1400, responseMimeType: "application/json" },
  });
  return res.text || "";
}

const ASK = { claude: askClaude, gpt: askGpt, gemini: askGemini };

export default async (req, context) => {
  if (req.method === "GET") {
    // Free health check: proves the function is live without spending AI credits.
    return Response.json({
      ok: true,
      museum: "The Museum of You",
      curators: ORDER.map((id) => ({ id, label: CURATORS[id].label, provider: CURATORS[id].provider, model: CURATORS[id].model })),
      poweredBy: "Netlify AI Gateway",
    });
  }
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "unknown";
  if (rateLimited(ip)) {
    return Response.json({ error: "The museum is resting. Please try again in a little while.", fallback: true }, { status: 429 });
  }

  let body;
  try {
    const text = await req.text();
    if (text.length > 8000) throw new Error("too large");
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const input = {
    name: clean(body.name, 40),
    triumph: clean(body.triumph, 280),
    twist: clean(body.twist, 280),
    relic: clean(body.relic, 280),
    number: clean(body.number, 80),
    word: clean(body.word, 30),
  };
  if (!input.triumph || !input.twist || !input.relic || !input.number || !input.word) {
    return Response.json({ error: "All five truths are needed to hang the exhibition." }, { status: 400 });
  }
  const chosen = ORDER.includes(body.curator) ? body.curator : "claude";

  const hash = createHash("sha256").update(JSON.stringify({ ...input, curator: chosen })).digest("hex");
  const cached = cache.get(hash);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return Response.json({ ...cached.payload, cached: true });
  }

  const chain = [chosen, ...ORDER.filter((id) => id !== chosen)];
  const deadline = Date.now() + 50_000; // stay inside the 60s sync function limit
  let lastError = null;

  for (const id of chain) {
    const remaining = deadline - Date.now();
    if (remaining < 4000) break;
    try {
      const curator = CURATORS[id];
      const text = await withTimeout(ASK[id](buildPrompt(input, curator), curator.model), Math.min(22_000, remaining), id);
      const exhibition = parseExhibition(text);
      const payload = {
        source: "ai-gateway",
        curator: id,
        curatorLabel: curator.label,
        provider: curator.provider,
        model: curator.model,
        substituted: id !== chosen,
        exhibition,
      };
      if (cache.size > 200) cache.clear();
      cache.set(hash, { at: Date.now(), payload });
      return Response.json(payload);
    } catch (err) {
      lastError = err;
      console.error(`curator ${id} failed:`, String(err?.message || err).slice(0, 300));
    }
  }

  console.error("all curators unreachable:", String(lastError?.message || lastError).slice(0, 300));
  return Response.json(
    { error: "The curators are unreachable right now.", fallback: true },
    { status: 502 },
  );
};

export const config = { path: "/api/curate" };
