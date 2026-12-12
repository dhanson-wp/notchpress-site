# NotchPress Help: mockup

A static mockup of the planned Help pages (not published; `tools/publish-site.sh` never stages `mockups/`).

- `index.html`: Help home
- `writing/links/index.html`: a page, with the Copy page menu (add `#menu` to the URL to open it)
- `writing/links.md`: the same page as Markdown, as agents would get it
- `llms.txt`: the index for agents

Open it with any static server from the repo root, e.g. `python3 -m http.server`, then visit `/mockups/docs/`.
