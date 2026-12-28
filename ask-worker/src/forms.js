// Website forms: weekly digest sign-ups, rally submissions and group orders.
//   POST /forms              -> { type:"newsletter"|"event"|"group", fields:{...}, website:"" } returns { ok, message }
//   GET/POST /confirm?t=     -> a page with a button that confirms a digest sign-up, then sends the welcome email
//   GET/POST /unsubscribe?t= -> a page with a button that takes one address off the digest list
// Entries are saved first, then emailed to the owner. Anything not yet emailed goes in a Monday email. The Monday digest draft is in digest.js.
// Email to the owner's own verified address is free: https://developers.cloudflare.com/email-service/platform/pricing/
// Needs the secret ALERT_TO (that address) in Cloudflare > Workers > ddu-ask > Settings > Variables and Secrets.
// Confirm and welcome emails (emails.js) switch on when POSTAL_ADDRESS is set in wrangler.toml. Until then sign-ups join the list at once,
// except the owner's own address (name+anything@ works too), which gets the new emails with a placeholder address, for testing.
// They need Workers Paid and the domain onboarded: https://developers.cloudflare.com/email-service/get-started/send-emails/
import { DurableObject } from "cloudflare:workers";
import { confirmEmail, welcomeEmail } from "./emails.js";
import { draftDigest, digestPage } from "./digest.js";
import { DATA } from "./digest-data.js";

const FROM = { email: "forms@daughterdadsunite.org", name: "Daughter-Dads Unite website" };
const TEAM = { email: "hello@daughterdadsunite.org", name: "Daughter-Dads Unite" };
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

const isOwner = (env, email) => !!env.ALERT_TO && email.replace(/\+[^@]*(?=@)/, "") === env.ALERT_TO.trim().toLowerCase();
const addressFor = (env, email) => env.POSTAL_ADDRESS || (isOwner(env, email) ? "[Postal address goes here]" : "");
const store = (env) => env.FORMS.get(env.FORMS.idFromName("main"));
const describe = (r) => Object.entries(JSON.parse(r.fields)).map(([k, v]) => `${k}: ${v}`).join("\n");

async function send(env, subject, text, replyTo) {
  if (!env.EMAIL || !env.ALERT_TO) return false;
  try { await env.EMAIL.send({ from: FROM, to: env.ALERT_TO, subject, text, ...(replyTo && { replyTo }) }); return true; }
  catch (e) { console.error("Form email failed", String(e?.code || e?.name || "error")); return false; } // never log addresses
}

// Emails one subscriber. True if Cloudflare accepted it.
async function mail(env, to, message) {
  try { await env.EMAIL.send({ from: TEAM, replyTo: TEAM, to, ...message }); return true; }
  catch (e) { console.error("Subscriber email failed", String(e?.code || e?.name || "error")); return false; } // never log addresses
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
  const confirming = form.type === "newsletter" && !!(env.EMAIL && addressFor(env, form.email));
  const saved = await store(env).save(form, req.headers.get("CF-Connecting-IP") || "unknown", confirming);
  if (saved.busy) return reply({ ok: false, message: "We can't take more entries right now. " + HELP }, 429);
  if (confirming) {
    if (saved.token && !(await mail(env, form.email, confirmEmail(saved.token, addressFor(env, form.email))))) {
      await store(env).allowRetry(saved.token);
      return reply({ ok: false, message: "We couldn't send your confirmation email. Please try again later. " + HELP }, 502);
    }
    return reply({ ok: true, message: "Almost done. Check your inbox (and spam folder) and tap the button to confirm. Already signed up? You're all set." });
  }
  if (saved.row) ctx.waitUntil((async () => {
    if (await send(env, TYPES[form.type].title, describe(saved.row), form.email)) await store(env).markSent([saved.row.id]);
  })());
  return reply(ok);
}

// A small page with a message and an optional button. The button matters: mail scanners open links, but don't press buttons.
const page = (msg, button) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Weekly digest | Daughter-Dads Unite</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 20px;color:#1b1420}button{font:inherit;padding:12px 22px;border:0;border-radius:4px;background:#5b2a86;color:#fff;cursor:pointer}a{color:#5b2a86}</style><h1>Weekly digest</h1><p>${msg}</p>${button ? `<form method="post"><button>${button}</button></form>` : ""}<p><a href="https://daughterdadsunite.org/">Daughter-Dads Unite</a></p></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" } });
const tokenOf = (url) => (/^[0-9a-f-]{36}$/.exec(url.searchParams.get("t") || "") || [])[0];

export async function confirm(req, env, ctx, url) {
  const t = tokenOf(url), bad = "This link isn't valid any more. Please sign up again, or email hello@daughterdadsunite.org.";
  if (!t) return page(bad);
  if (req.method !== "POST") return page("Get the weekly Jane Doe digest: one email a week, unsubscribe any time.", "Confirm my sign-up");
  const r = await store(env).confirm(t);
  if (!r) return page(bad);
  if (r.row) ctx.waitUntil(Promise.all([
    mail(env, r.email, welcomeEmail(t, addressFor(env, r.email))),
    send(env, TYPES.newsletter.title, describe(r.row), r.email).then((ok) => ok && store(env).markSent([r.row.id])),
  ]));
  return page("Thank you. You're signed up for the weekly Jane Doe digest.");
}

export async function unsubscribe(req, env, url) {
  const t = tokenOf(url), bad = "This link isn't valid. " + HELP;
  if (!t) return page(bad);
  if (req.method !== "POST") return page("Stop getting the weekly Jane Doe digest?", "Unsubscribe");
  return page((await store(env).leave(t)) ? "You're unsubscribed. You won't get the weekly digest any more." : bad);
}

// Monday: any entry whose own email didn't go out, then the digest draft for the owner to approve.
export async function weeklyEmail(env) {
  const { unsent } = await store(env).weekly();
  if (unsent.length && await send(env, "Website entries not emailed before", unsent.map((r) => `${TYPES[r.type].title} (${r.at})\n${describe(r)}`).join("\n\n"))) await store(env).markSent(unsent.map((r) => r.id));
  if (await store(env).activeCount()) await draftDigest(env, store(env), DATA);
}
export const digest = (req, env, url) => digestPage(req, env, url, store(env), DATA);

export class Forms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.seen = new Map(); // visitor limits live in memory only
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS subscriber (email TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, active INTEGER NOT NULL, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS entry (id INTEGER PRIMARY KEY, type TEXT NOT NULL, fields TEXT NOT NULL, at TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS digest (token TEXT PRIMARY KEY, subject TEXT NOT NULL, html TEXT NOT NULL, text TEXT NOT NULL, keys TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL, busy INTEGER NOT NULL DEFAULT 0, broadcast TEXT);
      CREATE TABLE IF NOT EXISTS digest_seen (key TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS resend_contact (email TEXT PRIMARY KEY, pushed INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS setting (name TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }
  // subscriber.active: 1 = on the list, 0 = unsubscribed, 2 = waiting for the person to confirm
  save({ type, email, fields }, visitor, confirming) {
    const sql = this.ctx.storage.sql, now = Date.now(), at = new Date(now).toISOString();
    if (this.seen.size > 5000) this.seen.clear();
    const times = (this.seen.get(visitor) || []).filter((t) => now - t < 36e5);
    const today = sql.exec("SELECT COUNT(*) AS n FROM entry WHERE at >= ?", at.slice(0, 10)).one().n
      + sql.exec("SELECT COUNT(*) AS n FROM subscriber WHERE active = 2 AND at >= ?", at.slice(0, 10)).one().n;
    if (times.length >= 8 || today >= 300) return { busy: true };
    this.seen.set(visitor, [...times, now]);
    if (type === "newsletter") {
      const old = sql.exec("SELECT active, at FROM subscriber WHERE email = ?", email).toArray()[0];
      if (old?.active === 1) return {}; // already on the list; the visitor sees the same message either way
      if (confirming) {
        if (old?.active === 2 && now - Date.parse(old.at) < 36e5) return {}; // one confirmation email an hour per address
        return { token: sql.exec("INSERT INTO subscriber VALUES (?, ?, 2, ?) ON CONFLICT(email) DO UPDATE SET active = 2, at = excluded.at RETURNING token", email, crypto.randomUUID(), at).one().token };
      }
      sql.exec("INSERT INTO subscriber VALUES (?, ?, 1, ?) ON CONFLICT(email) DO UPDATE SET active = 1, at = excluded.at", email, crypto.randomUUID(), at);
    }
    return { row: sql.exec("INSERT INTO entry (type, fields, at) VALUES (?, ?, ?) RETURNING *", type, JSON.stringify(fields), at).one() };
  }
  allowRetry(token) { this.ctx.storage.sql.exec("UPDATE subscriber SET at = ? WHERE token = ? AND active = 2", new Date(0).toISOString(), token); }
  // Returns null for a bad or unsubscribed link, {} if already confirmed, or { email, row } the first time.
  confirm(token) {
    const sql = this.ctx.storage.sql, at = new Date().toISOString();
    const who = sql.exec("SELECT email, active FROM subscriber WHERE token = ?", token).toArray()[0];
    if (!who?.active) return null;
    if (who.active === 1) return {};
    sql.exec("UPDATE subscriber SET active = 1, at = ? WHERE token = ?", at, token);
    return { email: who.email, row: sql.exec("INSERT INTO entry (type, fields, at) VALUES ('newsletter', ?, ?) RETURNING *", JSON.stringify({ email: who.email }), at).one() };
  }
  markSent(ids) { for (const id of ids) this.ctx.storage.sql.exec("UPDATE entry SET sent = 1 WHERE id = ?", id); }
  leave(token) { return this.ctx.storage.sql.exec("UPDATE subscriber SET active = 0 WHERE token = ? RETURNING email", token).toArray().length > 0; }
  weekly() {
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM subscriber WHERE active = 2 AND at < ?", new Date(Date.now() - 30 * 864e5).toISOString()); // never confirmed
    return { unsent: sql.exec("SELECT * FROM entry WHERE sent = 0 ORDER BY id LIMIT 200").toArray() };
  }

  // ---- Weekly digest (digest.js) ----
  rows(q, ...v) { return this.ctx.storage.sql.exec(q, ...v).toArray(); }
  activeCount() { return this.rows("SELECT COUNT(*) AS n FROM subscriber WHERE active = 1")[0].n; }
  seenKeys() { return this.rows("SELECT key FROM digest_seen").map((r) => r.key); }
  // One open draft at a time. An unchanged draft keeps its link; a changed one replaces it (unless that one is mid-send).
  saveDraft({ subject, html, text }, keys) {
    const old = this.rows("SELECT * FROM digest WHERE status = 'draft' ORDER BY at DESC LIMIT 1")[0];
    if (old && old.html === html) return old;
    this.rows("DELETE FROM digest WHERE status = 'draft' AND broadcast IS NULL AND busy < ?", Date.now() - 6e5);
    return this.rows("INSERT INTO digest (token, subject, html, text, keys, at, status) VALUES (?, ?, ?, ?, ?, ?, 'draft') RETURNING *", crypto.randomUUID(), subject, html, text, JSON.stringify(keys), Date.now())[0];
  }
  getDraft(token) { return this.rows("SELECT * FROM digest WHERE token = ?", token)[0] || null; }
  allowDraft() {
    const day = new Date().toISOString().slice(0, 10), [d, n] = (this.getSetting("drafts") || "").split(" "), used = d === day ? +n : 0;
    if (used >= 3) return false;
    this.setSetting("drafts", `${day} ${used + 1}`);
    return true;
  }
  claim(token) { return this.rows("UPDATE digest SET busy = ? WHERE token = ? AND status = 'draft' AND busy < ? RETURNING *", Date.now(), token, Date.now() - 6e5)[0] || null; }
  release(token) { this.rows("UPDATE digest SET busy = 0 WHERE token = ?", token); }
  setBroadcast(token, id) { this.rows("UPDATE digest SET broadcast = ? WHERE token = ?", id, token); }
  finish(token) {
    const d = this.rows("UPDATE digest SET status = 'sent', busy = 0 WHERE token = ? RETURNING keys", token)[0];
    for (const k of JSON.parse(d.keys)) this.rows("INSERT OR IGNORE INTO digest_seen VALUES (?)", k);
  }
  getSetting(name) { return this.rows("SELECT value FROM setting WHERE name = ?", name)[0]?.value || ""; }
  setSetting(name, value) { this.rows("INSERT INTO setting VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", name, value); }
  // Everyone who confirmed or left, with what Resend was last told (1 = subscribed, 0 = unsubscribed, null = nothing).
  contacts() { return this.rows("SELECT s.email, s.active, r.pushed FROM subscriber s LEFT JOIN resend_contact r ON r.email = s.email WHERE s.active = 1 OR r.pushed IS NOT NULL"); }
  setPushed(email, pushed) { this.rows("INSERT INTO resend_contact VALUES (?, ?) ON CONFLICT(email) DO UPDATE SET pushed = excluded.pushed", email, pushed); }
  leftAtResend(email) { this.rows("UPDATE subscriber SET active = 0 WHERE email = ?", email); this.setPushed(email, 0); }
}
