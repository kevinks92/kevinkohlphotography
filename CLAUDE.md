# Kevin Kohl — photography site: build brief

**For:** Claude Code (or any developer picking this up)
**From:** the design session that produced `design/`
**Date:** 7 December 2026

> **How to use this folder:** drop the whole thing into an empty directory and
> point Claude Code at it. Copying this file to `CLAUDE.md` in the repo root
> makes Claude Code load it automatically on every session in that repo, which
> is worth doing — the non-negotiables in §2 are exactly the things a fresh
> session would otherwise undo.
>
> **Contents:** `BRIEF.md` (this file) · `design/` the six signed-off boards,
> verbatim · `reference/base.css` the reconciled stylesheet ·
> `reference/content-model.yml` a working CMS schema.

---

## 1. What to build

Turn the six design boards in `design/` into a real, deployable website on
**GitHub Pages**, with a **browser-based admin** where Kevin edits text and
uploads photographs into each section without touching code or Git.

The design is finished and signed off. This is a port and a plumbing job, not
a redesign. Read §2 before changing anything visual.

Target repo: `kevinks92/kevinkohlphotography` (GitHub user is **kevinks92**).
Target domain: **kevinkohl.com**, currently on Squarespace — see §12 for the
cutover, and do not let anyone cancel Squarespace before the new site resolves.

---

## 2. Non-negotiables

These came from the client directly, several of them after he rejected an
earlier attempt. Breaking one means redoing the work.

1. **Photographs appear in their true form.** No masking into arches,
   circles, pebbles or blobs. No `border-radius` on an image. No decorative
   cropping. Organic shapes may live on section edges and around the menu —
   never on the picture itself. He is a photographer; the composition is the
   product.
2. **Per-image layout is content, not decoration.** Every photograph has a
   column span (of 24) and an aspect ratio. That varied rhythm *is* the
   design. A uniform grid is a different, worse site. The CMS must expose
   both fields. See `reference/content-model.yml`.
3. **One header, identical on every page.** Full-width `--forest` band, name
   left at 42px, nav right, `Inquire` pill at the end. Only `aria-current`
   and the current item's colour differ between pages. Nav congruency was a
   specific complaint; it is still half-broken in the source (§9).
4. **Fonts are Jost (display) + Karla (body).** Weights: Jost 300/400/500,
   Karla 400/500/600.
5. **No pricing on the home page.** Prices live only on Services, as
   "Sessions from —".
6. **Property & architecture routes to Lacey Wood Photography.** It is shown
   in the portfolio but not booked through this site. Do not add a direct
   booking path for it, and do not publish design-studio or architect rates.
7. **Not juvenile.** The brief he settled on was "a bridge between a Japanese
   zen garden and fun 70s shapes" — calm, earthy, sophisticated, with pops of
   colour. An earlier version read as nursery-like because shapes were large,
   filled and saturated. The fix was thin drawn lines over filled blobs. Keep
   that discipline.
8. **True white under imagery.** `--paper` (`#FFFFFF`) is the ground every
   photograph sits on. `--sand` and `--stone` are for sectioning bands only,
   never behind a photograph.

---

## 3. Stack

```
Eleventy (11ty) → GitHub Actions → GitHub Pages
      ↑
   content/*.yml  ←  Sveltia CMS at /admin  ←  Kevin
      ↑
   src/images/uploads/  (he uploads here; build emits responsive sizes)
```

**Eleventy**, because the design is already hand-written HTML and Nunjucks is
the shortest honest path from it — paste the markup in, replace the repeated
blocks with loops. No framework runtime, no hydration, no client-side
rendering. The output is plain HTML with real `<img>` tags, which is what a
photography portfolio needs for image search and link previews.

**Sveltia CMS**, because it is Git-backed (no database, no monthly fee, no
vendor), has a genuinely good media library, and — the decisive part — can
authenticate **without any server**. See §4.

**GitHub Actions**, not GitHub Pages' built-in Jekyll. Pages' native build is
version-pinned with a restricted plugin set, and a custom Actions workflow
also lifts the 10-builds-per-hour soft limit.

### Considered and rejected

| Option | Why not |
|---|---|
| Astro | More capable than needed; more moving parts for a six-page static site. 11ty ports hand-written HTML with less friction. |
| Native Jekyll on Pages | Pinned versions, limited plugins, Ruby toolchain, and no good image pipeline. |
| Decap CMS | Still maintained, but GitHub sign-in needs a server-side OAuth client. Sveltia does PAT sign-in with none, and reads Decap's config format anyway. |
| Client-side rendering from JSON | Kills image SEO and social previews, and makes the gallery slow. Pre-render instead. |
| Staying on Squarespace | Wouldn't support this design without fighting the template system. |

---

## 4. Authentication — read this before building `/admin`

This is the part most guides get wrong, and it changed recently.

**GitHub has not shipped client-side PKCE for SPAs.** So the usual
"Login with GitHub" OAuth button on a static host still requires a
server-side OAuth client — normally the `sveltia-cms-auth` Cloudflare Worker.
Most tutorials you'll find say to deploy that Worker. It works, but it adds a
Cloudflare account, a Worker, a GitHub OAuth app and two more secrets to a
site that otherwise has zero infrastructure.

**Kevin is the only editor.** So use **personal access token sign-in**, which
works on any backend with no server at all:

```yaml
backend:
  name: github
  repo: kevinks92/<repo>
  branch: main
  auth_methods: [token]
```

He creates a **fine-grained PAT** scoped to that one repository with
*Contents: read and write*, pastes it into `/admin` once, and he's in. Pinning
`auth_methods` to `[token]` also stops the login screen from offering an OAuth
button that would fail.

Two follow-ups worth leaving in a comment in `config.yml`:

- If GitHub ships client-side PKCE, switch to it — it's strictly better.
- If Kevin ever wants a one-click login, or a second editor (a retoucher, an
  assistant), deploy `sveltia-cms-auth` then and set `base_url` to the Worker.

Also add `local_backend: true` so `npx @sveltia/cms-proxy` gives an
unauthenticated local admin during development.

---

## 5. Repo layout

```
.
├── .github/workflows/deploy.yml
├── .eleventy.js
├── package.json
├── CNAME                        # kevinkohl.com
├── content/                     # ← everything Kevin edits
│   ├── settings.yml
│   ├── home.yml
│   ├── services.yml
│   ├── about.yml
│   ├── contact.yml
│   ├── galleries/               # one file per portfolio section
│   │   ├── portraits.yml
│   │   ├── couples-maternity-family.yml
│   │   ├── events.yml
│   │   └── property-architecture.yml
│   └── projects/                # one file per project
│       ├── skin.yml
│       ├── kevin-chronicled.yml
│       ├── trona-pinnacles.yml
│       ├── saline-valley.yml
│       ├── new-zealand.yml
│       └── nature-wildlife.yml
└── src/
    ├── _includes/
    │   ├── base.njk             # <head>, header, footer
    │   ├── header.njk
    │   ├── footer.njk
    │   └── partials/
    │       ├── plate.njk        # one photograph: span + ar + responsive srcset
    │       ├── gallery.njk      # a list of plates in the 24-col grid
    │       └── cta.njk
    ├── css/base.css             # ← copy reference/base.css here verbatim
    ├── images/uploads/          # ← CMS media folder
    ├── admin/
    │   ├── index.html
    │   └── config.yml           # ← from reference/content-model.yml
    ├── index.njk                # Home
    ├── services.njk
    ├── portfolio.njk
    ├── about.njk
    └── contact.njk
```

---

## 6. Content model

`reference/content-model.yml` is a working Sveltia config — use it as the
starting point rather than inventing a schema. The shape in brief:

- **Site settings** — name, eyebrow, email, phone, Instagram, address, form
  endpoint, agency credit line, and two switches (`show_projects`,
  `publish_skin`).
- **Home** — the gallery (ordered list of photographs), three testimonials,
  client / publication / credential lists, the two booking routes, closing CTA.
- **Services** — four booking categories (title, blurb, "from" price,
  what's included, image, buttons), the "How booking works" items, prints
  section.
- **Portfolio sections** — a *folder* collection, so he can add a whole new
  section without a developer. Each has a title, sort order, a short note, and
  its list of photographs.
- **Projects** — a folder collection: title, order, blurb, cover, link, and a
  `gated` flag.
- **About** — heading, bio (markdown), portrait.
- **Contact** — heading, intro, response promise, enquiry subjects.

Every image field carries: `src`, `alt`, `caption`, `span` (4–24), `ar`, and
`pos` (focal point for the crop). `alt` should be required — he'll skip it
otherwise, and it's both an accessibility and an image-search cost.

---

## 7. Page-by-page port notes

The boards are **Claude Design canvas files**. Before porting each one:

- Strip the canvas wrapper: `<script src="./support.js">`, `<x-dc>`, the
  `<helmet>` element, and the trailing `<script type="text/x-dc">` /
  `DCLogic` block. None of it ships.
- The real page is the `<div style="width:100%;overflow-x:hidden">` inside
  `<x-dc>`. The CSS is inside `<helmet><style>` — already consolidated for
  you in `reference/base.css`.
- Rewrite links: `Main.dc.html` → `/`, `Services.dc.html` → `/services/`,
  `Portfolio.dc.html` → `/portfolio/`, `About.dc.html` → `/about/`,
  `Contact.dc.html` → `/contact/`.
- Every `<div class="plate p-*" style="--ar:X">` is an **image placeholder**.
  It becomes a real `<picture>`/`<img>` via the `plate.njk` partial. The
  `p-*` gradient classes and the `--ar` value are the placeholder's; `--ar`
  carries real layout intent and moves into content, the gradients are deleted.
- Most inline styles should stay inline on first port — they're load-bearing
  and the design is signed off. Promote to classes only where a rule repeats
  across all pages (the nav links are the obvious one).

### `home.html` → `src/index.njk`
Header → eyebrow line → an 18-image gallery in varied spans and ratios →
"See the full portfolio" → `--moss` band with three quotes and the
clients/publications/credentials row → `--sand` two-route booking section
(Direct / Represented) → "Books are open." CTA → `--ink` footer with
`border-radius:150px 150px 0 0`.

The gallery grid uses the **tighter 16px gap** — apply `.g24.tight`.

### `services.html` → `src/services.njk`
H1 "Four kinds of booking, and where each one starts." Then four `.cat`
articles: Portraits (from $595), Couples/Maternity & Family (from $545),
Events (from $695), Property & Architecture (no price — Lacey Wood routing,
single "Book through Lacey Wood" button). Then the `--moss` "How booking
actually works" band (quote / holding the date / moving the date / travel /
what you get and what I keep / business use), the prints section, CTA, footer.

### `portfolio.html` → `src/portfolio.njk`
H1, then four client sections, each a `.sec-head` plus a grid. Then a
`--water` band titled "Work made for its own sake." holding the project rows
(`.proj`): skin, Kevin Chronicled, Trona Pinnacles, Saline Valley,
New Zealand, Nature & Wildlife.

### `about.html` → `src/about.njk`
Deliberately simple and must stay that way: bio left (`span 11`), portrait
right (`14 / span 11`, `--ar:4/5`). H1 "Alaska for twenty-one years.
California for ten." Four short paragraphs. It has its own condensed footer —
unify it with the main footer during the port.

### `contact.html` → `src/contact.njk`
**The least finished board.** It still carries v1 markup with the new header
grafted on: zero `var()` usage, 39 literal hex values, an inline 76px `h1`
instead of `.d0`, and two footer colours (`#121210`, `#8E8B81`) that aren't in
the palette at all. Normalise it to tokens and the type scale as you port it.

### `skin.html`
**Do not publish without an explicit decision from Kevin.** See §13.
Port it behind the `publish_skin` flag, default off. It also still has the old
dark palette, no focus indicators, a consent sentence at 3.92:1 contrast
(below the 4.5:1 minimum), and a "View the series" button that loops back to
itself.

### Not to be ported
`design/canvas.json` lists `Service.dc.html` and `Personal.dc.html` as
superseded. They are not in this package. Ignore any reference to them.

---

## 8. Defects in the source to fix while porting

Known and deliberate — fix these rather than faithfully reproducing them:

1. **Dead CSS.** `.nav-pod` (the rejected pill nav) and `.wave` (the removed
   136px waveform divider) are still defined in three boards and used in
   none. Already removed from `reference/base.css`; don't restore them.
2. **`.proj` disagrees with its own markup.** The stylesheet says a 260px
   first column; every actual project row inlines 240px. 240 wins.
3. **Contact and Skin aren't tokenised.** Zero `var()` between them (§7).
4. **Grid span syntax.** Always `grid-column:<start> / span <n>`. Never
   `grid-column:span <n>` with a separate `grid-column-start` — that sets the
   end to `auto` and collapses the span to a single column. This bug already
   shipped once and rendered nine blocks one word per line.
5. **The `.on-dark` specificity trap.** `.on-dark a` is (0,1,1) and outranks
   a bare button class at (0,1,0). That once made a button label
   ochre-on-ochre and invisible. `base.css` carries three explicit overrides
   for it — keep them.
6. **Ochre contrast.** Solid `--ochre` (`#BCA062`) is **fills only**, behind
   dark text — it hits only 3.26:1 as text on `--moss`. Use `--ochre-light`
   (`#E0D8BE`) for text on dark grounds.
7. **Placeholder content.** Several strings are still bracketed placeholders:
   three client quotes, four client names, three publications,
   `[booking@yourdomain.com]`, `[your business line]`, `[street address]`,
   `[zip]`. They must become CMS fields, and Kevin needs to fill them.

---

## 9. CSS drift — how conflicts were resolved

Each board carried its own copy of the stylesheet and they diverged. The
disputes and the rulings, all applied in `reference/base.css`:

| Rule | Home | Services / Portfolio / About | Ruling |
|---|---|---|---|
| `.wrap` | `1360px / 48px` | `1300px / 56px` | **1360 / 48** |
| `.g24` gap | `16px` | `24px` | **24px**, with `.g24.tight` at 16px for photo grids |
| `body` line-height | 1.7 | 1.75 (About) | **1.7** |
| `.d1` line-height | 1.12 | 1.14 (About) | **1.12** |
| `.d2` line-height | 1.16 | 1.18 (About) | **1.16** |
| `.lead` line-height | 1.65 | 1.7 (About) | **1.65** |
| `.small` line-height | 1.6 | 1.65 (About) | **1.6** |
| `.pr` animation | 460ms, entry 4–40%, 14px | 500ms, entry 5–42%, 16px | **460ms / 4–40% / 14px** |
| `.d0`, `.d4`, `.cat`, `.sec-head` | absent | defined on one page each | folded into the single stylesheet |

The `.wrap` one matters most: because the header uses `.wrap`, the header's
content width currently *shifts between pages*. That is the nav congruency
complaint, still partly unfixed. One `.wrap` resolves it.

---

## 10. Image pipeline

This is the single highest-value thing to get right, and the main thing a
static host doesn't give you for free.

Use `@11ty/eleventy-img` in a `plate.njk` shortcode:

- Kevin uploads one web-ready JPEG per photograph.
- The build emits AVIF + WebP + JPEG at roughly 480 / 800 / 1200 / 1800 /
  2400px, writes a correct `srcset` and `sizes` from the image's `span`, sets
  `width`/`height` to prevent layout shift, `loading="lazy"` +
  `decoding="async"` on everything below the first screen, and eager on the
  first two.
- `object-position` comes from the `pos` field so he can fix a bad crop
  without re-exporting.

Cache the derivatives (`eleventy-img` does this by default) and commit the
cache, or every Actions run reprocesses the whole library and the build
creeps toward the 10-minute deployment timeout.

**Tell Kevin explicitly:** export at a long edge of about 2560px at quality
80, not full resolution, and never RAWs. Two reasons. The published site must
stay under 1 GB and the source repo has a 1 GB recommended limit. And Git
keeps every version of every file forever — a 40 MB photo swapped three times
is 120 MB in history permanently, and `git filter-repo` is the only way back.

---

## 11. The form problem

A static site cannot process a form submission, and the `Inquire` button is
his entire lead capture. Options, best first:

1. **Formspree or Basin** — point the form's `action` at their endpoint. Free
   tiers cover a photographer's volume. This is the `form_endpoint` setting
   in the content model; leave it empty and the form degrades to a `mailto:`
   link.
2. **Tally or a Google Form** embedded — ugly against this design, but free
   and reliable.
3. **`mailto:` only** — don't. It loses leads on any device without a
   configured mail client.

Whichever he picks, add a honeypot field and a success state that doesn't
navigate away from the site. Note also that GitHub's own guidance says Pages
sites shouldn't be used for sensitive transactions such as sending passwords
or card numbers — so no payment fields here. Print sales stay on Pic-Time.

---

## 12. Deploy and cutover

1. Kevin creates an empty repo under `kevinks92`. Public is fine *if* §13 is
   resolved; Pages on a private repo needs a paid plan and the published site
   is still public either way.
2. Push the built project. Actions workflow: checkout → setup-node → `npm ci`
   → `npx @11ty/eleventy` → `actions/upload-pages-artifact` →
   `actions/deploy-pages`. Permissions `pages: write`, `id-token: write`.
3. Settings → Pages → Source: **GitHub Actions**.
4. Verify on `kevinks92.github.io/<repo>` first.
5. Add `CNAME` with `kevinkohl.com`. Point DNS: four `A` records for the
   apex at GitHub's Pages IPs plus a `www` `CNAME`, or `ALIAS`/`ANAME` if the
   registrar supports it. Then tick **Enforce HTTPS** once the certificate
   issues.
6. **Only then** touch Squarespace. Keep it live until the new site resolves
   over HTTPS on the real domain. If the domain is *registered* through
   Squarespace, transfer it out before cancelling, or he'll lose it.
7. Add redirects for any Squarespace URLs with inbound links, and submit a
   new sitemap to Search Console.

Platform limits that actually bear on this site: 1 GB published site and 1 GB
recommended repo size, 100 GB/month soft bandwidth limit, 10-minute
deployment timeout. The 10-builds-per-hour soft limit doesn't apply to custom
Actions workflows. Also worth knowing: GitHub's terms say Pages isn't to be
used primarily to run an online business or e-commerce — a portfolio and
marketing site is squarely fine, a checkout would not be.

---

## 13. Decisions still open — need Kevin, not a developer

**The skin problem.** This one needs a straight answer before anything ships.

`skin` is his outdoor nude/near-nude series. On GitHub Pages:

- A client-side consent gate is **decoration, not access control**. The image
  files sit at ordinary URLs and anyone can request them directly.
- A Pages site is **publicly accessible on the internet**, even when built
  from a private repo. Only Enterprise Cloud organisations can publish
  privately with access control.
- Anything committed to a public repo is in **Git history permanently** and
  trivially downloadable, including versions he later deletes.

His own standing rule for this work is that the files never leave his machine
and go to no third-party service. Publishing them to a public static host is
in tension with that rule, and the gate doesn't resolve it.

Three honest options:
- **(a) Leave skin off the site.** Mention the series by name in Projects
  with no images, available on request. *Recommended.*
- **(b) Publish only non-explicit selects** — frames he'd be content to see
  circulate with no gate at all, because effectively there is none.
- **(c) Host the series on a platform with real authentication** and link out.

Build it behind `publish_skin: false` and let him choose.

**Also still open:**
- Which form provider (§11).
- The couples/family entry price: hold at $545, or drop to ~$475 if viewings
  and wall-art sales go ahead. This is flagged *Unresolved* in his separate
  business-decisions document and blocks the Services copy.
- Whether architectural commissions stay available directly at all, or route
  entirely to the agency.
- Confirmation from Lacey Wood Photography that the agreement permits
  portfolio use and naming them publicly on the site.
- A **Testimonials** page and an **FAQ** page were both recommended after
  reviewing the photographers he admires. Neither is designed yet.
- Real content for every bracketed placeholder in §8.7.

---

## 14. Do not

- Redesign. Do not "improve" the palette, swap the fonts, or restore the
  waveforms or the pill nav.
- Round, mask or crop photographs into shapes.
- Add a cookie banner, a chat widget, a popup, or an analytics script he
  didn't ask for.
- Put prices on the home page.
- Add a direct booking path for property & architecture.
- Deploy a Cloudflare Worker for auth unless PAT sign-in has actually proved
  inadequate (§4).
- Commit full-resolution files or RAWs.
- Publish `skin` before §13 is answered.
- Let Squarespace lapse before the new site is verified on the live domain.

---

## 15. Build order

1. Scaffold 11ty + the workflow; deploy an empty page to Pages and confirm it
   serves. Get the pipeline working before any content exists.
2. `base.njk` + header + footer, from `reference/base.css`. Confirm the header
   is pixel-identical across five stub pages.
3. The `plate.njk` image shortcode with `eleventy-img`. This is the load-bearing
   piece — do it before the pages that depend on it.
4. Home, then Portfolio, then Services, then About, then Contact.
5. `/admin` + `config.yml`; verify a PAT sign-in, a text edit and a photo
   upload all round-trip.
6. Mobile pass. **The boards were never designed below 1400px** — the
   responsive behaviour is genuinely undesigned, not merely unimplemented.
   Expect to make real decisions: the 24-column grid wants to collapse to 12
   then 6, the 42px wordmark and the nav need a small-screen arrangement, and
   `--ar:21/9` panoramas get unusably short on a phone.
7. Accessibility pass: contrast, visible focus on every interactive element,
   44px targets, alt text on every image, one `h1` per page.
