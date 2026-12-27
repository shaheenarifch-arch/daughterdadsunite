// Website forms: weekly digest sign-ups, rally submissions and group orders.
//   POST /forms              -> { type:"newsletter"|"event"|"group", fields:{...}, website:"" } returns { ok, message }
//   GET/POST /unsubscribe?t= -> a page with a button that takes one address off the digest list
// Entries are saved first, then emailed to the owner. Anything not yet emailed goes in the Monday email with the digest list.
// Email to the owner's own verified address is free: https://developers.cloudflare.com/email-service/platform/pricing/
// Needs the secret ALERT_TO (that address) in Cloudflare > Workers > ddu-ask > Settings > Variables and Secrets.
import { DurableObject } from "cloudflare:workers";

const FROM = { email: "forms@daughterdadsunite.org", name: "Daughter-Dads Unite website" };
const HELP = "Please email hello@daughterdadsunite.org instead.";
const EMAIL = /^[^\s@<>()",;:\\]+@[^\s@<>()",;:\\]+\.[a-z0-9-]{2,}$/i;
const TYPES = {
  newsletter: { title: "Newsletter sign-up", need: ["email"], done: "You're signed up for the weekly Jane Doe digest." },
  event: { title: "Rally or event submission", need: ["name", "when", "where", "email"], done: "Thank you. We have your event and will email you to confirm the details." },
  group: { title: "Group order request", need: ["email"], done: "Thank you. We have your request and will reply by email." },
};

// Returns { type, email, fields } or { error }.
export function readForm(body) {
  const type = body && Object.hasOwn(TYPES, body.type) ? body.type : null;
  if (!type || !body.fields || typeof body.fields !== "object") return { error: "Something went wrong. " + HELP };
  const fields = {};
  for (const [k, v] of Object.entries(body.fields).slice(0, 15)) {
    if (/^[a-z][a-z0-9_-]{0,30}$/i.test(k) && typeof v === "string" && v.trim()) fields[k] = v.replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, 1000);
  }
  const email = (fields.email || "").toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return { error: "Please check your email address." };
  if (TYPES[type].need.some((k) => !fields[k])) return { error: "Please fill in all the required boxes." };
  if (fields.url && !/^https?:\/\//i.test(fields.url)) return { error: "Please check the event link. It should start with https://" };
  return { type, email, fields: type === "newsletter" ? { email } : { ...fields, email } };
}

const store = (env) => env.FORMS.get(env.FORMS.idFromName("main"));
const describe = (r) => Object.entries(JSON.parse(r.fields)).map(([k, v]) => `${k}: ${v}`).join("\n");

async function send(env, subject, text, replyTo) {
  if (!env.EMAIL || !env.ALERT_TO) return false;
  try { await env.EMAIL.send({ from: FROM, to: env.ALERT_TO, subject, text, ...(replyTo && { replyTo }) }); return true; }
  catch (e) { console.error("Form email failed", String(e?.code || e?.name || "error")); return false; } // never log addresses
}

export async function submitForm(req, env, ctx, reply) {
  const raw = await req.text();
  if (raw.length > 20000) return reply({ ok: false, message: "That's too long. Please shorten it." }, 413);
  let body = null;
  try { body = JSON.parse(raw); } catch {}
  const form = readForm(body);
  if (form.error) return reply({ ok: false, message: form.error }, 400);
  const ok = { ok: true, message: TYPES[form.type].done };
  if (body.website) return reply(ok); // hidden box that only bots fill in
  const saved = await store(env).save(form, req.headers.get("CF-Connecting-IP") || "unknown");
  if (saved.busy) return reply({ ok: false, message: "We can't take more entries right now. " + HELP }, 429);
  if (saved.row) ctx.waitUntil((async () => {
    if (await send(env, TYPES[form.type].title, describe(saved.row), form.email)) await store(env).markSent([saved.row.id]);
  })());
  return reply(ok);
}

export async function unsubscribe(req, env, url) {
  const t = url.searchParams.get("t") || "", valid = /^[0-9a-f-]{36}$/.test(t);
  let msg = "This link isn't valid. " + HELP, button = "";
  if (valid && req.method === "POST") { if (await store(env).leave(t)) msg = "You're unsubscribed. You won't get the weekly digest any more."; }
  else if (valid) { msg = "Stop getting the weekly Jane Doe digest?"; button = '<form method="post"><button>Unsubscribe</button></form>'; }
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe | Daughter-Dads Unite</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 20px;color:#1b1420}button{font:inherit;padding:12px 22px;border:0;border-radius:4px;background:#5b2a86;color:#fff;cursor:pointer}a{color:#5b2a86}</style><h1>Weekly digest</h1><p>${msg}</p>${button}<p><a href="https://daughterdadsunite.org/">Daughter-Dads Unite</a></p></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" } });
}

// Monday email: the current digest list, plus any entry whose own email didn't go out.
export async function weeklyEmail(env) {
  const { list, unsent } = await store(env).weekly();
  if (!list.length && !unsent.length) return;
  const text = (unsent.length ? "NOT EMAILED BEFORE\n\n" + unsent.map((r) => `${TYPES[r.type].title} (${r.at})\n${describe(r)}`).join("\n\n") + "\n\n" : "")
    + `DIGEST LIST: ${list.length}\nWhen you send the digest, give each person their own unsubscribe link and never put everyone in To or Cc.\n\n`
    + list.map((r) => `${r.email}\nhttps://ask.daughterdadsunite.org/unsubscribe?t=${r.token}`).join("\n\n");
  if (await send(env, `Weekly digest list: ${list.length}`, text)) await store(env).markSent(unsent.map((r) => r.id));
}

export class Forms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.seen = new Map(); // visitor limits live in memory only
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS subscriber (email TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, active INTEGER NOT NULL, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS entry (id INTEGER PRIMARY KEY, type TEXT NOT NULL, fields TEXT NOT NULL, at TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0)`);
  }
  save({ type, email, fields }, visitor) {
    const sql = this.ctx.storage.sql, now = Date.now(), at = new Date(now).toISOString();
    if (this.seen.size > 5000) this.seen.clear();
    const times = (this.seen.get(visitor) || []).filter((t) => now - t < 36e5);
    const today = sql.exec("SELECT COUNT(*) AS n FROM entry WHERE at >= ?", at.slice(0, 10)).one().n;
    if (times.length >= 8 || today >= 300) return { busy: true };
    this.seen.set(visitor, [...times, now]);
    if (type === "newsletter") {
      const old = sql.exec("SELECT active FROM subscriber WHERE email = ?", email).toArray()[0];
      if (old?.active) return {}; // already on the list; the visitor sees the same message either way
      sql.exec("INSERT INTO subscriber VALUES (?, ?, 1, ?) ON CONFLICT(email) DO UPDATE SET active = 1, at = excluded.at", email, crypto.randomUUID(), at);
    }
    return { row: sql.exec("INSERT INTO entry (type, fields, at) VALUES (?, ?, ?) RETURNING *", type, JSON.stringify(fields), at).one() };
  }
  markSent(ids) { for (const id of ids) this.ctx.storage.sql.exec("UPDATE entry SET sent = 1 WHERE id = ?", id); }
  leave(token) { return this.ctx.storage.sql.exec("UPDATE subscriber SET active = 0 WHERE token = ? RETURNING email", token).toArray().length > 0; }
  weekly() {
    const sql = this.ctx.storage.sql;
    return { list: sql.exec("SELECT email, token FROM subscriber WHERE active = 1 ORDER BY at").toArray(), unsent: sql.exec("SELECT * FROM entry WHERE sent = 0 ORDER BY id LIMIT 200").toArray() };
  }
}
