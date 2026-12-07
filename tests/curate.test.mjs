// Local tests for the curator function (no AI credits spent):
// health check, validation, and the honest-fallback path when no gateway
// credentials exist (exactly the situation before the first production deploy).
import handler from "../netlify/functions/curate.mjs";

let failures = 0;
const check = (name, condition, detail = "") => {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures++;
};
const ctx = { ip: "203.0.113.7" };

// 1. Health check lists all three curators, spends nothing.
{
  const res = await handler(new Request("http://localhost/api/curate"), ctx);
  const body = await res.json();
  check("GET health 200", res.status === 200);
  check("three curators listed", body.curators?.length === 3, body.curators?.map((c) => c.id).join(","));
  check("powered by AI Gateway", body.poweredBy === "Netlify AI Gateway");
}

// 2. Validation rejects incomplete intake.
{
  const res = await handler(new Request("http://localhost/api/curate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ triumph: "only one truth" }),
  }), ctx);
  check("POST incomplete -> 400", res.status === 400);
}

// 3. Malformed JSON rejected.
{
  const res = await handler(new Request("http://localhost/api/curate", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{nope",
  }), ctx);
  check("POST malformed -> 400", res.status === 400);
}

// 4. Valid intake without gateway credentials -> 502 { fallback: true }
//    (client then hangs the offline keepsake; never an error page).
//    If real credentials ARE present this may return 200 instead — also fine.
{
  const started = Date.now();
  const res = await handler(new Request("http://localhost/api/curate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Maya",
      triumph: "Shipped my first app and 400 strangers actually used it",
      twist: "Laid off in March, freelancing by June",
      relic: "A chipped blue mug from my first desk",
      number: "214 — sunrise runs",
      word: "Brave",
      curator: "claude",
    }),
  }), ctx);
  const body = await res.json();
  const ms = Date.now() - started;
  if (res.status === 200) {
    check("POST valid -> live exhibition", Array.isArray(body.exhibition?.exhibits) && body.exhibition.exhibits.length === 4,
      `${body.curatorLabel} via ${body.model} in ${ms}ms`);
  } else {
    check("POST valid, no credentials -> 502 fallback", res.status === 502 && body.fallback === true,
      `status ${res.status} in ${ms}ms`);
  }
}

// 5. Method guard.
{
  const res = await handler(new Request("http://localhost/api/curate", { method: "DELETE" }), ctx);
  check("DELETE -> 405", res.status === 405);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL TESTS PASSED");
process.exit(failures ? 1 : 0);
