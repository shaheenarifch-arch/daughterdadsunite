// Ask DDU: spots messages about an assault, danger or self-harm and holds the fixed reply.
// Used by the chat window (so these messages never leave the browser) and by the worker.
// The wording below is fixed. The AI never writes it.
export const CRISIS = {
  assault: {
    title: "Please get support from a person now",
    lines: [
      "If anyone is in danger, badly hurt, or hard to wake, call [911](tel:911) now.",
      "For free, confidential support after a sexual assault, day or night, call RAINN at [800-656-4673](tel:18006564673) or [chat online](https://hotline.rainn.org/online). Parents and friends can call too.",
      "What happened is not the survivor's fault. You don't have to work this out alone.",
      "When you're ready: [How to support your daughter after sexual assault](https://daughterdadsunite.org/blog-support-daughter-after-sexual-assault.html)",
    ],
  },
  self: {
    title: "Please talk to a person now",
    lines: [
      "If anyone is in immediate danger, call [911](tel:911).",
      "If you or someone you love may be thinking about suicide or self-harm, call or text [988](tel:988), or chat at [988lifeline.org](https://988lifeline.org/). It is free, confidential and open day and night.",
      "You matter, and you don't have to face this alone.",
    ],
  },
};
const WHO = "(?:i|we|she|he|they|someone|(?:my|our)(?: \\w+)? (?:daughter|son|child|kid|girl|sister|brother|wife|partner|girlfriend|friend|roommate|niece|cousin|granddaughter|stepdaughter|student))";
const HARM = "(?:raped?|(?:sexually )?(?:assaulted|abused)|molested|attacked|drugged|roofied|groped|spiked|strangled|beaten)";
const OBJ = "(?:me|us|her|him|them|(?:my|our)(?: \\w+)? (?:daughter|son|child|kid|girl|sister|wife|girlfriend|friend|roommate|niece))";
const R = (s) => new RegExp(s, "i");
const SELF = [R("\\b(?:kill|hurt|harm|cut|cutting|hurting|killing) (?:myself|herself|himself|themsel(?:f|ves))\\b"), R("\\bsuicid(?:e|al)\\b"), R("\\b(?:end|ending|take|taking) (?:my|her|his|their) (?:own )?life\\b"), R("\\bwants? to die\\b"), R("\\bself[- ]?harm"), R("\\b(?:don'?t|doesn'?t) want to (?:live|be alive|be here anymore)\\b"), R("\\b(?:better off|(?:fine|happier|okay|ok) if i (?:was|were|am) (?:gone|dead)|fine|happier) without me\\b"), R("\\bbetter off (?:dead|without (?:her|him|them))\\b"), R("\\b(?:no|see the|see any|what'?s the) point (?:of|in|to) (?:living|life|being alive|going on)\\b"), R("\\bno reason to (?:live|go on)\\b")];
const ASSAULT = [
  R("\\b" + WHO + "(?:'s|'ve)?\\b[^.?!]{0,30}?\\b(?:was|were|got|been|being|is|am|gets?)\\b[^.?!]{0,25}?\\b" + HARM + "\\b"),
  R("\\b(?:raped?|raping|assault(?:ed|ing)|molest(?:ed|ing)|drugged|groped|attack(?:ed|ing)|hurting|hitting|hit|beat(?:ing)?|forced|threaten(?:ed|ing)|stalking|following|touch(?:ed|ing)) " + OBJ + "\\b"),
  R("\\b(?:my|her|our daughter'?s) (?:drink|cup) (?:was|got|has been|might have been|may have been) (?:spiked|drugged)\\b"),
  R("\\b(?:i am|i'?m|she is|she'?s|he is|we are|we'?re|(?:my|our) daughter(?: is|'s)) (?:not safe|unsafe|in (?:\\w+ )?danger|being (?:followed|stalked|held)|scared (?:of|for my life))"),
  R("\\bnot safe (?:at home|right now|here)\\b"),
  R("\\b(?:he|they|she|who) (?:wouldn'?t|didn'?t|would not|did not) stop (?:when|even|after|until)?\\b(?=[^.?!]*\\b(?:no|party|date|dorm|room|asked|begged|told|crying)\\b)"),
  R("\\bwo(?:n'?t|uldn'?t) let (?:me|her|him) (?:leave|go home|out)\\b"),
  R("\\b(?:i need|send|call|get) (?:help now|the police|an ambulance)\\b"),
];
export function crisisKind(text) {
  const t = String(text || "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");
  if (SELF.some((r) => r.test(t))) return "self";
  // Questions about the public Jane Doe case are not a disclosure.
  const own = t.split(/(?<=[.?!])\s+/).filter((s) => !/\b(?:jane doe|lawsuit|cornell|the case)\b/i.test(s) || /\b(?:i was|i've been|my (?:daughter|sister|friend)|me)\b/i.test(s)).join(" ");
  return ASSAULT.some((r) => r.test(own)) ? "assault" : null;
}
