// Eleventy config for kevinkohl.com. See CLAUDE.md (the build brief) before
// changing anything visual.
const path = require("node:path");
const fs = require("node:fs");
const yaml = require("js-yaml");
const markdownIt = require("markdown-it");
const { default: Image, generateHTML } = require("@11ty/eleventy-img");
const { HtmlBasePlugin } = require("@11ty/eleventy");

const md = markdownIt({ html: false, linkify: false, typographer: false });

// Image derivatives. The build emits AVIF + JPEG (WebP dropped to keep the
// published site under the 1 GB Pages limit; every current browser takes AVIF) at these widths
// (never wider than the upload itself). Output goes straight into _site/img,
// which the deploy workflow caches between runs so unchanged photos are not
// reprocessed on every build.
const WIDTHS = [480, 800, 1200, 1800, 2400];
const FORMATS = ["avif", "jpeg"];
const UPLOADS_PUBLIC = "/images/uploads/";

// The content area is 1360px wide minus 48px padding each side = 1264px.
// `sizes` mirrors the responsive rules in base.css (Additions section):
//   > 1100px  : 24 columns, image is span/24 of the content width
//   701–1100px: small spans become half width, wide spans full width
//   ≤ 700px   : everything is full width, except justified rows that stay
//               side by side on phones (home + portfolio): span/24 of it
function sizesFor(span, rowOnPhone) {
  const s = Math.max(1, Math.min(24, Number(span) || 24));
  const desk = `calc(min(100vw - 96px, 1264px) * ${s} / 24)`;
  const tab = s >= 14 ? "calc(100vw - 64px)" : "calc((100vw - 80px) / 2)";
  const phone = rowOnPhone ? `calc((100vw - 40px) * ${s} / 24)` : "calc(100vw - 40px)";
  return `(min-width: 1101px) ${desk}, (min-width: 701px) ${tab}, ${phone}`;
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Normalise "3/2", "16/10", "1" into a CSS aspect-ratio value.
function arValue(ar) {
  const v = String(ar || "3/2").trim();
  return /^[0-9.]+(\s*\/\s*[0-9.]+)?$/.test(v) ? v.replace(/\s+/g, "") : "3/2";
}

module.exports = function (eleventyConfig) {
  // Rewrites every root-relative URL (links, src, srcset) for the path
  // prefix, so the same build works at kevinks92.github.io/<repo>/ and at
  // kevinkohl.com/. The deploy workflow sets ELEVENTY_PATH_PREFIX.
  eleventyConfig.addPlugin(HtmlBasePlugin);

  // Content lives outside src/ so the CMS has one obvious place to write.
  eleventyConfig.addWatchTarget("./content/");

  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  eleventyConfig.addPassthroughCopy({ "src/js": "js" });
  eleventyConfig.addPassthroughCopy({ "src/admin/config.yml": "admin/config.yml" });
  eleventyConfig.addPassthroughCopy({ "src/admin/arranger.js": "admin/arranger.js" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.svg": "favicon.svg" });
  eleventyConfig.addPassthroughCopy("CNAME");
  // Originals are NOT copied to the site; only the derivatives are published.
  // (The CMS still shows thumbnails from the repo itself.)

  // Cache-busting: a new value on every build, so browsers fetch the new
  // CSS/JS right after a deploy instead of a copy cached for ~10 minutes.
  const BUILD = Date.now().toString(36);
  eleventyConfig.addGlobalData("build", BUILD);

  eleventyConfig.addFilter("md", (s) => md.render(String(s || "")));
  eleventyConfig.addFilter("mdInline", (s) => md.renderInline(String(s || "")));
  // Multi-line text from /admin: keep the line breaks Kevin types.
  eleventyConfig.addFilter("lines", (s) =>
    String(s || "").trim()
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/\r?\n/g, "<br>"));
  eleventyConfig.addFilter("sortByOrder", (arr) =>
    [...(arr || [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(a.title).localeCompare(String(b.title)))
  );
  eleventyConfig.addFilter("isExternal", (href) => /^(https?:|mailto:|tel:)/.test(String(href || "")));
  eleventyConfig.addFilter("telHref", (s) => "tel:" + String(s || "").replace(/[^0-9+]/g, ""));
  eleventyConfig.addFilter("year", () => new Date().getFullYear());

  // {% shareImage img, fallbackAlt %} -> og:image tags for a 1200px JPEG.
  // Link previews (iMessage, Slack, Facebook) need a full URL, so this adds
  // the site's origin: kevinks92.github.io/<repo> while the site lives
  // there, kevinkohl.com once the custom domain is on (path prefix "/").
  eleventyConfig.addAsyncShortcode("shareImage", async function (img, fallbackAlt = "") {
    const src = img && img.src;
    if (!src) return "";
    const rel = src.startsWith(UPLOADS_PUBLIC) ? src.slice(UPLOADS_PUBLIC.length) : path.basename(src);
    const file = path.join("src/images/uploads", rel);
    if (!fs.existsSync(file)) return "";
    const meta = await Image(file, {
      widths: [1200],
      formats: ["jpeg"],
      outputDir: "_site/img/",
      urlPath: "/img/",
      sharpJpegOptions: { quality: 82, progressive: true, mozjpeg: true },
      filenameFormat: (id, srcPath, width, format) =>
        `share-${path.basename(srcPath, path.extname(srcPath)).replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()}-${id}-${width}.${format}`,
    });
    const j = meta.jpeg[meta.jpeg.length - 1];
    const prefix = (process.env.ELEVENTY_PATH_PREFIX || "/").replace(/\/+$/, "");
    const owner = process.env.GITHUB_REPOSITORY_OWNER || "kevinks92";
    const origin = prefix ? `https://${owner}.github.io${prefix}` : "https://kevinkohl.com";
    const alt = img.alt && img.alt !== "Photograph to come" ? img.alt : fallbackAlt;
    return [
      `<meta property="og:image" content="${esc(origin + j.url)}">`,
      `<meta property="og:image:width" content="${j.width}">`,
      `<meta property="og:image:height" content="${j.height}">`,
      `<meta property="og:image:alt" content="${esc(alt)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
    ].join("\n");
  });

  // {% plate img, { eager: true, cls: "pr" } %}
  // One photograph in its true form: a .plate wrapper carrying the aspect
  // ratio, a <picture> with responsive sources, object-position from `pos`.
  // No radius, no masks. An entry with no `src` yet renders the neutral
  // load-in block so the layout still reads while Kevin fills the galleries.
  eleventyConfig.addAsyncShortcode("plate", async function (img, opts = {}) {
    img = img || {};
    const ar = arValue(img.ar);
    const pos = esc(img.pos || "50% 50%");
    const cls = ["plate", opts.cls].filter(Boolean).join(" ");
    const arAttr = ar.replace("/", "-");
    const style = `--ar:${ar};--pos:${pos}`;
    const src = String(img.src || "").trim();

    if (!src) {
      return `<div class="${cls} is-empty" data-ar="${arAttr}" style="${style}" role="img" aria-label="${esc(img.alt || "Photograph to come")}"></div>`;
    }

    const rel = src.startsWith(UPLOADS_PUBLIC) ? src.slice(UPLOADS_PUBLIC.length) : path.basename(src);
    const file = path.join("src/images/uploads", rel);
    if (!fs.existsSync(file)) {
      console.warn(`[plate] missing image file: ${file} (from "${src}")`);
      return `<div class="${cls} is-empty" data-ar="${arAttr}" style="${style}" role="img" aria-label="${esc(img.alt || "")}"></div>`;
    }

    const metadata = await Image(file, {
      widths: [...WIDTHS, "auto"].filter((w, i, a) => a.indexOf(w) === i),
      formats: FORMATS,
      outputDir: "_site/img/",
      urlPath: "/img/",
      sharpJpegOptions: { quality: 80, progressive: true, mozjpeg: true },
      sharpWebpOptions: { quality: 78 },
      // effort 2 encodes ~7x faster than the default 4 for ~10% larger files;
      // at effort 4 a cold build of ~450 photos ran past an hour on Actions.
      sharpAvifOptions: { quality: 55, effort: 2 },
      filenameFormat: (id, srcPath, width, format) =>
        `${path.basename(srcPath, path.extname(srcPath)).replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()}-${id}-${width}.${format}`,
    });
    // Never offer a width larger than the upload ("auto" = original size).
    for (const f of Object.keys(metadata)) {
      const maxW = Math.max(...metadata[f].map((m) => m.width));
      metadata[f] = metadata[f].filter((m, i, a) => m.width <= maxW && a.findIndex((x) => x.width === m.width) === i);
    }

    const html = generateHTML(metadata, {
      alt: img.alt || "",
      sizes: sizesFor(opts.span ?? img.span, opts.rowOnPhone),
      loading: opts.eager ? "eager" : "lazy",
      decoding: opts.eager ? "auto" : "async",
      ...(opts.eager ? { fetchpriority: "high" } : {}),
    });
    const plate = `<div class="${cls}" data-ar="${arAttr}" style="${style}">${html}</div>`;
    if (!opts.link) return plate;
    // Gallery photos open in the lightbox (site.js). Without JS the link
    // simply opens the largest JPEG, uncropped. The lightbox reuses the
    // <picture>'s own srcsets (already rewritten for the path prefix).
    const big = (fmt) => metadata[fmt] && metadata[fmt][metadata[fmt].length - 1];
    const j = big("jpeg");
    return `<a class="lb" href="${j.url}" data-w="${j.width}" data-h="${j.height}" data-caption="${esc(img.caption || "")}" aria-label="View larger: ${esc(img.alt || "photograph")}">${plate}</a>`;
  });

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    templateFormats: ["njk", "html", "md"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
    pathPrefix: process.env.ELEVENTY_PATH_PREFIX || "/",
  };
};
