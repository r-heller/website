# r-heller/website

R. Heller's academic site, built with Hugo extended and the pinned
[Hugo Coder](https://github.com/luizdepra/hugo-coder) module. The Pages workflow
checks pull requests with read-only repository permissions and publishes tested
`main` builds. Pull requests use the site's configured Pages URL for rendering;
they cannot upload or deploy a Pages artifact.

## Local development

Install Hugo **extended 0.159.2** (the CI version), Go >= 1.21, and Python >= 3.10.
CI uses Go 1.26 with the committed module versions.
The CI Hugo installer is checked against the pinned release SHA-256 before installation.
The first build downloads the pinned theme module. The overview graph builder
uses the standard library; optional PyYAML is not required. Browser checks
add Node 24 and the development-only Playwright dependency in `package-lock.json`.

```sh
python3 -m unittest discover -s tests -v
python3 scripts/build_overview_graph.py
hugo --gc --minify
sh scripts/check-legal-placeholders.sh public
sh scripts/check-overview-budget.sh public
npm ci
npx playwright install chromium
npm run test:browser
hugo server -D
```

Open the URL printed by Hugo. `-D` includes drafts for local review. The graph
must be built before previewing the overview page. It is derived from the tracked
publication list and annotations; no network probe runs unless `--probe-net` is
explicitly supplied. Generated graph/build files are ignored by Git.

## Structure and editing

- `content/`: Markdown pages and sections. Legal pages are `impressum.md` and
  `privacy.md`; their rendered routes are `/impressum/` and `/privacy/`.
- `data/`: reviewed publication, topic, method and software annotations.
- `go.mod` and `go.sum`: pinned external theme, downloaded by Hugo modules.
- `layouts/`: project overrides, including `_partials/header.html` and
  `partials/head/extensions.html`.
- `static/`: custom CSS, images and overview JavaScript. `assets/` supplies Hugo
  Pipes inputs where referenced by templates.
- `scripts/`: overview generation and build guards. Guards require built legal
  pages and a nonempty overview JS directory; they fail on unresolved tokens.

Edit `hugo.toml` for the nested Contributions menu, site metadata and theme
settings. Add a Markdown file with title/date/draft front matter for a new post.
### Maintaining the overview

1. Check author lists, DOI, year, publication type and venue with the publisher
   or registry. Confirm the byline even when an author identifier matches.
   Add a citation to `content/publications.md` and an entry to
   `data/publication_annotations.yml`. Record the publication type, including
   conference abstracts in journal supplements. The overview includes published
   journal contributions and book chapters. Its venue and publication status
   rules apply before grouping, separately from the full bibliography.
   Use `group_with` for reviewed editions of the same work. Each source keeps
   its own DOI, byline and citation. The overview lists the work once.
2. Compare `data/software.yml` to public repositories and the CTTIR R-universe
   registry. Record software DOIs on the package, avoiding a second publication
   entry for the same software. Update artwork and check links before release.
3. Review each R package against the eligible works in
   `data/package_publications.yml`. A row applies to every pair of listed
   packages and DOIs. Use `method` for a technique described in the work
   and supported by the package. Use `context` for an adjacent question or
   alternative approach. Neither label establishes historical software use.
   Keep packages without a specific connection in the `unmatched` list.
4. Rebuild and test. Duplicate DOI, title, repository, package or pair,
   dangling references and missing package reviews stop the build. Similar
   papers and packages in the same field are separate navigation options
   and do not enter the publication–package totals.

## Analytics and publication

`layouts/partials/head/extensions.html` loads the self-hosted Plausible
statistics script. Review the actual endpoint behavior and privacy notice
when changing analytics. Placeholder checks do not establish legal compliance.
The interactive overview uses local JavaScript and SVG. The Network tab shows
each linked publication and package once. Hover, focus or tap a node to preview
its details and highlight its neighbours. Click, press Enter or tap again to
open the Connections tab. Drag nodes with the mouse and use Fit to restore the
layout. Entries without connections remain in the lists. Filters, search,
selected records and connection pages can be shared by URL. Browser tests
exercise the diagram in both directions, grouped editions, empty results,
narrow screens and unavailable catalogue data. The compressed overview
JavaScript budget is 320 KiB.

The existing workflow builds the graph and site, runs the guards, and deploys a
Pages artifact. Hosted CI results and publication must be checked for the exact
commit after an authorized push. Local verification is recorded in
[MAINTENANCE.md](MAINTENANCE.md).

Code is under [LICENSE](LICENSE). Review separate content and third-party asset
rights before reuse; an included bibliography is provenance, not a blanket
content license.
