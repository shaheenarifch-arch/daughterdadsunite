// Ask DDU chat window. Add to a page with: <script type="module" src="/ask-ddu.js"></script>
import { crisisKind, CRISIS } from "/ask-crisis.js";
const API = "https://ask.daughterdadsunite.org";
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const css = `
.ask-open{position:fixed;right:20px;bottom:20px;z-index:20;background:#5b2a86;color:#fff;border:0;border-radius:28px;padding:15px 22px;font:600 1rem Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 18px rgba(18,16,20,.28)}
.ask-open:hover{background:#43196a}
.ask-box{position:fixed;right:20px;bottom:20px;z-index:21;width:min(400px,calc(100vw - 40px));height:min(620px,calc(100dvh - 40px));background:#fff;color:#121014;border:1px solid #e7e1da;border-radius:12px;box-shadow:0 10px 40px rgba(18,16,20,.3);display:flex;flex-direction:column;overflow:hidden;font:15px/1.55 Inter,system-ui,sans-serif}
.ask-box[hidden],.ask-open[hidden]{display:none}
.ask-head{background:#121014;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center}
.ask-head b{font-size:1.05rem}.ask-head span{display:block;font-size:.8rem;color:#d9c2f0}
.ask-head button{background:none;border:1px solid #8b8292;border-radius:6px;color:#fff;padding:7px 12px;font:600 .85rem Inter,system-ui,sans-serif;cursor:pointer}
.ask-log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
.ask-log>*{scroll-margin:16px}.ask-log p,.ask-log ul{margin:0 0 .6em}.ask-log ul{padding-left:20px}.ask-log div>:last-child{margin-bottom:0}
.ask-log a{color:#5b2a86;overflow-wrap:anywhere}
.ask-me{align-self:flex-end;background:#5b2a86;color:#fff;border-radius:12px 12px 2px 12px;padding:9px 13px;max-width:85%;overflow-wrap:anywhere}
.ask-ai{background:#f7f3ee;border-radius:12px 12px 12px 2px;padding:11px 14px;max-width:94%;align-self:flex-start}
.ask-crisis{border:2px solid #8c1d40;background:#fbf4f6;border-radius:8px;padding:14px}
.ask-crisis strong{display:block;color:#8c1d40;font-size:1.05rem;margin-bottom:6px}
.ask-crisis a{color:#8c1d40;font-weight:600}
.ask-tips{display:flex;flex-direction:column;gap:7px;align-items:flex-start}
.ask-tips button,.ask-general{background:#fff;border:1px solid #5b2a86;color:#5b2a86;border-radius:18px;padding:8px 14px;font:500 .9rem Inter,system-ui,sans-serif;text-align:left;cursor:pointer}
.ask-form{border-top:1px solid #e7e1da;padding:12px 14px}
.ask-row{display:flex;gap:8px}
.ask-row textarea{flex:1;min-width:0;resize:none;height:46px;padding:11px 12px;border:1px solid #8b8292;border-radius:6px;font:16px/1.4 Inter,system-ui,sans-serif}
.ask-row button{background:#5b2a86;color:#fff;border:0;border-radius:6px;padding:0 18px;font:600 .95rem Inter,system-ui,sans-serif;cursor:pointer}
.ask-row button:disabled{opacity:.55;cursor:wait}
.ask-help{margin:8px 0 0;font-size:.78rem;line-height:1.45;color:#6b6472}.ask-help a{color:#5b2a86}
.ask-box :focus-visible,.ask-open:focus-visible{outline:3px solid #a77bd1;outline-offset:2px}
@media(max-width:520px){.ask-box{right:0;bottom:0;width:100vw;height:100dvh;border-radius:0;border:0}}`;
const SAFE = /^(https:\/\/|tel:|mailto:hello@daughterdadsunite\.org$)/;
// Text is always added as text, never as HTML.
function inline(node, s) {
  let i = 0;
  for (const m of s.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g)) {
    node.append(s.slice(i, m.index)); i = m.index + m[0].length;
    if (m[3]) node.append(el("b", { textContent: m[3] }));
    else if (SAFE.test(m[2])) { const a = el("a", { href: m[2], textContent: m[1] }); if (m[2].startsWith("https:") && !m[2].startsWith("https://daughterdadsunite.org")) { a.target = "_blank"; a.rel = "noopener"; } node.append(a); }
    else node.append(m[1]);
  }
  node.append(s.slice(i)); return node;
}
function rich(node, text) {
  let ul = null;
  for (const line of text.split("\n").map((l) => l.trim())) {
    if (!line) { ul = null; continue; }
    const b = line.match(/^[-*•] (.+)/);
    if (b) { if (!ul) node.append((ul = el("ul"))); ul.append(inline(el("li"), b[1])); }
    else { ul = null; node.append(inline(el("p"), line)); }
  }
  return node;
}
const history = []; let busy = false;
const log = el("div", { className: "ask-log" }); log.setAttribute("role", "log"); log.setAttribute("aria-live", "polite");
const input = el("textarea", { id: "ask-q", maxLength: 800, placeholder: "Type your question" });
const send = el("button", { type: "submit", textContent: "Ask" });
const add = (n) => { log.append(n); n.scrollIntoView({ block: "nearest" }); return n; };
function showCrisis(kind, question) {
  const c = CRISIS[kind] || CRISIS.assault, n = el("div", { className: "ask-crisis" }, el("strong", { textContent: c.title }));
  n.setAttribute("role", "alert"); c.lines.forEach((l) => n.append(inline(el("p"), l))); add(n);
  if (question && kind === "assault") {
    const b = el("button", { type: "button", className: "ask-general", textContent: "This is a general question, answer it" });
    b.onclick = () => { b.remove(); input.focus(); run(question, true); }; add(b);
  }
}
async function run(q, general) {
  if (busy) return;
  if (!general) {
    add(el("div", { className: "ask-me", textContent: q }));
    const kind = crisisKind(q); if (kind) return showCrisis(kind, q);
  }
  busy = send.disabled = true;
  const wait = add(el("div", { className: "ask-ai", textContent: "Looking through our pages…" }));
  try {
    const r = await fetch(API + "/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [...history, { role: "user", content: q }], general: !!general }) });
    const d = await r.json(); wait.remove();
    if (d.type === "crisis") showCrisis(d.kind, general ? null : q);
    else { add(rich(el("div", { className: "ask-ai" }), d.text)); if (d.type === "answer") history.push({ role: "user", content: q }, { role: "assistant", content: d.text }); while (history.length > 6) history.shift(); }
  } catch { wait.textContent = "Sorry, I couldn't connect. Please try again, or email hello@daughterdadsunite.org."; }
  busy = send.disabled = false;
}
const form = el("form", { className: "ask-form" }, el("label", { htmlFor: "ask-q", className: "skip", textContent: "Your question" }), el("div", { className: "ask-row" }, input, send),
  inline(el("p", { className: "ask-help" }), "AI can make mistakes. Please don't share names or private details. We don't save chats; an AI model run by Cloudflare writes the answers. [Privacy](https://daughterdadsunite.org/privacy.html) · Need a person now? RAINN: [800-656-4673](tel:18006564673)"));
form.onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (!q || busy) return; input.value = ""; tips.remove(); run(q); };
input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
const tips = el("div", { className: "ask-tips" });
["How do I talk to my daughter about consent?", "What is the latest in the Jane Doe case?", "How can I reconnect with my adult daughter?", "How can I help or donate?"].forEach((t) => {
  const b = el("button", { type: "button", textContent: t }); b.onclick = () => { tips.remove(); run(t); }; tips.append(b); });
log.append(rich(el("div", { className: "ask-ai" }), "Hi, I'm Ask DDU, an AI guide for dads. I answer from the pages on this site and link to where I found it. What's on your mind?"), tips);
const close = el("button", { type: "button", textContent: "Close" });
const box = el("section", { className: "ask-box", hidden: true }, el("div", { className: "ask-head" }, el("div", {}, el("b", { textContent: "Ask DDU" }), el("span", { textContent: "AI guide, not a person" })), close), log, form);
box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Ask DDU, an AI guide");
const open = el("button", { type: "button", className: "ask-open", textContent: "Ask DDU" }); open.setAttribute("aria-haspopup", "dialog");
const toggle = (on) => { box.hidden = !on; open.hidden = on; (on ? input : open).focus(); };
open.onclick = () => toggle(true); close.onclick = () => toggle(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden) toggle(false); });
document.head.append(el("style", { textContent: css })); document.body.append(open, box);
