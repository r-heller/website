"""Build the overview from reviewed publication, catalogue and relationship data.

Each publication edition retains its own citation. Only reviewed DOI groups
share a display node. Broad topic or method overlap never creates a package
link. Relationships are undirected and stored once, publication first.
"""
from __future__ import annotations

import json
import html
import re
import sys
import urllib.request
from urllib.parse import urlsplit
from pathlib import Path

# ---------- minimal YAML loader (avoid PyYAML dependency) ----------------

def load_yaml(path: Path):
    """Load the small, well-shaped YAML files we author here.

    Supports: top-level list of mappings; scalar values; inline-list values
    written as [a, b, c]; block-list values written with `- item` lines.
    Comments (# ...) and blank lines are ignored.
    """
    text = path.read_text(encoding="utf-8")
    lines = []
    for raw in text.splitlines():
        s = raw.rstrip() if not raw.lstrip().startswith("#") else ""
        if s.strip():
            lines.append(s)
    items: list[dict] = []
    cur: dict | None = None
    pending_list_key: str | None = None
    for ln in lines:
        if ln.startswith("- "):
            if cur is not None:
                items.append(cur)
            cur = {}
            pending_list_key = None
            ln = ln[2:]
            if not ln.strip():
                continue
        if cur is None:
            cur = {}
            pending_list_key = None
        m = re.match(r"^(\s*)([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$", ln)
        if not m:
            # continuation of a block list?
            if pending_list_key is not None:
                stripped = ln.strip()
                if stripped.startswith("- "):
                    cur[pending_list_key].append(_scalar(stripped[2:].strip()))
                    continue
            continue
        _, key, val = m.groups()
        if val == "":
            cur[key] = []
            pending_list_key = key
        elif val.startswith("[") and val.endswith("]"):
            inner = val[1:-1].strip()
            cur[key] = [_scalar(p.strip()) for p in inner.split(",") if p.strip()] if inner else []
            pending_list_key = None
        else:
            cur[key] = _scalar(val)
            pending_list_key = None
    if cur is not None:
        items.append(cur)
    return items


def _scalar(v: str):
    v = v.strip()
    if (v.startswith('"') and v.endswith('"')) or (v.startswith("'") and v.endswith("'")):
        return v[1:-1]
    if v.lstrip("-").isdigit():
        try:
            return int(v)
        except ValueError:
            return v
    return v


# ---------- publication parsing -------------------------------------------

PUB_BLOCK_RE = re.compile(r'<div class="publication-item">(.*?)</div>', re.S)
DOI_RE = re.compile(r'doi\.org/([^"]+)"')
TITLE_RE = re.compile(r'pub-title"><a[^>]*>([^<]+)</a>')
AUTHORS_RE = re.compile(r'pub-authors">(.*?)</span>', re.S)
CITATION_RE = re.compile(r'pub-journal">(.*?)</span>', re.S)
STATUS_RE = re.compile(r'pub-status">([^<]+)</span>')
JOURNAL_RE = re.compile(r'<i>([^<]+)</i>')


def _strip_tags(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def parse_publications(md_path: Path) -> list[dict]:
    md = md_path.read_text(encoding="utf-8")
    chunks = re.split(r"^## (\d{4})\s*$", md, flags=re.M)
    out = []
    for i in range(1, len(chunks), 2):
        year = int(chunks[i])
        body = chunks[i + 1]
        for block in PUB_BLOCK_RE.findall(body):
            doi_m = DOI_RE.search(block)
            title_m = TITLE_RE.search(block)
            authors_m = AUTHORS_RE.search(block)
            journal_m = JOURNAL_RE.search(block)
            citation_m = CITATION_RE.search(block)
            status_m = STATUS_RE.search(block)
            if not (doi_m and title_m):
                raise SystemExit(f"[build] FATAL: malformed publication entry; "
                                 f"missing DOI or title near year {year}")
            out.append({
                "doi": doi_m.group(1),
                "title": html.unescape(title_m.group(1).strip()),
                "authors": _strip_tags(authors_m.group(1)) if authors_m else "",
                "journal": html.unescape(journal_m.group(1).strip()) if journal_m else "",
                "citation": _strip_tags(citation_m.group(1)) if citation_m else "",
                "publication_status": status_m.group(1) if status_m else "",
                "year": year,
                "url": f"https://doi.org/{doi_m.group(1)}",
            })
    if len(out) != md.count('<div class="publication-item">') or not out:
        raise ValueError("Unparsed publication or missing publication year")
    return out


def normal(value: str) -> str:
    return " ".join(value.casefold().split())


def unique_index(rows, key, label):
    result = {}
    for row in rows:
        k = key(row)
        if not k or k in result:
            raise ValueError(f"Missing or duplicate {label}: {k!r}")
        result[k] = row
    return result


def repo_key(row):
    url = urlsplit(row["repo"])
    if url.scheme != "https" or url.hostname != "github.com":
        raise ValueError(f"Invalid public repository: {row['repo']}")
    return url.path.casefold().rstrip("/").removesuffix(".git")


def in_overview(publication, note):
    # The bibliography also contains preliminary work and conference material.
    venue = normal(publication["journal"]).replace(".", "")
    if venue in {"wehrmedizinische monatsschrift", "wehrmed monatsschr", "wehrmed mo", "wmm",
                 "research square", "medrxiv", "biorxiv", "arxiv"}:
        return False
    published = {"", "journal article", "article", "review", "editorial", "comment",
                 "letter", "book chapter", "french edition"}
    return all(normal(status) in published for status in
               (publication["publication_status"], note.get("status", "")))


def publication_nodes(publications, annotations):
    pubs = unique_index(publications, lambda p: normal(p["doi"]), "publication DOI")
    notes = unique_index(annotations, lambda a: normal(a["doi"]), "annotation DOI")
    if pubs.keys() != notes.keys():
        raise ValueError(f"Missing or stale annotations: {pubs.keys() ^ notes.keys()}")

    # Filter individual editions before grouping so neither citations nor tags leak through.
    pubs = {doi: p for doi, p in pubs.items() if in_overview(p, notes[doi])}
    nodes = {}
    by_doi = {}
    for doi, p in pubs.items():
        note = notes[doi]
        parent = normal(note.get("group_with", doi))
        if parent not in pubs or "group_with" in notes[parent]:
            raise ValueError(f"Invalid publication group for {doi}: {parent}")
        by_doi[doi] = f"pub-{parent}"
        if parent != doi:
            continue
        nodes[doi] = {
            "id": by_doi[doi], "type": "publication",
            "title": note.get("display_title", p["title"]),
            "editions": [], "topics": [], "methods": [],
        }

    for doi, p in pubs.items():
        note = notes[doi]
        node = nodes[normal(note.get("group_with", doi))]
        for field in ("topics", "methods"):
            node[field] = list(dict.fromkeys(node[field] + note[field]))
        title = note.get("display_title", p["title"])
        edition = {
            "url": p["url"], "year": p["year"], "venue": p["journal"],
            "citation": p["citation"], "authors": note.get("display_authors", p["authors"]),
            "publication_status": note.get("status", p["publication_status"]),
        }
        if normal(title) != normal(node["title"]):
            edition["title"] = title
        if "group_with" in note:
            node["editions"].append(edition)
        else:
            node["editions"].insert(0, edition)

    unique_index(nodes.values(), lambda n: normal(n["title"]).rstrip("."), "publication title")
    return list(nodes.values()), by_doi


def package_links(reviews, packages, by_doi):
    edges = {}
    unmatched = set()
    linked = set()
    for row in reviews:
        if "unmatched" in row:
            unmatched.update(row["unmatched"])
            continue
        if row["kind"] not in ("method", "context") or not row["reason"].strip():
            raise ValueError(f"Invalid connection: {row}")
        for package in row["packages"]:
            if package not in packages:
                raise ValueError(f"Unknown R package: {package}")
            for doi in row["dois"]:
                if normal(doi) not in by_doi:
                    raise ValueError(f"Unknown publication: {doi}")
                source, target = by_doi[normal(doi)], packages[package]
                key = source, target
                if key in edges:
                    raise ValueError(f"Duplicate connection: {key}")
                edges[key] = {"source": source, "target": target,
                              "kind": row["kind"], "reason": row["reason"]}
                linked.add(package)
    if unmatched != packages.keys() - linked:
        raise ValueError(f"Missing or inconsistent package review: {unmatched ^ (packages.keys() - linked)}")
    return list(edges.values())


def build_graph(repo: Path, probe=False):
    data = repo / "data"
    topics = load_yaml(data / "research_topics.yml")
    methods = load_yaml(data / "methods.yml")
    software = load_yaml(data / "software.yml")
    publications = parse_publications(repo / "content" / "publications.md")
    nodes, by_doi = publication_nodes(publications, load_yaml(data / "publication_annotations.yml"))
    unique_index(software, lambda sw: normal(sw["name"]), "software name")
    unique_index(software, repo_key, "repository")
    packages = {}
    for sw in software:
        if probe:
            try:
                with urllib.request.urlopen(urllib.request.Request(sw["repo"], method="HEAD"), timeout=15):
                    pass
            except OSError as exc:
                print(f"[build] WARN: {sw['name']}: {exc}", file=sys.stderr)
        node = {k: sw[k] for k in ("category", "group", "docs", "cran", "zenodo", "language", "description",
                                    "logo", "logo_dark", "topics", "methods") if sw.get(k) or k == "methods"}
        node.update(id=f"sw-{sw['name']}", type="software", title=sw["name"], url=sw["repo"])
        if sw["category"] == "R Packages":
            packages[sw["name"]] = node["id"]
        nodes.append(node)

    for field, records in (("topics", topics), ("methods", methods)):
        valid = unique_index(records, lambda r: r["slug"], field)
        used = {value for node in nodes for value in node[field]}
        if used != valid.keys():
            raise ValueError(f"Unknown or unused {field}: {used ^ valid.keys()}")

    edges = package_links(load_yaml(data / "package_publications.yml"), packages, by_doi)
    stats = {
        "nodes_total": len(nodes), "publications": len(nodes) - len(software),
        "dois": len(by_doi), "software": len(software), "packages": len(packages),
        "edges_total": len(edges),
        "linked_packages": len({e["target"] for e in edges}),
        "linked_publications": len({e["source"] for e in edges}),
    }
    return {"schema_version": 2, "nodes": nodes, "edges": edges, "stats": stats,
            "topics": {"research": topics}, "methods": methods}


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    graph = build_graph(root, "--probe-net" in sys.argv)
    path = root / "static" / "overview" / "graph.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(graph, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(graph["stats"], indent=2))
