// Run: node build-knowledge.mjs && node tests/search.test.mjs
import { readFileSync } from "node:fs";
const load = (f) => import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("../src/" + f, import.meta.url), "utf8")));
const { buildIndex, findPages } = await load("search.js"), { PAGES } = await load("knowledge.js");
const ix = buildIndex(PAGES), cases = {
  "What is the latest in the Jane Doe case?": ["jane-doe.html", "blog-case-update-dec-18.html"],
  "Are the seven men guilty?": ["jane-doe.html"],
  "How do I talk to my teenage daughter about consent?": ["blog-talk-to-daughter-about-consent.html"],
  "What are the warning signs of drink spiking?": ["blog-drink-spiking-warning-signs.html"],
  "What does Title IX cover?": ["blog-title-ix-explained-for-parents.html"],
  "What is RAINN?": ["blog-what-is-rainn-hotline.html"],
  "How do I raise sons who respect women?": ["blog-raising-sons.html"],
  "How do I organize a peaceful rally?": ["blog-organize-peaceful-campus-rally.html"],
  "What did California's law change?": ["campus-sexual-assault-prevention-massachusetts-state-laws/"],
  "Is Daniel and Emily's story real?": ["when-fathers-and-daughters-drift-apart/"],
  "How is my email used?": ["privacy.html"],
  "How can I help or donate?": ["support.html"],
};
let bad = 0;
for (const [q, want] of Object.entries(cases)) {
  const r = findPages(ix, [q], 14000);
  for (const w of want) if (!r.includes(`<page url="https://daughterdadsunite.org/${w}"`)) { bad++; console.log(`FAIL ${q}: missing ${w}`); }
  if (r.length > 18000) { bad++; console.log(`FAIL ${q}: too long, ${r.length}`); }
}
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
