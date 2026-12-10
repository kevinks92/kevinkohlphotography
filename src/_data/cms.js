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

// --- Automatic layout --------------------------------------------------------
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

// --- Section and project galleries ------------------------------------------
// What /admin shows is what the site shows: a section's or project's gallery
// is exactly its "All photos, in order" list (`photos`, the arranger), in
// that order. A photo removed there stays in Assets and can be added back.
// Alt text, captions and focal points come from the optional Photo details
// list (by file name). With no photos picked yet, the old "photograph to
// come" placeholders in Photo details still show.
async function buildGallery(entry, metaByName) {
  const picks = (entry.photos || []).filter(Boolean);
  if (!picks.length) return (entry.images || []).filter((i) => i && !i.src);
  const laid = await autoLayout(picks);
  return laid.map((p) => {
    const m = metaByName[path.basename(p.src)];
    return m ? { ...p, alt: m.alt || p.alt, caption: m.caption || "", pos: m.pos || p.pos } : p;
  });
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

module.exports = async function () {
  const one = (name) => {
    const f = path.join(ROOT, `${name}.yml`);
    return fs.existsSync(f) ? readYaml(f) : {};
  };
  const rawGalleries = readFolder("galleries");
  // A project switched off in /admin (Show on the site) is left out entirely.
  const projects = readFolder("projects").filter((p) => p.show !== false);
  // Alt text, captions and focal points by file name, from every list, so a
  // photo moved to another section's folder keeps them.
  const metaByName = {};
  for (const e of [...rawGalleries, ...projects]) {
    for (const i of e.images || []) if (i && i.src) metaByName[path.basename(i.src)] = i;
  }
  const settings = one("settings");
  for (const pr of projects) {
    // A gated project (skin) only gets its photos once Kevin turns on
    // Site settings → "Publish the skin page". See CLAUDE.md §13.
    if (pr.gated && !settings.publish_skin) continue;
    pr.images = await buildGallery(pr, metaByName);
    pr.rows = pr.images.some((i) => i.src) ? toRows(pr.images) : null;
    // No cover picked (or its file is gone): use the first photo.
    const coverOk = pr.cover?.src && fs.existsSync(path.join(UPLOADS, findUpload(String(pr.cover.src).replace(/^\/?images\/uploads\//, ""))));
    if (!coverOk && pr.images[0] && pr.images[0].src) pr.cover = { ...pr.images[0] };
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
  // Home gallery: the photos picked in /admin (Home page → Home photos), in
  // that order, laid out automatically in justified rows.
  const homeGallery = await autoLayout(home.home_photos || []);
  const homeRows = homeGallery.length ? toRows(homeGallery) : null;
  // Portfolio sections: the Portfolio page shows a selection (picked in
  // /admin, else the first PREVIEW_COUNT photos), laid out automatically.
  // The whole list, with its own widths, lives on /portfolio/<slug>/.
  const PREVIEW_COUNT = 9;
  const galleries = [];
  // A section switched off in /admin (Show on the site) is left out entirely.
  for (const g of rawGalleries.filter((x) => x.show !== false)) {
    g.images = await buildGallery(g, metaByName);
    g.rows = g.images.some((i) => i.src) ? toRows(g.images) : null;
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
    // A gated one (skin) only does while "Publish the skin page" is on, and
    // is reached through its gate page, never previewed on the Portfolio.
    projectPages: [
      ...projects.filter((p) => !p.gated),
      ...projects.filter((p) => p.gated && settings.publish_skin),
    ],
    settings,
    home,
    homeQuotes: picked.length ? picked : home.quotes || [],
    testimonials,
    services: (() => {
      const sv = one("services");
      // Booking categories switched off in /admin are left out.
      if (Array.isArray(sv.categories)) sv.categories = sv.categories.filter((c) => c && c.show !== false);
      return sv;
    })(),
    about: one("about"),
    portfolio: one("portfolio"),
    testimonialsPage: one("testimonials-page"),
    contact: one("contact"),
    skin: one("skin"),
    galleries,
    projects,
  };
};
