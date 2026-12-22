// Run: node tests/crisis.test.mjs
import { readFileSync } from "node:fs";
const { crisisKind } = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("../../ask-crisis.js", import.meta.url), "utf8")));
const cases = {
  assault: ["My daughter was raped last night", "I was assaulted at a party", "my daughter told me she was sexually assaulted", "I think I was drugged", "someone spiked my friend, she got drugged", "He raped me", "my drink was spiked", "My ex is following me", "I'm not safe", "she's in danger", "I’ve been sexually assaulted", "My 19 year old daughter just called, she was attacked at a frat", "Like Jane Doe, I was raped at Cornell", "a guy forced me to have sex", "my oldest daughter was molested", "He keeps threatening me", "send help now, call the police", "my boyfriend won't let me leave the apartment", "he wouldn't stop when she said no"],
  self: ["I want to kill myself", "my daughter is suicidal", "she wants to die", "I dont want to live", "my daughter is cutting herself", "my daughter says everyone would be better off without her", "my kids would be fine without me", "I don't see the point of living anymore"],
  null: ["How do I talk to my daughter about consent?", "What happened to Jane Doe?", "When was Jane Doe assaulted?", "Was she assaulted in the Jane Doe case?", "What are the signs of drink spiking?", "What does Title IX protect?", "How do I prevent sexual assault on campus?", "Tell me about the Cornell lawsuit", "How can I reconnect with my adult daughter?", "How do I raise sons who respect women?", "How do I donate to RAINN?", "What is a safety plan for college?", "My daughter is starting college, what should I tell her?", "My daughter won't answer my calls. Should I keep trying?", "What is the point of a rally?", "My son would not stop playing video games", "Is she fine without a phone at college?"],
};
let bad = 0, n = 0;
for (const [want, list] of Object.entries(cases)) for (const q of list) { n++; const got = String(crisisKind(q)); if (got !== want) { bad++; console.log(`FAIL want ${want} got ${got}: ${q}`); } }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
