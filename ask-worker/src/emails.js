// Emails to digest subscribers: "confirm your sign-up", then the welcome email once they confirm.
// Tables and inline styles are deliberate: many email apps ignore modern CSS.
// Preview both: node ask-worker/tests/emails.test.mjs (writes ask-worker/preview/*.html)
export const SITE = "https://daughterdadsunite.org", ASK = "https://ask.daughterdadsunite.org";
const PHOTO = "https://images.unsplash.com/photo-1542948843-bf19f4f535cf?auto=format&fit=crop&crop=focalpoint&fp-x=0.5&fp-y=0.57&w=1200&h=900&q=70";
export const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif", SANS = "Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
const GUIDES = [
  ["How to talk to your daughter about consent at every age", "/blog-talk-to-daughter-about-consent.html"],
  ["12 warning signs of dating abuse every dad should know", "/dating-abuse-warning-signs-dads-guide/"],
  ["A dad's campus safety checklist before drop-off", "/blog-college-campus-safety-checklist.html"],
];

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const para = (t) => `<p style="margin:0 0 18px;font:400 17px/1.65 ${SANS};color:#2a2630">${t}</p>`;
export const title = (t) => `<h1 style="margin:0 0 18px;font:600 36px/1.15 ${SERIF};color:#121014">${t}</h1>`;
export const button = (t, u) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 26px"><tr><td bgcolor="#5b2a86" style="border-radius:4px"><a href="${u}" style="display:inline-block;padding:15px 30px;font:600 16px/1.2 ${SANS};color:#ffffff;text-decoration:none">${t}</a></td></tr></table>`;

export function layout({ subject, preheader, photo, body, footer }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title><style>@media(max-width:620px){.pad{padding-left:24px!important;padding-right:24px!important}h1{font-size:31px!important}}</style></head>
<body style="margin:0;padding:0;background:#f7f3ee">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f7f3ee"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:600px;border:1px solid #e7e1da;border-radius:6px;overflow:hidden">
<tr><td class="pad" style="padding:24px 44px;border-top:5px solid #5b2a86"><a href="${SITE}/" style="text-decoration:none;color:#121014"><img src="${SITE}/icons/logo-512.png" width="46" height="46" alt="" style="vertical-align:middle;border:0;border-radius:6px"><span style="padding-left:12px;font:700 23px/1 ${SERIF};color:#121014;vertical-align:middle">Daughter-Dads Unite</span></a></td></tr>
${photo ? `<tr><td><img src="${PHOTO}" width="600" alt="A father holding up his child at golden hour" style="display:block;width:100%;height:auto;border:0"></td></tr>` : ""}
<tr><td class="pad" style="padding:38px 44px 20px">${body}</td></tr>
<tr><td class="pad" bgcolor="#f1eaf7" style="padding:22px 44px;font:400 15px/1.6 ${SANS};color:#2a2630"><b>Need support now?</b> Call the National Sexual Assault Hotline at <a href="tel:18006564673" style="color:#5b2a86">800-656-HOPE (4673)</a> or <a href="https://hotline.rainn.org/online" style="color:#5b2a86">chat online with RAINN</a>. Free, confidential, 24/7.</td></tr>
<tr><td class="pad" style="padding:24px 44px 30px;font:400 13px/1.7 ${SANS};color:#6b6472">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

const links = (address) => `<a href="${SITE}/privacy.html" style="color:#5b2a86">How we use your email</a><br>Questions? Reply to this email or write to <a href="mailto:hello@daughterdadsunite.org" style="color:#5b2a86">hello@daughterdadsunite.org</a>.<br>Daughter-Dads Unite, ${esc(address)}`;
const textFoot = (address) => `Need support now? National Sexual Assault Hotline: 800-656-4673, or https://hotline.rainn.org/online. Free, confidential, 24/7.\n\nHow we use your email: ${SITE}/privacy.html\nQuestions? hello@daughterdadsunite.org\nDaughter-Dads Unite, ${address}`;

export function confirmEmail(token, address) {
  const url = `${ASK}/confirm?t=${token}`, subject = "Please confirm your sign-up";
  return {
    subject,
    html: layout({ subject, preheader: "One tap and you're on the list for the weekly Jane Doe digest.",
      body: title("One last step") + para("Someone, hopefully you, asked to get the weekly Jane Doe digest at this address. Please confirm that it was you.") + button("Confirm my sign-up", url) + para("If you didn't ask for this, ignore this email. You won't be added to the list."),
      footer: links(address) }),
    text: `One last step\n\nSomeone, hopefully you, asked to get the weekly Jane Doe digest at this address. To confirm, open:\n${url}\n\nIf you didn't ask for this, ignore this email. You won't be added to the list.\n\n${textFoot(address)}`,
  };
}

export function welcomeEmail(token, address) {
  const off = `${ASK}/unsubscribe?t=${token}`, subject = "Welcome to Daughter-Dads Unite";
  const list = GUIDES.slice(1).map(([t, u]) => `<tr><td style="padding:14px 0;border-top:1px solid #e7e1da"><a href="${SITE}${u}" style="font:600 20px/1.3 ${SERIF};color:#5b2a86;text-decoration:none">${t} &rarr;</a></td></tr>`).join("");
  return {
    subject,
    html: layout({ subject, photo: true, preheader: "Thank you for standing with us. Here's what to expect, and a guide to start with.",
      body: title("Thank you for standing with us") + para("You're now part of a movement of fathers working for a safer, fairer world for our daughters.")
        + para("Once a week, we'll send you one email with Jane Doe case updates, upcoming rallies and practical ways to help.")
        + para(`The most useful thing many dads can do is have a better conversation this week. Here's a good place to begin: <b>${GUIDES[0][0]}</b>.`)
        + button("Read the guide", SITE + GUIDES[0][1])
        + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${list}</table>`,
      footer: `You're getting this because you confirmed your sign-up for the weekly Jane Doe digest.<br><a href="${off}" style="color:#5b2a86">Unsubscribe</a> &nbsp;&middot;&nbsp; ${links(address)}` }),
    text: `Thank you for standing with us\n\nYou're now part of a movement of fathers working for a safer, fairer world for our daughters.\n\nOnce a week, we'll send you one email with Jane Doe case updates, upcoming rallies and practical ways to help.\n\nGood places to begin:\n${GUIDES.map(([t, u]) => `- ${t}: ${SITE}${u}`).join("\n")}\n\nUnsubscribe: ${off}\n\n${textFoot(address)}`,
    headers: { "List-Unsubscribe": `<${off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
