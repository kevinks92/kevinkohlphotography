# The design boards

These six files are the **signed-off design**, copied verbatim out of the
Claude Design canvas they were built in. They are the ground truth for what
the site looks like. `../BRIEF.md` §7 has the port notes for each one.

| File | Page | Notes |
|---|---|---|
| `home.html` | Home | 18-image gallery, quotes band, two booking routes |
| `services.html` | Services & pricing | Four booking categories |
| `portfolio.html` | Portfolio | Four client sections + Projects band |
| `about.html` | About | Bio left, portrait right — keep it simple |
| `contact.html` | Contact | **Least finished.** Not tokenised, v1 type scale |
| `skin.html` | skin — entry gate | **Do not publish.** See BRIEF.md §13 |
| `canvas.json` | — | Board positions and sizes from the design canvas |

## Opening them

They render in a browser well enough to read the layout, but they are canvas
files, not web pages. Two consequences:

- `<script src="./support.js">` doesn't exist here, so the console will show a
  404. Harmless.
- They link to each other by their original canvas filenames
  (`Main.dc.html`, `Services.dc.html`, …), so navigation between them is
  broken. The real paths are in BRIEF.md §7.

## What is scaffolding and must not ship

- `<script src="./support.js"></script>`
- the `<x-dc>` element
- the `<helmet>` element (its `<style>` contents are already reconciled into
  `../reference/base.css`)
- the trailing `<script type="text/x-dc">` / `DCLogic` block

The actual page is the `<div style="width:100%;overflow-x:hidden">` inside
`<x-dc>`.

## The grey gradient rectangles

Every `<div class="plate p-*" style="--ar:…">` is a **placeholder for a
photograph**. There are no real images in this package — Kevin uploads those
through the CMS.

Two things to carry across and one to delete:

- **Carry:** the `--ar` aspect ratio, and the `grid-column:span N` on the
  wrapping `<figure>`. Together they are the design's rhythm, and they become
  content fields (`ar`, `span`).
- **Delete:** the `p-sand` / `p-moss` / `p-water` / `p-flame` / `p-ochre` /
  `p-stone` / `p-dusk` gradient classes. They exist only so the boards were
  legible before there were photographs.

Photographs are never masked into shapes or given a border-radius. See
BRIEF.md §2.1 — this was an explicit client instruction, not a preference.
