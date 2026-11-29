# Deploying to GitHub Pages

Live URL once published: **https://sassmilic.github.io/cglas-foundation/**

No custom domain, no DNS, no `CNAME` file.

## Your steps

1. **Create the repo.** On github.com → New repository → name it exactly
   `cglas-foundation`, **Public**, and do *not* add a README, .gitignore or licence
   (the local repo already has commits).

2. **Push.** From this folder:

   ```sh
   git remote add origin https://github.com/sassmilic/cglas-foundation.git
   git push -u origin main
   ```

   If you use SSH instead: `git@github.com:sassmilic/cglas-foundation.git`

3. **Turn on Pages.** Repo → **Settings** → **Pages** →
   **Source: Deploy from a branch** → branch `main`, folder `/ (root)` → **Save**.

4. **Wait ~1 minute**, then open <https://sassmilic.github.io/cglas-foundation/>.
   Build status shows under the repo's **Actions** tab if it doesn't appear.

That's it. Every later `git push` to `main` republishes automatically.

## Local preview

```sh
python3 -m http.server 8000
```

<http://localhost:8000/> — note `404.html` links with absolute `/cglas-foundation/`
paths (correct in production, broken locally), because GitHub serves that one
file for missing URLs at any depth.

## Files

```
index.html               name, title, and the unit menu; unit 1 expands in place
404.html                 not-found page; also forwards the old project-*.html links to unit-1/
favicon.svg, apple-touch-icon.png
.nojekyll                serve files as-is, no Jekyll build

unit-1/                  every Unit 1 page, in the home menu's order:
  drawing-week.html        week 1 — Drawing Week
  research-week.html       week 2 — Research Week
  visual-communication.html  week 3 — The Infraordinary
  fashion-design.html      week 3 — Refashioned
  fine-art-2d.html         week 4 — Space Oddity
  fine-art-3d.html         week 4 — Cardboard Orchestra
  screenprinting.html      week 5 — Screenprinting
  3d-design.html           week 5 — Diorama
  printmaking.html         week 6 — An Introduction
  evaluation.html          Unit 1: Evaluation
  research.html            every project's Research in one page (index → unit 1 → "by stage")
  process.html             … every Process (all three are filled in by js/stages.js)
  reflection.html          … every Reflection, plus the Evaluation

unit-2/                  every Unit 2 page; sections are Research & Context, Process, Outcomes, Reflection & Evaluation
  carrier-bag.html         weeks 1–2 — The Carrier Bag
  tile-shader/             its outcome, the tile shader's build animation (Outcomes section), copied from
                           ~/PROGRAMMING/tile-shader-procedural-generation: renderer.js, pattern.frag and
                           base-triangle.svg as they are; animate.js changed to run in a box on the page
                           (sized from the box, runs only while visible, starts when first seen);
                           tile.css is the standalone page's look, scoped to .tile-app. The questions
                           under it are static HTML made from that repo's questions.md.
                           heartbeat.js: the small live tiles in Process (one shared mutation engine, a port
                           of animate.js's endless phase): without / with the heartbeat, and in random colours.

css/style.css            tokens at the top, light + dark
js/banner.js             banner opens as big pixels and refines into the image (WebGL2)
js/lightbox.js           click a gallery thumbnail to enlarge it
js/footnote-pop.js       footnotes that open beside their number when clicked (a popover per note)
js/media.js              images load in reading order, behind tiny blurred previews
js/sections.js           project pages: "expand all", and #research / #process / #reflection open that section
js/stages.js             fetches the project pages listed in index.html and gathers one section from each
js/timeline.js           Research Week timeline
js/wall-drawings.js      Drawing Week research: LeWitt's Wall Drawings 26, 118 and 797 drawn live, their code shown beside them
images/                  every image; -thumb in the grid, -full enlarged
scripts/text-export.py   a page's text as an editable .txt (python3 scripts/text-export.py unit-1/<page>.html)
```

Pages in `unit-1/` reach shared files one level up: `../css/style.css`,
`../js/…`, `../images/…`, and `../` for the home page.

Each project page ends with "← index" and a "next: … →" link to the page after
it in the home menu's order; the last page (Print Making) has only "← index". When you add a
project page, give it the same footer and point the previous last page's
"next" link at it.

Images are committed as JPEG (browsers cannot display HEIC). To add one, convert
the original and drop both sizes into `images/`:

```sh
sips -s format jpeg -s formatOptions 80 -Z 800  ~/Downloads/IMG_XXXX.HEIC --out images/<slug>-thumb.jpg
sips -s format jpeg -s formatOptions 65 -Z 1800 ~/Downloads/IMG_XXXX.HEIC --out images/<slug>-full.jpg
```

then copy one `<li>` block in the gallery (paths on the page start `../images/`), updating `data-full`, `data-caption`,
`src`, `alt`, and the `width`/`height` (read them with `sips -g pixelWidth -g
pixelHeight images/<slug>-thumb.jpg`).

### Banners

Each banner ships as AVIF (with JPEG fallback) at 800w, 1600w and its full
width, plus a 32px placeholder inlined on the page as `--lqip`. From the
largest JPEG (`images/banner-<name>-<max>.jpg`):

```sh
for w in 800 1600 <max>; do
  magick images/banner-<name>-<max>.jpg -resize ${w}x -strip /tmp/b.png
  avifenc -q 45 -s 4 /tmp/b.png images/banner-<name>-$w.avif
  [ -f images/banner-<name>-$w.jpg ] || magick /tmp/b.png -quality 82 images/banner-<name>-$w.jpg
done
magick images/banner-<name>-<max>.jpg -resize 32x -strip -quality 60 webp:- | base64
```

Paste the base64 into `style="--lqip: url(data:image/webp;base64,…)"` on the
`<figure class="banner">`, copy the `<picture>` markup from any project page,
and add `<script src="../js/banner.js" defer></script>` before `</body>`.

Unit 1 uses a native `<details>`, so the expansion works with no JavaScript.
Units 2 and 3 are inert `<span>`s — to publish one, give it the same
`<details>` / `<summary class="unit">` structure as unit 1. Same for the
projects: swap a `<span>` for an `<a href="...">` to make it live.
