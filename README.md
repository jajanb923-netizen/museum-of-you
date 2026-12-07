# The Museum of You 🏛️

**Your 2026, curated as a one-room museum exhibition.**

Tell the museum five small truths about your year — your triumph, your plot twist,
a small relic that carried you, one defining number, and a word for 2027 — pick an
AI curator, and walk into your exhibition: an admission ticket with your archetype,
four gallery exhibits with museum plaques, a wall of measured stats, a spoken audio
guide, and a fortune sealed until 2027.

Built for **Netlify Unwrapped** (Track 2 · Year in Review), December 2026.

## The primitive is the exhibit

The core feature is powered by **Netlify AI Gateway**. One Netlify Function
(`netlify/functions/curate.mjs`) offers three curators with three temperaments:

| Curator | Provider | Temperament |
| --- | --- | --- |
| Claude, the Poet | Anthropic | Lyrical plaques, quiet wonder |
| GPT, the Archivist | OpenAI | Precise, wry, catalogued to the last detail |
| Gemini, the Optimist | Google | Sunlit and forward-leaning |

Each provider SDK is instantiated with **no arguments** — Netlify injects the
credentials and base URL at runtime. This project holds **zero API keys** and
needed no provider accounts. Remove the gateway and there is no museum: every
plaque, statistic, audio script, and fortune is written live by the curator you chose.

Engineering details judges might enjoy:

- **Fallback chain** — if your curator stumbles, the Function quietly hands your
  year to the next provider; if all three are unreachable, the client hangs an
  honestly-labelled *offline keepsake* instead of showing an error.
- **Credit-aware** — cheap models (`claude-haiku-5-5`, `gpt-5-mini`,
  `gemini-3.1-flash-lite`), capped input/output, identical-input caching, and
  per-IP rate limiting keep the whole museum comfortably inside the free plan.
- **Private by design** — nothing you type is stored; there are no accounts.
  The gateway routes only to zero-data-retention providers.
- **No build step** — vanilla HTML/CSS/JS plus one function. Fast to deploy,
  fast to load, nothing to break.

## Run it

```bash
npm install
npx netlify dev        # functions + AI Gateway (needs one production deploy first)
npm test               # function tests — spends no AI credits
```

Health check (free, no AI call): `GET /api/curate` lists the three curators.

## Deploy

Connect this repo to Netlify (free plan). `netlify.toml` already declares the
publish directory and functions folder. The first production deploy activates
the AI Gateway for the project.

---

*Admission free. Please do not touch the exhibits — they are yours.*
