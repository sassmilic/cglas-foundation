#!/usr/bin/env python3
"""Build the Contextual Analysis page from its Markdown.

The essay's text lives in unit-2/contextual-analysis.md; everything else
(page shell, videos, images) lives in unit-2/contextual-analysis.layout.html.
This script combines the two into unit-2/contextual-analysis.html, which
should never be edited by hand: the pre-commit hook (.githooks/pre-commit)
rebuilds it from the Markdown before every commit.

Markdown accepted (see README, "Editing the essay"):
  # Title                  the next line is the subtitle
  ## Heading               a section; "## Bibliography" is the reference list
  paragraph                consecutive paragraphs share one text column
  > quote lines            a pull quote; line breaks are kept;
  > — credit               a last line starting with "— " is its credit
  {{name}} / {{name: caption}}   a video or image from the layout file
  *em*  _title of a work_  **strong**  [text](url)  bare https:// links
  [^label] ... [^label]: note text      a hover footnote

Usage: python3 scripts/build-essay.py [--check]
  --check   exit 1 (and write nothing) if the page is out of date
"""

import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MD = ROOT / "unit-2" / "contextual-analysis.md"
LAYOUT = ROOT / "unit-2" / "contextual-analysis.layout.html"
OUT = ROOT / "unit-2" / "contextual-analysis.html"

NOTE_ID = "ca-n-"
PROSE = '      <div class="int-prose" style="--col: 3 / 11; --col-m: 1 / 13{extra}">\n{body}      </div>\n'
QUOTE = ('      <figure class="int-quote" style="--col: 7 / 13; --col-m: 1 / -1">\n'
         '        <blockquote>\n          <p>{quote}</p>\n        </blockquote>\n'
         '{credit}      </figure>\n')
FN_REF = ('<sup><a class="fn-ref" data-fn-hover style="color: var(--accent)" href="#{id}" '
          'aria-expanded="false" aria-label="Note {n}{label}">{n}</a></sup>')
FN_POP = ('  <div popover id="{id}" class="fn-pop" role="note" tabindex="-1">'
          '<span class="fn-pop-label" style="color: var(--accent)">{n}.</span> {text}</div>\n')


class BuildError(Exception):
    pass


# ---- inline marks ------------------------------------------------------

URL = re.compile(r"https?://[^\s<>\"]+")


def split_url(u):
    """Trailing punctuation and unbalanced brackets belong to the sentence."""
    tail = ""
    while u:
        if u[-1] in ".,;:!?’”'\"":
            tail = u[-1] + tail
            u = u[:-1]
        elif u[-1] == ")" and u.count("(") < u.count(")"):
            tail = u[-1] + tail
            u = u[:-1]
        else:
            break
    return u, tail


class Inline:
    def __init__(self):
        self.notes = {}        # label -> number, in order of first use

    def __call__(self, text):
        keep = []              # finished HTML kept out of the way of the marks

        def hold(s):
            keep.append(s)
            return "\x01%d\x02" % (len(keep) - 1)

        def link(m):
            label, url = m.group(1), unescape_md(m.group(2))
            if URL.fullmatch(unescape_md(label)):      # [https://…](https://…)
                return hold('<a href="%s">%s</a>' % (html.escape(url), html.escape(unescape_md(label), quote=False)))
            return hold('<a href="%s">' % html.escape(url)) + label + hold("</a>")

        def escaped(m):        # \[ \. \_ …: the character itself, not a mark
            return hold(html.escape(m.group(1), quote=False))

        def bare(m):
            url, tail = split_url(m.group(0))
            return hold('<a href="%s">%s</a>' % (html.escape(url), html.escape(url, quote=False))) + tail

        def note(m):
            label = m.group(1)
            n = self.notes.setdefault(label, len(self.notes) + 1)
            name = "" if label.isdigit() else ": " + label.replace("-", " ").title()
            return hold(FN_REF.format(id=NOTE_ID + label, n=n, label=html.escape(name)))

        text = re.sub(r"(?<!\\)\[((?:\\.|[^\]\\])+)\]\((https?(?:\\.|[^)\s\\])+)\)", link, text)
        text = re.sub(r"\\([!-/:-@\[-`{-~])", escaped, text)
        text = re.sub(r"\[\^([\w-]+)\]", note, text)
        text = URL.sub(bare, text)
        text = html.escape(text, quote=False)
        text = re.sub(r"\*\*(?!\s)(.+?)(?<!\s)\*\*", r"<strong>\1</strong>", text)
        text = re.sub(r"(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])", r"<em>\1</em>", text)
        text = re.sub(r"(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])", r"<cite>\1</cite>", text)
        # a capital, a hyphen and a word ("A-list") never break across lines
        text = re.sub(r"(?<![\w-])([A-Z]-\w+)", r'<span style="white-space: nowrap">\1</span>', text)
        return re.sub(r"\x01(\d+)\x02", lambda m: keep[int(m.group(1))], text)


def unescape_md(s):
    """Markdown backslash escapes, as some editors write them: \\. -> ."""
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", s)


def plain(s):
    """Inline HTML reduced to text, for attributes such as data-caption."""
    return html.unescape(re.sub(r"<[^>]+>", "", s))


# ---- layout ------------------------------------------------------------

def read_layout():
    src = LAYOUT.read_text(encoding="utf-8")
    parts = dict(re.findall(r'<template id="([\w-]+)">\n(.*?)</template>', src, re.S))
    if "page" not in parts:
        raise BuildError("%s has no <template id=\"page\">" % LAYOUT.name)
    return parts


def media(layout, name, caption, inline):
    key = "media-" + name
    if key not in layout:
        known = ", ".join(sorted(k[6:] for k in layout if k.startswith("media-")))
        raise BuildError("unknown media {{%s}}; the layout has: %s" % (name, known))
    block = layout[key]
    cap = inline(caption) if caption else ""
    if "<!-- caption -->" in block:
        block = re.sub(r"[ \t]*<!-- caption -->\n",
                       lambda m: "        <figcaption>%s</figcaption>\n" % cap if cap else "", block)
    elif cap:
        raise BuildError("{{%s}} cannot take a caption" % name)
    return block.replace("{caption-text}", html.escape(plain(cap)))


# ---- blocks ------------------------------------------------------------

def parse(md):
    """Markdown -> list of blocks: (kind, data)."""
    lines = md.replace("\r\n", "\n").split("\n")
    blocks, notes, para, quote = [], {}, [], []

    def end_para():
        if para:
            blocks.append(("p", " ".join(s.strip() for s in para)))
            para.clear()

    def end_quote():
        if quote:
            blocks.append(("quote", list(quote)))
            quote.clear()

    for raw in lines:
        line = raw.rstrip()
        m = re.match(r"\[\^([\w-]+)\]:\s*(.*)$", line)
        if m:
            end_para(); end_quote()
            notes[m.group(1)] = m.group(2)
            continue
        if line.startswith(">"):
            end_para()
            quote.append(line[1:].strip())
            continue
        end_quote()
        if not line.strip():
            end_para()
        elif line.startswith("#"):
            end_para()
            m = re.match(r"(#+)\s+(.*)", line)
            blocks.append(("h%d" % len(m.group(1)), m.group(2).strip()))
        elif re.fullmatch(r"\{\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}\}", line.strip()):
            end_para()
            m = re.fullmatch(r"\{\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}\}", line.strip())
            blocks.append(("media", (m.group(1), m.group(2) or "")))
        else:
            para.append(line)
    end_para(); end_quote()
    return blocks, notes


def build():
    layout = read_layout()
    blocks, notes = parse(MD.read_text(encoding="utf-8"))
    inline = Inline()

    if not blocks or blocks[0][0] != "h1":
        raise BuildError("the essay must start with '# Title'")
    title = blocks[0][1]
    if len(blocks) < 2 or blocks[1][0] != "p":
        raise BuildError("the line after the title should be the subtitle")
    subtitle = blocks[1][1]

    out = ['      <hgroup>\n'
           '        <h2 class="int-h3" style="margin: 0">%s</h2>\n'
           '        <p class="int-sub" style="margin-top: 0.6rem; font-size: var(--md)">%s</p>\n'
           '      </hgroup>\n' % (inline(title), inline(subtitle))]
    prose, in_bib = [], False

    def end_prose():
        if prose:
            cls = ' class="int-footnote"' if in_bib else ""
            body = "".join("        <p%s>%s</p>\n" % (cls, inline(p)) for p in prose)
            out.append(PROSE.format(extra="; overflow-wrap: anywhere" if in_bib else "", body=body))
            prose.clear()

    for kind, data in blocks[2:]:
        if kind == "p":
            prose.append(data)
            continue
        end_prose()
        if kind == "h1":
            raise BuildError("only one '# Title' is allowed; use '## ' for sections")
        if kind in ("h2", "h3", "h4"):
            in_bib = data.strip().lower() in ("bibliography", "references", "reference list")
            ident = ' id="references"' if in_bib else ""
            out.append('      <h3 class="int-h3"%s>%s</h3>\n' % (ident, inline(data)))
        elif kind == "quote":
            lines = [l for l in data if l] or [""]
            credit = ""
            m = re.match(r"(.*[”\"])\s+[—–]\s+(\S.*)$", lines[-1])
            if m and not (len(lines) > 1 and re.match(r"[—–-]{1,2}\s", lines[-1])):
                lines[-1:] = [m.group(1), "— " + m.group(2)]
            if len(lines) > 1 and re.match(r"[—–-]{1,2}\s", lines[-1]):
                credit = "        <figcaption>%s</figcaption>\n" % inline(re.sub(r"^[—–-]{1,2}\s+", "", lines.pop()))
            out.append(QUOTE.format(quote="<br>".join(inline(l) for l in lines), credit=credit))
        elif kind == "media":
            out.append(media(layout, data[0], data[1], inline))
    end_prose()

    missing = [l for l in inline.notes if l not in notes]
    if missing:
        raise BuildError("no note text for [^%s]; add a line '[^%s]: …'" % (missing[0], missing[0]))
    unused = [l for l in notes if l not in inline.notes]
    if unused:
        raise BuildError("[^%s]: has note text but no [^%s] in the essay" % (unused[0], unused[0]))
    pops = "".join(FN_POP.format(id=NOTE_ID + l, n=n, text=inline(notes[l]))
                   for l, n in sorted(inline.notes.items(), key=lambda kv: kv[1]))

    page = layout["page"]
    page = page.replace("{description}", html.escape(plain("%s. %s" % (inline(title), inline(subtitle)))))
    page = page.replace("      <!-- essay -->\n", "\n".join(out) + "\n")
    if pops:
        page = page.replace("  <!-- footnotes -->\n",
                            "  <!-- footnotes, opened beside their numbers by js/footnote-pop.js -->\n" + pops)
    else:
        page = page.replace("  <!-- footnotes -->\n\n", "")
    return page


def main():
    check = "--check" in sys.argv[1:]
    try:
        page = build()
    except BuildError as e:
        sys.exit("build-essay: %s" % e)
    current = OUT.read_text(encoding="utf-8") if OUT.exists() else None
    if page == current:
        return
    if check:
        sys.exit("build-essay: %s is out of date with %s" % (OUT.relative_to(ROOT), MD.relative_to(ROOT)))
    OUT.write_text(page, encoding="utf-8")
    print("build-essay: updated %s" % OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
