# Foundation Diploma

Saša Milić’s Foundation Diploma portfolio, with project work,
research, and reflections from Units 1 and 2.

[View the portfolio](https://sassmilic.github.io/cglas-foundation/)

## Preview locally

Run this from the repository root.

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>.

## Editing the Contextual Analysis essay

The essay's text lives in `unit-2/contextual-analysis.md`. Edit it in any
Markdown app, then commit. Before each commit, a hook rebuilds
`unit-2/contextual-analysis.html` from it and adds the result to the commit.
Don't edit the essay's text in the HTML; the next commit overwrites it.

Turn the hook on once per clone:

```sh
git config core.hooksPath .githooks
```

What the Markdown can contain:

| Write | For |
|---|---|
| `# Title`, then the subtitle on the next line | the title and subtitle (first lines only) |
| `## Heading` | a section; `## Bibliography` is the reference list |
| a paragraph | text; separate paragraphs with a blank line |
| `> “Quote”` and a last line `> — Credit` | a pull quote; line breaks inside it are kept |
| `{{train}}` or `{{opening: Caption}}` | a video or image, with an optional caption |
| `*text*`, `_Title of a Work_`, `**text**` | italics, a cited title, bold |
| `[text](https://…)` or a bare `https://…` | a link |
| `word[^label]`, and a line `[^label]: Note text` | a numbered hover footnote |

The videos and images (`opening`, `train`, `clark-publishing`, `the-play`,
`ouroboros`, `spiral`) are defined in `unit-2/contextual-analysis.layout.html`,
which also holds the rest of the page around the essay.

To rebuild by hand: `python3 scripts/build-essay.py` (add `--check` to only
test whether the HTML is up to date).
