// Weekly digest. Monday: a draft is built from the site's own pages (no AI writing) and emailed to the owner.
// Nothing goes to subscribers until the owner opens the draft's link and presses "Send".
//   GET/POST /digest?t=   -> preview page with "Send" and "Send me a test" buttons
//   GET/POST /digest/new  -> emails the owner a fresh draft now (it only ever goes to the owner; 3 a day at most)
// Subscribers are emailed through Resend, because Cloudflare Email Service is for transactional mail only:
//   https://developers.cloudflare.com/email-service/reference/faq/
// Needs the secret RESEND_API_KEY (a "Full access" key: https://resend.com/api-keys) and the domain verified at https://resend.com/domains
import { layout, esc, title, para, button, SITE, ASK, SERIF, SANS } from "./emails.js";

export const FROM = "Daughter-Dads Unite <hello@daughterdadsunite.org>", SEGMENT = "Daughter-Dads Unite weekly digest";
const UNSUB = "{{{RESEND_UNSUBSCRIBE_URL}}}", DAY = 864e5;
const TZ = { timeZone: "America/New_York" };

// "Dec 17, 2026", "Late March 2027" or "Oct 2026" -> [first day, last day] in ms, or null if there is no month and year.
export function span(s) {
  const m = /([A-Z][a-z]{2})[a-z]*\.?\s*(?:(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?,\s*)?(\d{4})/.exec(s);
  const mon = m ? "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[1]) / 3 : -1;
  if (!m || !Number.isInteger(mon) || mon < 0) return null;
  return [Date.UTC(+m[4], mon, +(m[2] || 1)), m[2] ? Date.UTC(+m[4], mon, +(m[3] || m[2]) + 1) : Date.UTC(+m[4], mon + 1, 1)];
}
const keyOf = (x) => x.url || `${x.date}|${x.title || x.text}`;
export const allKeys = (data) => [...data.news, ...data.posts].map(keyOf);

// seen: keys that were already on the site when an earlier issue was sent.
export function buildDigest(data, seen, now, address) {
  const old = new Set(seen), fresh = (x, days) => { const d = span(x.date); return !old.has(keyOf(x)) && d && d[0] <= now && d[1] >= now - days * DAY; };
  const upcoming = (x) => { const d = span(x.date); return d && d[1] > now; };
  const news = data.news.filter((n) => fresh(n, 45)), newPosts = data.posts.filter((p) => fresh(p, 21)), posts = newPosts.slice(0, 4);
  const dates = data.dates.filter(upcoming), rallies = data.rallies.filter(upcoming);
  const rest = data.posts.filter((p) => !newPosts.includes(p)), guide = !posts.length && rest.length ? rest[Math.floor(now / (7 * DAY)) % rest.length] : null;
  const day = new Date(now).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", ...TZ });
  const subject = news.length ? `Jane Doe digest: ${news[0].title}` : `Jane Doe digest, ${day}`;

  const h2 = (t) => `<h2 style="margin:30px 0 12px;padding-top:24px;border-top:1px solid #e7e1da;font:600 27px/1.2 ${SERIF};color:#5b2a86">${t}</h2>`;
  const a = (l, t) => `<a href="${esc(l)}" style="color:#5b2a86">${esc(t)}</a>`;
  const when = (t) => `<p style="margin:0 0 4px;font:600 13px/1.4 ${SANS};color:#6b6472">${esc(t)}</p>`;
  const h3 = (t, u) => `<h3 style="margin:0 0 6px;font:600 21px/1.25 ${SERIF};color:#121014">${u ? `<a href="${esc(u)}" style="color:#121014;text-decoration:none">${esc(t)}</a>` : esc(t)}</h3>`;
  const post = (p) => when(p.date) + h3(p.title, p.url) + para(`${esc(p.text)} ${a(p.url, "Read it")}`);
  const intro = news.length ? "Here is the latest, in brief." : "There is no new case news on our site this week. Here are the dates to watch and something worth reading.";

  let html = when(day) + title("The weekly Jane Doe digest") + para(intro), text = `The weekly Jane Doe digest\n${day}\n\n${intro}\n`;
  if (news.length) {
    html += h2("Case news") + news.map((n) => when(n.date) + h3(n.title) + para(`${esc(n.text)}<br>Read the reporting: ${n.links.map((l) => a(l.url, l.name)).join(" &middot; ")}`)).join("");
    text += "\nCASE NEWS\n" + news.map((n) => `\n${n.date}: ${n.title}\n${n.text}\n${n.links.map((l) => `${l.name}: ${l.url}`).join("\n")}\n`).join("");
  }
  if (dates.length) {
    html += h2("Dates to watch") + dates.map((d) => para(`<b>${esc(d.date)}</b><br>${esc(d.text)}`)).join("");
    text += "\nDATES TO WATCH\n" + dates.map((d) => `${d.date}: ${d.text}\n`).join("");
  }
  if (rallies.length) {
    html += h2("Upcoming rallies") + rallies.map((r) => when(r.date) + para(`${esc(r.text)}${r.links.length ? "<br>" + r.links.map((l) => a(l.url, l.name)).join(" &middot; ") : ""}`)).join("");
    text += "\nUPCOMING RALLIES\n" + rallies.map((r) => `${r.date}: ${r.text}\n${r.links.map((l) => `${l.name}: ${l.url}\n`).join("")}`).join("");
  }
  if (posts.length || guide) {
    const list = posts.length ? posts : [guide], head = posts.length ? "New for dads" : "Worth reading this week";
    html += h2(head) + list.map(post).join("") + (newPosts.length > posts.length ? para(a(SITE + "/blog.html", "See all our new guides")) : "");
    text += `\n${head.toUpperCase()}\n` + list.map((p) => `${p.title}\n${p.text}\n${p.url}\n`).join("\n");
  }
  html += `<div style="height:12px"></div>` + button("Follow the case", SITE + "/jane-doe.html") + `<p style="margin:0 0 18px;font:400 14px/1.6 ${SANS};color:#6b6472">${esc(data.note)}</p>`;
  text += `\nFollow the case: ${SITE}/jane-doe.html\n\n${data.note}\n`;
  const footer = `You're getting this because you signed up for the weekly Jane Doe digest.<br><a href="${UNSUB}" style="color:#5b2a86">Unsubscribe</a> &nbsp;&middot;&nbsp; ${a(SITE + "/privacy.html", "How we use your email")}<br>Questions? Write to ${a("mailto:hello@daughterdadsunite.org", "hello@daughterdadsunite.org")}.<br>Daughter-Dads Unite, ${esc(address)}`;
  text += `\nNeed support now? National Sexual Assault Hotline: 800-656-4673, or https://hotline.rainn.org/online\n\nUnsubscribe: ${UNSUB}\nDaughter-Dads Unite, ${address}\n`;
  return { subject, html: layout({ subject, preheader: news.length ? news[0].text : intro, body: html, footer }), text };
}

// The owner's copy: approval box on top, and an unsubscribe link that does nothing.
const forOwner = (s) => s.replaceAll(UNSUB, SITE + "/privacy.html");
function draftEmail(d, problems, ready) {
  const url = `${ASK}/digest?t=${d.token}`, warn = [...problems, ...(ready ? [] : ["Sending isn't connected yet: add the RESEND_API_KEY secret in Cloudflare."])];
  const box = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#121014"><tr><td align="center" style="padding:26px 20px;font:400 16px/1.6 ${SANS};color:#ffffff"><b>Draft for your approval.</b> Nobody else has received this.<br>${warn.map((w) => `<b>Check first:</b> ${esc(w)}<br>`).join("")}<a href="${url}" style="display:inline-block;margin-top:14px;padding:14px 28px;background:#ffffff;color:#43196a;border-radius:4px;font-weight:600;text-decoration:none">Review and send</a><br><span style="font-size:13px">Do nothing and it won't be sent. Please don't forward this email: the link can send the digest.</span></td></tr></table>`;
  return { subject: `APPROVE: ${d.subject}`, html: forOwner(d.html).replace(/<body[^>]*>/, (m) => m + box), text: `DRAFT FOR YOUR APPROVAL. Nobody else has received this.\n${warn.map((w) => "Check first: " + w + "\n").join("")}Review and send: ${url}\n\n-----\n\n${forOwner(d.text)}` };
}

// ---- Resend ----
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(env, method, path, body, okay = []) {
  for (let i = 0; ; i++) {
    const r = await fetch("https://api.resend.com" + path, { method, headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "User-Agent": "ddu-digest/1.0" }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
    if (r.status === 429 && i < 5) { await r.body?.cancel(); await wait(1000 * (i + 1)); continue; }
    const d = await r.json().catch(() => ({}));
    if (r.ok || okay.includes(r.status)) return { status: r.status, ...d };
    throw Object.assign(new Error(`Resend ${method} ${path.split("/")[1]?.split("?")[0]}: ${r.status} ${d.name || ""}`), { status: r.status }); // never include addresses
  }
}

// Makes Resend's list match ours. Throws on any failure, so an issue never goes to someone who has left.
async function syncContacts(env, db) {
  let seg = await db.getSetting("segment");
  if (!seg) { seg = (await api(env, "POST", "/segments", { name: SEGMENT })).id; await db.setSetting("segment", seg); }
  const remote = new Map();
  for (let after = ""; ;) {
    const p = await api(env, "GET", `/contacts?segment_id=${seg}&limit=100${after ? "&after=" + after : ""}`);
    for (const c of p.data || []) remote.set(c.email.toLowerCase(), c.unsubscribed === true);
    if (!p.has_more || !p.data?.length) break;
    after = p.data[p.data.length - 1].id;
  }
  let sent = 0;
  for (const s of await db.contacts()) {
    const has = remote.has(s.email), off = remote.get(s.email), path = "/contacts/" + encodeURIComponent(s.email);
    if (s.active === 1 && has && off && s.pushed === 1) { await db.leftAtResend(s.email); continue; } // they used the link in a digest
    if (s.active === 1 && !has) {
      const made = await api(env, "POST", "/contacts", { email: s.email, unsubscribed: false, segments: [{ id: seg }] }, [409, 422]);
      if (made.status >= 400) { await api(env, "PATCH", path, { unsubscribed: false }); await api(env, "POST", `${path}/segments/${seg}`); } // already a contact, but not in this segment
    } else if (s.active === 1 && off) await api(env, "PATCH", path, { unsubscribed: false }); // signed up again
    else if (s.active !== 1 && has && !off) await api(env, "PATCH", path, { unsubscribed: true });
    if (s.active === 1) sent++;
    if (s.pushed !== (s.active === 1 ? 1 : 0)) await db.setPushed(s.email, s.active === 1 ? 1 : 0);
  }
  return { seg, sent };
}

// ---- Steps ----
export async function draftDigest(env, db, data, now = Date.now()) {
  if (!env.EMAIL || !env.ALERT_TO) return false;
  const d = await db.saveDraft(buildDigest(data, await db.seenKeys(), now, env.POSTAL_ADDRESS || "[Postal address goes here]"), allKeys(data));
  try { await env.EMAIL.send({ from: { email: "forms@daughterdadsunite.org", name: "Daughter-Dads Unite website" }, to: env.ALERT_TO, ...draftEmail(d, data.problems, !!env.RESEND_API_KEY) }); return true; }
  catch (e) { console.error("Digest draft email failed", String(e?.code || e?.name || "error")); return false; }
}

async function sendDigest(env, db, token) {
  const d = await db.claim(token);
  if (!d) return "This issue is already being sent, or a newer draft has replaced it. Check your inbox for the latest draft.";
  try {
    const { seg, sent } = await syncContacts(env, db);
    if (!sent && !d.broadcast) { await db.release(token); return "There are no confirmed subscribers yet, so nothing was sent."; }
    let id = d.broadcast, status = "draft";
    if (id) status = (await api(env, "GET", "/broadcasts/" + id)).status; // an earlier try may have gone out
    else { id = (await api(env, "POST", "/broadcasts", { segment_id: seg, from: FROM, reply_to: "hello@daughterdadsunite.org", subject: d.subject, html: d.html, text: d.text, name: d.subject.slice(0, 80) })).id; await db.setBroadcast(token, id); }
    if (status === "draft") await api(env, "POST", `/broadcasts/${id}/send`, {});
    await db.finish(token);
    return `Sent. This issue is on its way to ${sent} subscriber${sent === 1 ? "" : "s"}. You can follow it at <a href="https://resend.com/broadcasts">resend.com/broadcasts</a>.`;
  } catch (e) {
    console.error("Digest send failed", String(e?.message || e).slice(0, 200));
    await db.release(token);
    return `It wasn't confirmed as sent (${esc(String(e?.message || "error").slice(0, 120))}). Press Send again: it checks first, so nobody gets it twice. If it keeps failing, check the key and domain at <a href="https://resend.com/domains">resend.com/domains</a>.`;
  }
}

async function sendTest(env, d) {
  try {
    await api(env, "POST", "/emails", { from: FROM, to: [env.ALERT_TO.trim()], subject: "TEST: " + d.subject, html: forOwner(d.html), text: forOwner(d.text) });
    return "Test sent through Resend to your own inbox. Nobody else received it.";
  } catch (e) { return `The test failed (${esc(String(e?.message || "error").slice(0, 120))}). Check the key and domain at <a href="https://resend.com/domains">resend.com/domains</a>.`; }
}

const view = (msg, more = "", status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Review the weekly digest | Daughter-Dads Unite</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:46rem;margin:5vh auto;padding:0 20px;color:#1b1420}button{font:inherit;padding:12px 22px;margin:0 10px 10px 0;border:2px solid #5b2a86;border-radius:4px;background:#5b2a86;color:#fff;cursor:pointer}button.alt{background:#fff;color:#5b2a86}a{color:#5b2a86}iframe{width:100%;height:75vh;border:1px solid #e7e1da;border-radius:6px}.help{font-size:15px;color:#6b6472}</style><h1>Weekly digest</h1><p>${msg}</p>${more}</html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" } });

export async function digestPage(req, env, url, db, data) {
  if (url.pathname === "/digest/new") {
    if (req.method !== "POST") return view("Email the site owner a fresh draft of the weekly digest?", '<form method="post"><button>Email the draft</button></form><p class="help">It goes only to the owner, who decides whether to send it.</p>');
    if (!(await db.allowDraft())) return view("That's enough drafts for today. Please try again tomorrow.", "", 429);
    return view((await draftDigest(env, db, data)) ? "Done. The draft is on its way to the owner's inbox." : "The draft couldn't be emailed. Please try again later.");
  }
  const t = (/^[0-9a-f-]{36}$/.exec(url.searchParams.get("t") || "") || [])[0], d = t && (await db.getDraft(t));
  if (!d) return view("This link isn't valid, or a newer draft has replaced it. Check your inbox for the latest one.", "", 404);
  if (d.status === "sent") return view("This issue has already been sent.");
  const back = '<p><a href="">Back to the draft</a></p>';
  if (!env.RESEND_API_KEY || !env.POSTAL_ADDRESS) return view("This draft is ready, but sending isn't connected yet.", `<p class="help">Add the secret RESEND_API_KEY in Cloudflare &gt; Workers &gt; ddu-ask &gt; Settings &gt; Variables and Secrets. <a href="https://resend.com/api-keys">Get the key at Resend</a> (choose Full access).</p>${frame(d)}`);
  if (req.method === "POST") {
    const go = new URLSearchParams((await req.text()).slice(0, 200)).get("go");
    if (go === "test") return view(await sendTest(env, d), back);
    if (go === "send") return view(await sendDigest(env, db, t), back);
  }
  const n = await db.activeCount();
  return view(`<b>${esc(d.subject)}</b><br>Ready to send to ${n} subscriber${n === 1 ? "" : "s"}.`, `<form method="post"><button name="go" value="send">Send to ${n} subscriber${n === 1 ? "" : "s"}</button><button class="alt" name="go" value="test">Send me a test</button></form><p class="help">Sending can't be undone. To change the wording, edit the website page it comes from, then <a href="/digest/new">get a new draft</a>.</p>${frame(d)}`);
}
const frame = (d) => `<iframe sandbox="" title="Preview of the digest" srcdoc="${esc(forOwner(d.html))}"></iframe>`;
