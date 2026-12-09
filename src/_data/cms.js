// Reads everything Kevin edits (content/*.yml, written by the CMS) into one
// `content` object for the templates.
const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");

const ROOT = path.join(__dirname, "..", "..", "content");

function readYaml(file) {
  return yaml.load(fs.readFileSync(file, "utf8")) || {};
}

function readFolder(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => ({ slug: f.replace(/\.ya?ml$/, ""), ...readYaml(path.join(full, f)) }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(a.title).localeCompare(String(b.title)));
}

// --- Home gallery from a folder ---------------------------------------------
// Every photo in src/images/uploads/home/ (Assets → uploads → home in
// /admin) becomes the home gallery, in filename order. Layout is automatic:
// photos are grouped into rows of 1–3 and each gets a width proportional to
// its own shape, so every photo shows whole, at its true aspect ratio.
const HOME_DIR = path.join(__dirname, "..", "images", "uploads", "home");
const IMG_RE = /\.(jpe?g|png|webp|avif|tiff?)$/i;

function humanise(file) {
  const base = file.replace(/\.[^.]+$/, "").replace(/^\d+[-_ .]*/, "").replace(/[-_]+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "Photograph";
}

function spansFor(ratios) {
  const total = ratios.reduce((a, b) => a + b, 0);
  const spans = ratios.map((r) => Math.max(4, Math.round((24 * r) / total)));
  let diff = 24 - spans.reduce((a, b) => a + b, 0);
  while (diff !== 0) {
    const i = spans.indexOf(diff > 0 ? Math.min(...spans) : Math.max(...spans));
    spans[i] += diff > 0 ? 1 : -1;
    diff += diff > 0 ? -1 : 1;
  }
  return spans;
}

const UPLOADS = path.join(__dirname, "..", "images", "uploads");

// Lay out a list of uploaded photos (public paths like /images/uploads/x.jpg)
// automatically: rows of 1–3, each photo's width proportional to its own
// shape, so every one shows whole at its true aspect ratio.
async function autoLayout(srcs) {
  const sharp = require("sharp");
  const photos = [];
  for (const src of srcs) {
    const rel = String(src || "").replace(/^\/?images\/uploads\//, "");
    if (!rel) continue;
    try {
      const m = await sharp(path.join(UPLOADS, rel)).metadata();
      // EXIF orientations 5–8 are rotated 90°: swap width and height.
      const rot = m.orientation >= 5 && m.orientation <= 8;
      const w = rot ? m.height : m.width;
      const h = rot ? m.width : m.height;
      photos.push({ src: `/images/uploads/${rel}`, alt: humanise(path.basename(rel)), w, h, r: w / h });
    } catch (e) {
      console.warn(`[home gallery] skipped ${src}: ${e.message}`);
    }
  }
  const rows = [];
  let row = [];
  const flush = () => { if (row.length) rows.push(row); row = []; };
  for (const p of photos) {
    if (p.r >= 2) { flush(); rows.push([p]); continue; }
    row.push(p);
    const width = row.reduce((a, x) => a + x.r, 0);
    if (row.length === 3 || width >= 2.4) flush();
  }
  flush();
  // A lone non-panorama photo would fill a whole row and look huge:
  // join it to a neighbouring row that has room, else keep it narrower.
  const isPano = (r) => r.length === 1 && r[0].r >= 2;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length !== 1 || isPano(rows[i])) continue;
    const prev = rows[i - 1], next = rows[i + 1];
    if (prev && !isPano(prev) && prev.length < 3) { prev.push(...rows[i]); rows.splice(i--, 1); }
    else if (next && !isPano(next) && next.length < 3) { next.unshift(...rows[i]); rows.splice(i--, 1); }
  }
  const out = [];
  for (const r of rows) {
    const spans = r.length === 1
      ? [r[0].r >= 2 ? 24 : r[0].r >= 1 ? 16 : 10]
      : spansFor(r.map((p) => p.r));
    r.forEach((p, i) => out.push({ src: p.src, alt: p.alt, caption: "", span: spans[i], ar: `${p.w}/${p.h}`, pos: "50% 50%" }));
  }
  return out;
}

function homeFolderFiles() {
  if (!fs.existsSync(HOME_DIR)) return [];
  return fs
    .readdirSync(HOME_DIR)
    .filter((f) => !f.startsWith(".") && IMG_RE.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .map((f) => `/images/uploads/home/${f}`);
}

module.exports = async function () {
  const one = (name) => {
    const f = path.join(ROOT, `${name}.yml`);
    return fs.existsSync(f) ? readYaml(f) : {};
  };
  const projects = readFolder("projects");
  // Only testimonials Kevin has switched to Approved are ever published.
  const testimonials = readFolder("testimonials")
    .filter((t) => t.approved === true)
    .map((t) => ({ ...t, date: t.date instanceof Date ? t.date.toISOString().slice(0, 10) : String(t.date || "") }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const home = one("home");
  const bySlug = Object.fromEntries(testimonials.map((t) => [t.slug, t]));
  // Home "In their words": the (approved) testimonials picked in /admin, in
  // the order picked. Until any are picked, the older inline quotes show.
  const picked = (home.featured_testimonials || []).map((s) => bySlug[s]).filter(Boolean).slice(0, 3);
  // Home gallery, three ways (Home page → Gallery source in /admin):
  //  picked: photos chosen from anything already uploaded, auto layout
  //  folder: everything in uploads/home, filename order, auto layout
  //  list:   the hand-built list with per-photo width and shape
  const source = home.gallery_source || "picked";
  let homeGallery = [];
  if (source === "picked") homeGallery = await autoLayout(home.home_photos || []);
  else if (source === "folder") homeGallery = await autoLayout(homeFolderFiles());
  if (!homeGallery.length) homeGallery = home.gallery || [];
  // Portfolio sections: the Portfolio page shows a selection (picked in
  // /admin, else the first PREVIEW_COUNT photos), laid out automatically.
  // The whole list, with its own widths, lives on /portfolio/<slug>/.
  const PREVIEW_COUNT = 9;
  const galleries = [];
  for (const g of readFolder("galleries")) {
    const all = (g.images || []).filter((i) => i && i.src);
    const known = Object.fromEntries(all.map((i) => [i.src, i]));
    const pickedSrcs = (g.selection || []).filter(Boolean);
    const srcs = pickedSrcs.length ? pickedSrcs : all.slice(0, PREVIEW_COUNT).map((i) => i.src);
    let preview = await autoLayout(srcs);
    preview = preview.map((p) => {
      const k = known[p.src];
      return k ? { ...p, alt: k.alt || p.alt, caption: k.caption || "", pos: k.pos || p.pos } : p;
    });
    if (!preview.length) preview = (g.images || []).slice(0, PREVIEW_COUNT);
    galleries.push({ ...g, preview, hasMore: all.length > preview.length });
  }
  return {
    homeGallery,
    // Projects that get their own gallery page at /projects/<slug>/.
    // Gated ones (skin) never do — see CLAUDE.md §13.
    projectPages: projects.filter((p) => !p.gated),
    settings: one("settings"),
    home,
    homeQuotes: picked.length ? picked : home.quotes || [],
    testimonials,
    services: one("services"),
    about: one("about"),
    portfolio: one("portfolio"),
    testimonialsPage: one("testimonials-page"),
    contact: one("contact"),
    skin: one("skin"),
    galleries,
    projects,
  };
};
