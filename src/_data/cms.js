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
  return {
    // Projects that get their own gallery page at /projects/<slug>/.
    // Gated ones (skin) never do — see CLAUDE.md §13.
    projectPages: projects.filter((p) => !p.gated),
    settings: one("settings"),
    home: one("home"),
    services: one("services"),
    about: one("about"),
    contact: one("contact"),
    skin: one("skin"),
    galleries: readFolder("galleries"),
    projects,
  };
};
