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

module.exports = function () {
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
  return {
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
    galleries: readFolder("galleries"),
    projects,
  };
};
