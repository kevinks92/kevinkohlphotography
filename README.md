# kevinkohl.com

Eleventy site, edited through Sveltia CMS at `/admin`, deployed to GitHub
Pages by GitHub Actions on every push to `main`. The build brief is
`CLAUDE.md` — read §2 (non-negotiables) before changing anything visual.

## Editing the site (Kevin)

1. **One-time:** create a fine-grained personal access token at
   GitHub → Settings → Developer settings → Fine-grained tokens → *Generate new token*.
   - Repository access: *Only select repositories* → this repo.
   - Permissions → Repository → **Contents: Read and write**.
   - Pick an expiry you'll remember (it can be renewed).
2. Go to `https://kevinkohl.com/admin/` (or the github.io address before the
   domain moves), choose *Sign in with Access Token*, paste it.
3. Edit, upload, **Save**. Each save commits to `main`; the site rebuilds and
   is live in about a minute (watch the *Actions* tab).

**Photographs:** export one JPEG per picture, long edge about **2560px,
quality 80**. Never full-resolution files or RAWs — Git keeps every version of
every file forever, and the repo should stay well under 1 GB. The build makes
AVIF/WebP/JPEG at 480–2400px from that one file.

Every photo has a **Width** (out of 24 columns) and a **Shape**. Those two
numbers are the layout — vary them. Widths in a row should add to 24.
**Crop from** nudges the framing (e.g. `50% 30%` keeps more of the top).
Always fill **Alt text**.

## Still to fill in

Anything in `[square brackets]` on the site is a placeholder: client quotes,
client and publication names, booking email, business line, street address,
zip, the Contact availability line, the About caption year. Also:

- **Form provider** — Web3Forms. Paste the access key into Site settings →
  *Web3Forms access key*. Both the Contact and Testimonials forms use it.
  Until it is set the forms open the visitor's email app, which loses leads.
- **Lacey Wood booking link** — Site settings.
- **Instagram URL** — Site settings.

## Developing

```sh
npm ci
npm start            # http://localhost:8080, rebuilds on save
```

Local CMS: with `npm start` running, open `http://localhost:8080/admin/` in
Chrome or Edge and choose *Work with Local Repository* — it edits this
checkout directly, no token needed.

Layout: `content/` is everything the CMS writes; `src/` is templates, CSS and
uploads; `src/css/base.css` is the reference stylesheet verbatim plus a
clearly marked additions section at the bottom. `docs/design/` holds the
signed-off boards for reference (not published).

## First deploy

1. The repo is `kevinks92/kevinkohlphotography`. If it is ever renamed, change
   `backend.repo` in `src/admin/config.yml` to match.
2. Settings → Pages → Source: **GitHub Actions**.
3. The *Deploy to GitHub Pages* workflow runs; the site appears at
   `https://kevinks92.github.io/kevinkohlphotography/`. Check it there first.

## Moving kevinkohl.com off Squarespace

Do not cancel Squarespace until the new site works on the real domain.

1. Settings → Pages → Custom domain: `kevinkohl.com`, save.
2. At the DNS host: four `A` records for the apex → `185.199.108.153`,
   `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (check GitHub's
   current list in their Pages docs), and `www` `CNAME` → `kevinks92.github.io`.
3. When the certificate issues, tick **Enforce HTTPS**.
4. If the domain is *registered* at Squarespace, transfer it out before
   cancelling, or it goes with the account.
5. Submit `https://kevinkohl.com/sitemap.xml` in Google Search Console.

## The skin series

Off by default (Site settings → *Publish the skin page*). While off, skin is
named in Projects with no images and an "ask to see it" button. Turning it on
publishes a gate page — but on GitHub Pages a gate is not access control: any
image on the site, and anything ever committed to a public repo, can be
downloaded by anyone. See `CLAUDE.md` §13 before changing this.
