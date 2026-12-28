# Daughter Dads Unite

Website for [daughterdadsunite.org](https://daughterdadsunite.org): premium cause apparel, 50% of profits to RAINN.

## Live site (since Dec 18, 2026)
The cause site (I Am Jane Doe news, blog, rallies, support, about) is live at the repo root.
The old store pages (shop, product pages, drops, FAQ, how it works, partner, terms, thank you)
now redirect to their closest new page, and the old `/preview/` links redirect to the live pages.
Forms (newsletter, rally submission, group orders) go to the `ddu-ask` Worker
(`ask-worker/src/forms.js`), which saves them and emails the owner. It needs the
secret `ALERT_TO` (a verified Email Routing address). Digest subscribers can also get a confirm email and then a welcome email
(`ask-worker/src/emails.js`). Both are on while `POSTAL_ADDRESS` is set in `ask-worker/wrangler.toml` (empty = off), and need
[Workers Paid](https://developers.cloudflare.com/email-service/platform/pricing/) with the domain onboarded for Email Sending. Mail to hello@daughterdadsunite.org is forwarded by Cloudflare Email Routing.
**Weekly digest** (`ask-worker/src/digest.js`): every Monday the owner gets a draft built only from `jane-doe.html`, `events.html` and
`blog.html` (page patterns: `ask-worker/build-digest.mjs`). It goes to subscribers only after the owner presses Send. Get a draft any
time at https://ask.daughterdadsunite.org/digest/new. Sending uses [Resend](https://resend.com/docs) and needs the secret `RESEND_API_KEY`.
The old store is still saved on the `full-site-backup` branch.

## How it fits together
- **Site** (repo root): static HTML/CSS on GitHub Pages, DNS on Cloudflare.
- **Checkout API** (`worker/`): a Cloudflare Worker at `api.daughterdadsunite.org`.
  Product pages load live sizes/colours/prices from Printful, customers pay on Stripe Checkout,
  and the Stripe webhook creates the order in Printful, which prints and ships it.
- If the API isn't configured or is down, product pages automatically show **Buy on Amazon** instead.

## Settings
See `worker/wrangler.toml` for the variables and the four secrets
(`PRINTFUL_TOKEN`, `PRINTFUL_STORE_ID`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`).
Check status any time at https://api.daughterdadsunite.org/health

## Adding a product
1. Create it in the Printful API store and note its sync product ID.
2. Add `"slug":{"sync_product_id":ID}` to `PRODUCTS` in `worker/wrangler.toml`.
3. Add a matching product page entry in the site (same slug).

## Apparel hidden (since Dec 22, 2026)
On the owner's request, the I Am Jane Doe apparel (tee, cap, hoodie Amazon cards and the group-order form on
`support.html`, the "Wear it" card on the home page, the "Wear the cause" and "Group orders" footer links, and the
"merch profits to RAINN" lines on the Jane Doe and About pages) is hidden until further instructions.
The full apparel version is saved on the `apparel-backup` branch; to bring it back, revert the pull request
"Hide the I Am Jane Doe apparel".
