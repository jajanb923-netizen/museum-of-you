"use strict";

const $ = (id) => document.getElementById(id);
const CURATOR_LABELS = {
  claude: "Claude, the Poet (Anthropic)",
  gpt: "GPT, the Archivist (OpenAI)",
  gemini: "Gemini, the Optimist (Google)",
};
const SAMPLE = {
  name: "Maya",
  triumph: "Shipped my first app and 400 strangers actually used it",
  twist: "Laid off in March, freelancing by June, happier by October",
  relic: "A chipped blue mug from my first desk, still in daily service",
  number: "214 — sunrise runs before the city woke up",
  word: "Brave",
};

let lastInput = null;
let lastExhibition = null;
let speaking = false;

/* ---------- intake helpers ---------- */
document.querySelectorAll(".chips").forEach((group) => {
  const target = $(group.dataset.for);
  group.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      target.value = btn.textContent.trim();
      target.focus();
    });
  });
});

function readForm() {
  return {
    name: $("f-name").value.trim(),
    triumph: $("f-triumph").value.trim(),
    twist: $("f-twist").value.trim(),
    relic: $("f-relic").value.trim(),
    number: $("f-number").value.trim(),
    word: $("f-word").value.trim(),
    curator: document.querySelector('input[name="curator"]:checked')?.value || "claude",
  };
}

function fillForm(values) {
  $("f-name").value = values.name || "";
  $("f-triumph").value = values.triumph || "";
  $("f-twist").value = values.twist || "";
  $("f-relic").value = values.relic || "";
  $("f-number").value = values.number || "";
  $("f-word").value = values.word || "";
}

$("sampleBtn").addEventListener("click", () => {
  fillForm(SAMPLE);
  document.querySelector('input[name="curator"][value="claude"]').checked = true;
  curate(readForm());
});

$("intakeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = readForm();
  const missing = ["triumph", "twist", "relic", "number", "word"].filter((k) => !input[k]);
  const error = $("formError");
  if (missing.length) {
    error.textContent = "The curator needs all five truths — a fragment is enough for the empty ones.";
    error.hidden = false;
    $(`f-${missing[0]}`).focus();
    return;
  }
  error.hidden = true;
  curate(input);
});

/* ---------- curating ---------- */
const STEPS = [
  "Choosing which walls get the light",
  "Writing the plaques in pencil, then in ink",
  "Measuring the year twice, hanging it once",
  "Sealing the 2027 fortune in wax",
  "Polishing the glass",
];

async function curate(input) {
  lastInput = input;
  stopSpeech();
  $("exhibition").hidden = true;
  $("curating").hidden = false;
  $("curateBtn").disabled = true;
  $("curatingTitle").textContent =
    `${CURATOR_LABELS[input.curator].split(" (")[0]} is walking ${input.name ? input.name + "'s" : "your"} year…`;
  $("curating").scrollIntoView({ behavior: "smooth", block: "center" });

  let step = 0;
  $("curatingStep").textContent = STEPS[0];
  const timer = setInterval(() => {
    step = (step + 1) % STEPS.length;
    $("curatingStep").textContent = STEPS[step];
  }, 1800);

  let payload = null;
  try {
    const res = await fetch("/api/curate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) payload = await res.json();
  } catch {
    payload = null; // static preview or offline — keepsake mode below
  } finally {
    clearInterval(timer);
    $("curating").hidden = true;
    $("curateBtn").disabled = false;
  }

  if (payload && payload.exhibition) {
    const who = payload.curatorLabel || CURATOR_LABELS[payload.curator] || "AI curator";
    const badge = payload.cached
      ? `Curated by ${who} via Netlify AI Gateway · from the museum cache`
      : `Curated live by ${who} via Netlify AI Gateway · ${payload.model || ""}`.trim();
    render(input, payload.exhibition, payload.substituted
      ? `${badge} (your first curator was busy — a colleague stepped in)`
      : badge);
  } else {
    render(input, offlineKeepsake(input),
      "Offline keepsake — the AI curators are unreachable from this preview, so the museum hung your year by hand.");
  }
}

/* ---------- offline keepsake (honest fallback, never an error page) ---------- */
function offlineKeepsake(input) {
  const name = input.name || "You";
  const word = input.word.replace(/[.!?]+$/, "");
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    archetype: `The ${cap(word)} One`,
    tagline: "A year that kept its receipts — and its wonder.",
    exhibits: [
      {
        room: "Gallery I · The Triumph",
        title: "Proof of Altitude",
        plaque: `“${cap(input.triumph)}.” Some years whisper. This room does not. Stand here a moment: this is the wall ${name} earned, and no one gets to rehang it smaller.`,
        medium: "Medium: effort, timing, and showing up anyway",
        rarity: "★ One of one",
      },
      {
        room: "Gallery II · The Plot Twist",
        title: "The Corridor That Moved",
        plaque: `“${cap(input.twist)}.” Every museum has one room that rearranges the visitor. This was that room — the year turned, and ${name} turned with it instead of breaking.`,
        medium: "Medium: one sharp turn, taken at walking pace",
        rarity: "★ Handle with care",
      },
      {
        room: "Gallery III · The Relic",
        title: "Small Object, Load-Bearing",
        plaque: `“${cap(input.relic)}.” Curators call these minor works. They are wrong. The smallest objects carried the heaviest days of 2026, quietly, without asking for a plaque.`,
        medium: "Medium: daily ritual, worn smooth by use",
        rarity: "★ On permanent loan",
      },
      {
        room: "Gallery IV · The Unfinished Wing",
        title: `Room Reserved for “${cap(word)}”`,
        plaque: `This wing is still being built. The scaffolding is up, the light is already good, and the only label on the wall so far is a single word: ${word}. Admission opens January 1.`,
        medium: "Medium: intention, fresh paint, open door",
        rarity: "★ Crowd favourite",
      },
    ],
    stats: [
      { label: "The number", value: (input.number.match(/[\d][\d,.]*/) || ["2026"])[0], note: input.number },
      { label: "Exhibits earned", value: "4", note: "One per gallery, none borrowed" },
      { label: "Plot twists survived", value: "1+", note: "And converted into architecture" },
      { label: "Word for 2027", value: cap(word), note: "Already on the wall" },
    ],
    audioGuide: `Welcome to the Museum of ${name}. Begin in Gallery I, where the triumph is hung in the best light. Move slowly through the plot twist — it looks different from this side of the year. Do not skip the relic; small objects, load-bearing. The final wing is unfinished, deliberately. It opens in 2027.`,
    fortune: `2027 will ask for ${word.toLowerCase()} in a specific, ordinary moment — a Tuesday, probably. You will recognise it. You have been rehearsing all year.`,
    curatorNote: "— The Museum, hanging by hand until the curators return",
  };
}

/* ---------- rendering ---------- */
function ticketNumber(input) {
  const seed = `${input.name}|${input.triumph}|${input.number}|${input.word}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return `№ 2026-${String(hash % 9000 + 1000)}`;
}

function render(input, exhibition, badge) {
  lastExhibition = exhibition;
  const name = input.name || "You";
  $("exhibitEyebrow").textContent = "Now showing · December 2026";
  $("exhibitHeading").textContent = `The Museum of ${name}`;
  $("sourceBadge").textContent = badge;
  $("ticketArchetype").textContent = exhibition.archetype;
  $("ticketTagline").textContent = `“${exhibition.tagline}”`;
  $("ticketMeta").textContent =
    `Admit one: ${name} · Four galleries · Audio guide included · Fortune sealed until 2027`;
  $("ticketNo").textContent = ticketNumber(input);
  $("ticketWord").textContent = input.word;

  const gallery = $("gallery");
  gallery.replaceChildren();
  exhibition.exhibits.forEach((exhibit, i) => {
    const card = document.createElement("article");
    card.className = "exhibit";
    const room = document.createElement("p"); room.className = "exhibit-room"; room.textContent = exhibit.room;
    const title = document.createElement("h3"); title.textContent = `“${exhibit.title}”`;
    const plaque = document.createElement("p"); plaque.className = "exhibit-plaque"; plaque.textContent = exhibit.plaque;
    const medium = document.createElement("p"); medium.className = "exhibit-medium"; medium.textContent = exhibit.medium;
    const rarity = document.createElement("p"); rarity.className = "exhibit-rarity"; rarity.textContent = exhibit.rarity;
    card.append(room, title, plaque, medium, rarity);
    gallery.appendChild(card);
    requestAnimationFrame(() => setTimeout(() => card.classList.add("shown"), 120 * i));
  });

  const stats = $("statsGrid");
  stats.replaceChildren();
  exhibition.stats.forEach((stat) => {
    const box = document.createElement("div"); box.className = "stat";
    const value = document.createElement("span"); value.className = "stat-value"; value.textContent = stat.value;
    const label = document.createElement("span"); label.className = "stat-label"; label.textContent = stat.label;
    const note = document.createElement("span"); note.className = "stat-note"; note.textContent = stat.note;
    box.append(value, label, note);
    stats.appendChild(box);
  });

  $("audioText").textContent = exhibition.audioGuide;
  const fortune = $("fortuneText");
  fortune.textContent = `“${exhibition.fortune}”`;
  fortune.hidden = true;
  const envelope = $("envelope");
  envelope.hidden = false;
  envelope.setAttribute("aria-expanded", "false");
  $("curatorNote").textContent = exhibition.curatorNote || "";
  $("shareFeedback").textContent = "";

  $("exhibition").hidden = false;
  $("exhibition").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- exhibition actions ---------- */
$("envelope").addEventListener("click", () => {
  $("envelope").hidden = true;
  $("envelope").setAttribute("aria-expanded", "true");
  $("fortuneText").hidden = false;
});

function stopSpeech() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  speaking = false;
  $("audioBtn").textContent = "▶ Listen";
}
$("audioBtn").addEventListener("click", () => {
  if (!("speechSynthesis" in window) || !lastExhibition) {
    $("shareFeedback").textContent = "Audio guide is not supported in this browser — the script is on the wall above.";
    return;
  }
  if (speaking) { stopSpeech(); return; }
  const utterance = new SpeechSynthesisUtterance(lastExhibition.audioGuide);
  utterance.rate = 0.96;
  utterance.onend = stopSpeech;
  utterance.onerror = stopSpeech;
  speaking = true;
  $("audioBtn").textContent = "■ Stop";
  speechSynthesis.speak(utterance);
});

$("shareBtn").addEventListener("click", async () => {
  if (!lastInput || !lastExhibition) return;
  const name = lastInput.name || "I";
  const text =
    `🏛️ The Museum of ${name} is now showing: “${lastExhibition.archetype}” — ${lastExhibition.tagline} ` +
    `Four exhibits from my 2026, curated live by Netlify AI Gateway. Visit and curate yours: ${location.href}`;
  try {
    await navigator.clipboard.writeText(text);
    $("shareFeedback").textContent = "Share text copied — go hang it somewhere public.";
  } catch {
    $("shareFeedback").textContent = text;
  }
});

$("anotherCuratorBtn").addEventListener("click", () => {
  if (!lastInput) return;
  const order = ["claude", "gpt", "gemini"];
  const next = order[(order.indexOf(lastInput.curator) + 1) % order.length];
  document.querySelector(`input[name="curator"][value="${next}"]`).checked = true;
  curate({ ...lastInput, curator: next });
});

$("restartBtn").addEventListener("click", () => {
  stopSpeech();
  $("exhibition").hidden = true;
  fillForm({ name: "", triumph: "", twist: "", relic: "", number: "", word: "" });
  $("intake").scrollIntoView({ behavior: "smooth" });
  $("f-name").focus({ preventScroll: true });
});

/* ---------- ticket download (canvas PNG, no dependencies) ---------- */
$("downloadBtn").addEventListener("click", () => {
  if (!lastInput || !lastExhibition) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 675;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#171208"; ctx.fillRect(0, 0, 1200, 675);
  ctx.strokeStyle = "#d4a017"; ctx.lineWidth = 4; ctx.strokeRect(36, 36, 1128, 603);
  ctx.strokeStyle = "rgba(247,240,223,.45)"; ctx.setLineDash([8, 8]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(930, 36); ctx.lineTo(930, 639); ctx.stroke(); ctx.setLineDash([]);

  const wrap = (text, x, y, maxWidth, lineHeight) => {
    const words = text.split(" "); let line = ""; let cursor = y;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, cursor); line = word; cursor += lineHeight; }
      else line = test;
    }
    if (line) ctx.fillText(line, x, cursor);
    return cursor;
  };

  ctx.fillStyle = "#d4a017"; ctx.font = "700 26px Inter, sans-serif";
  ctx.fillText("THE MUSEUM OF YOU · ADMISSION 2026", 80, 115);
  ctx.fillStyle = "#f7f0df"; ctx.font = "900 72px Fraunces, Georgia, serif";
  const afterTitle = wrap(lastExhibition.archetype, 80, 205, 790, 80);
  ctx.font = "italic 34px Fraunces, Georgia, serif"; ctx.fillStyle = "#e9dcbc";
  const afterTag = wrap(`“${lastExhibition.tagline}”`, 80, afterTitle + 70, 790, 44);
  ctx.font = "26px Inter, sans-serif"; ctx.fillStyle = "#bfae8d";
  wrap(`Admit one: ${lastInput.name || "You"} · Four galleries · Word for 2027: ${lastInput.word}`,
    80, afterTag + 80, 790, 36);
  ctx.font = "22px Inter, sans-serif";
  ctx.fillText("Curated live by Netlify AI Gateway", 80, 590);

  ctx.textAlign = "center";
  ctx.fillStyle = "#d4a017"; ctx.font = "900 30px Fraunces, Georgia, serif";
  ctx.fillText(ticketNumber(lastInput), 1047, 150);
  ctx.fillStyle = "#f7f0df";
  let x = 985;
  while (x < 1105) { const w = 2 + Math.random() * 5; ctx.fillRect(x, 220, w, 220); x += w + 3 + Math.random() * 5; }
  ctx.font = "700 24px Inter, sans-serif"; ctx.fillStyle = "#e9dcbc";
  wrap(lastInput.word.toUpperCase(), 1047, 520, 180, 30);
  ctx.textAlign = "left";

  const link = document.createElement("a");
  link.download = "museum-of-you-ticket.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
  $("shareFeedback").textContent = "Ticket downloaded — frame it well.";
});
