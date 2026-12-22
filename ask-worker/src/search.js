// Picks the parts of the site that best match a question, so each question uses little of the free daily AI allowance.
const STOP = new Set("a an and any are as at be been but by can could did do does for from had has have he her him his how i if in is it its just me my of on or our she should so some tell than that the their them there they this to up us was we were what when where which who why will with would you your about after".split(" "));
const stem = (w) => w.replace(/'s$/, "").replace(/(?<=\w{3})(?:ies)$/, "y").replace(/(?<=\w{3}[^s])s$/, "").replace(/(?<=\w{4})(?:ing|ed)$/, "").replace(/(?<=\w{3})e$/, "");
const words = (t) => (t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\]\([^)]*\)/g, "]").match(/[a-z0-9][a-z0-9']*/g) || []).filter((w) => !STOP.has(w)).map(stem);
const CASE = /jane doe|\bcase\b|lawsuit|court|charg|prosecut|accus|cornell|guilty|seven men|trial|suspect|judge|fraternity brother/i;

export function buildIndex(pages) {
  const list = pages.split(/\n\n(?=<page url=")/).map((p) => {
    const [, url, title] = p.match(/^<page url="([^"]+)" title="([^"]*)">/);
    return { url, title, text: p.slice(p.indexOf(">\n") + 2).replace(/\n<\/page>\s*$/, "") };
  });
  const parts = [];
  for (const p of list) {
    // Join short sections so a heading always travels with some of its text.
    let cur = "";
    const push = () => { if (cur.trim()) parts.push({ p, n: parts.length, text: cur.trim() }); cur = ""; };
    for (const s of p.text.split(/\n(?=## )/)) { if (cur.length > 500 && cur.length + s.length > 1500) push(); cur += (cur ? "\n" : "") + s; }
    push();
  }
  const df = new Map();
  for (const c of parts) {
    c.tf = new Map();
    const w = [...words(c.text), ...words(c.p.title), ...words(c.p.title)];
    c.len = w.length;
    for (const x of w) c.tf.set(x, (c.tf.get(x) || 0) + 1);
    for (const x of c.tf.keys()) df.set(x, (df.get(x) || 0) + 1);
  }
  const avg = parts.reduce((n, c) => n + c.len, 0) / parts.length;
  return { list, parts, df, avg };
}

// questions: the visitor's messages, oldest first. Returns page text in the same <page> format as knowledge.js.
export function findPages(ix, questions, max) {
  const q = new Map();
  questions.slice(-3).reverse().forEach((t, i) => { for (const w of new Set(words(t))) q.set(w, Math.max(q.get(w) || 0, i ? 0.35 : 1)); });
  const score = (c) => { let s = 0; for (const [w, k] of q) { const f = c.tf.get(w); if (f) s += k * Math.log(1 + (ix.parts.length - ix.df.get(w) + 0.5) / (ix.df.get(w) + 0.5)) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * c.len / ix.avg)); } return s; };
  const about = (c) => c.p.url.endsWith("/about.html");
  // Case questions always get the whole case page and case updates, so dates and wording stay exact.
  const onCase = questions.slice(-2).some((t) => CASE.test(t));
  const must = ix.parts.filter((c) => about(c) || (onCase && /\/jane-doe\.html|case-update/.test(c.p.url)));
  const picked = new Set(must);
  let size = must.reduce((n, c) => n + c.text.length, 0);
  for (const [c, s] of ix.parts.map((c) => [c, score(c)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])) {
    if (picked.has(c) || size + c.text.length > max) continue;
    picked.add(c); size += c.text.length;
  }
  return ix.list.map((p) => {
    const t = ix.parts.filter((c) => c.p === p && picked.has(c)).map((c) => c.text);
    return t.length ? `<page url="${p.url}" title="${p.title}">\n${t.join("\n[...]\n")}\n</page>` : "";
  }).filter(Boolean).join("\n\n");
}
export const pageList = (ix) => ix.list.map((p) => `- [${p.title}](${p.url})`).join("\n");
