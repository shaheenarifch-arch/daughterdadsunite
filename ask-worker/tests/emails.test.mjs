// Run: node tests/emails.test.mjs  -> checks both subscriber emails and writes previews to ask-worker/preview/
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import assert from "node:assert";
const at = (p) => new URL(p, import.meta.url);
const { confirmEmail, welcomeEmail } = await import("data:text/javascript," + encodeURIComponent(readFileSync(at("../src/emails.js"), "utf8")));
const t = "00000000-0000-4000-8000-000000000000", address = "[Postal address goes here]";
mkdirSync(at("../preview/"), { recursive: true });
for (const [name, m] of [["confirm", confirmEmail(t, address)], ["welcome", welcomeEmail(t, address)]]) {
  for (const part of [m.html, m.text]) assert(part.includes(address) && part.includes(t) && !/undefined|\$\{/.test(part), name);
  for (const [, path] of m.html.matchAll(/https:\/\/daughterdadsunite\.org\/([^"#?]*)/g)) assert(existsSync(at("../../" + (path || "index.html") + (path.endsWith("/") ? "index.html" : ""))), "Missing page: " + path);
  writeFileSync(at(`../preview/${name}.html`), m.html);
}
assert(/unsubscribe/.test(welcomeEmail(t, address).headers["List-Unsubscribe"]));
console.log("Emails OK");
