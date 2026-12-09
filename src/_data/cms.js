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
// Every upload by file name, so a picked photo that has since been moved to
// another folder in Assets is still found.
let uploadIndex;
function findUpload(rel) {
  if (fs.existsSync(path.join(UPLOADS, rel))) return rel;
  if (!uploadIndex) {
    uploadIndex = {};
    const walk = (d) => {
      for (const f of fs.readdirSync(path.join(UPLOADS, d), { withFileTypes: true })) {
        const r = d ? `${d}/${f.name}` : f.name;
        if (f.isDirectory()) walk(r);
        else if (!(f.name in uploadIndex)) uploadIndex[f.name] = r;
      }
    };
    walk("");
  }
  return uploadIndex[path.basename(rel)] || rel;
}

async function autoLayout(srcs) {
  const sharp = require("sharp");
  const photos = [];
  for (const src of srcs) {
    let rel = String(src || "").replace(/^\/?images\/uploads\//, "");
    if (!rel) continue;
    rel = findUpload(rel);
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

// --- Sections mirror their Assets folders -----------------------------------
// Each portfolio section and project shows exactly the photos in its own
// folder, src/images/uploads/<slug>/ (Assets → uploads → <slug> in /admin).
// Upload into a folder and the photo joins that gallery; move it to another
// folder and it moves gallery. Photos already in the entry's Photographs list
// keep their order, alt text, caption, width and shape (looked up by file
// name, so a moved photo keeps its alt text). Photos only in the folder come
// after them, in filename order, laid out automatically at their true shape.
// A section with no folder at all keeps using its list as before.
function folderFiles(slug) {
  const dir = path.join(UPLOADS, slug);
  if (!slug || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith(".") && IMG_RE.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
}

async function mirrorFolder(entry, metaByName) {
  const files = folderFiles(entry.slug);
  if (!files) return entry.images || [];
  // An empty folder keeps the list's "photograph to come" placeholders.
  if (!files.length) return (entry.images || []).filter((i) => i && !i.src);
  const list = (entry.images || []).filter((i) => i && i.src);
  const inFolder = new Set(files);
  const base = `/images/uploads/${entry.slug}/`;
  const listed = list
    .filter((i) => inFolder.has(path.basename(i.src)))
    .map((i) => ({ ...i, src: base + path.basename(i.src) }));
  const seen = new Set(listed.map((i) => path.basename(i.src)));
  const extra = await autoLayout(files.filter((f) => !seen.has(f)).map((f) => base + f));
  return [
    ...listed,
    ...extra.map((p) => {
      const m = metaByName[path.basename(p.src)];
      return m ? { ...p, alt: m.alt || p.alt, caption: m.caption || "", pos: m.pos || p.pos } : p;
    }),
  ];
}

// --- Justified rows ----------------------------------------------------------
// Auto-laid-out galleries (Home picks/folder, Portfolio selections) are set in
// rows of equal height, filling the width exactly: every photo whole at its
// true shape, verticals and horizontals the same height within a row, and
// every row about the same height. A row takes photos until their combined
// shape is closest to TARGET (width ÷ row height); panoramas get a row of
// their own. A short last row is not stretched (see `fill`).
const TARGET = 3.1;
function toRows(items) {
  const ratio = (it) => {
    const [a, b] = String(it.ar || "3/2").split("/").map(Number);
    return a > 0 && b > 0 ? a / b : 1.5;
  };
  const rows = [];
  let row = [], sum = 0;
  const flush = () => { if (row.length) rows.push({ items: row, sum }); row = []; sum = 0; };
  for (const it of items) {
    const r = ratio(it);
    if (r >= 2.2) { flush(); rows.push({ items: [{ ...it, r }], sum: r }); continue; }
    // Close the row before this photo if that lands nearer the target.
    if (row.length && Math.abs(TARGET - sum) <= Math.abs(TARGET - (sum + r)) && sum + r > TARGET) flush();
    row.push({ ...it, r });
    sum += r;
    if (sum >= TARGET) flush();
  }
  flush();
  return rows.map((rw, i) => {
    const last = i === rows.length - 1;
    // Unstretched last row: pad with empty space so it keeps a normal height.
    const fill = last && rw.sum < TARGET * 0.75 ? +(TARGET - rw.sum).toFixed(3) : 0;
    const total = rw.sum + fill;
    return {
      fill,
      items: rw.items.map((it) => ({ ...it, r: +it.r.toFixed(4), span: Math.max(3, Math.round((24 * it.r) / total)) })),
    };
  });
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
  const rawGalleries = readFolder("galleries");
  const projects = readFolder("projects");
  // Alt text, captions and focal points by file name, from every list, so a
  // photo moved to another section's folder keeps them.
  const metaByName = {};
  for (const e of [...rawGalleries, ...projects]) {
    for (const i of e.images || []) if (i && i.src) metaByName[path.basename(i.src)] = i;
  }
  for (const pr of projects) {
    if (pr.gated) continue;
    pr.images = await mirrorFolder(pr, metaByName);
    // A cover moved out of the folder falls back to the first photo.
    const names = new Set(pr.images.map((i) => path.basename(i.src)));
    if (folderFiles(pr.slug) && (!pr.cover?.src || !names.has(path.basename(pr.cover.src))) && pr.images[0]) {
      pr.cover = { ...pr.images[0] };
    }
  }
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
  const homeRows = homeGallery.length ? toRows(homeGallery) : null;
  if (!homeGallery.length) homeGallery = home.gallery || [];
  // Portfolio sections: the Portfolio page shows a selection (picked in
  // /admin, else the first PREVIEW_COUNT photos), laid out automatically.
  // The whole list, with its own widths, lives on /portfolio/<slug>/.
  const PREVIEW_COUNT = 9;
  const galleries = [];
  for (const g of rawGalleries) {
    g.images = await mirrorFolder(g, metaByName);
    const all = g.images;
    const known = Object.fromEntries(all.map((i) => [path.basename(i.src), i]));
    // Picked photos that have since moved to another folder drop out.
    const pickedSrcs = (g.selection || [])
      .filter(Boolean)
      .map((s) => known[path.basename(s)]?.src)
      .filter(Boolean);
    const srcs = pickedSrcs.length ? pickedSrcs : all.slice(0, PREVIEW_COUNT).map((i) => i.src);
    let preview = await autoLayout(srcs);
    preview = preview.map((p) => {
      const k = known[path.basename(p.src)];
      return k ? { ...p, alt: k.alt || p.alt, caption: k.caption || "", pos: k.pos || p.pos } : p;
    });
    if (!preview.length) preview = (g.images || []).slice(0, PREVIEW_COUNT);
    const previewRows = preview.some((p) => p.src) ? toRows(preview) : null;
    galleries.push({ ...g, preview, previewRows, hasMore: all.length > preview.length });
  }
  return {
    homeGallery,
    homeRows,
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
