# Fetching Papers

How to get the right text, metadata, code and citation graph for a paper. All endpoints below were checked on 2026-12-04.

## Identify the paper

| You have | Do |
|---|---|
| arXiv id (`1707.06347`, `2108.13264v4`) | use directly; strip `v<N>` to get the latest, keep it to pin a version |
| arXiv URL | id is the last path segment of `/abs/`, `/pdf/` or `/html/` |
| DOI | `https://doi.org/<doi>`; Semantic Scholar accepts `DOI:<doi>` |
| Title only | Semantic Scholar search, or arXiv API `search_query=ti:"..."`; confirm authors + year before using |
| OpenReview link | forum page has PDF, reviews, author responses, decision |

Never guess an id from memory. Search, then confirm title + first author + year match.

## arXiv

| URL | Gives | Notes |
|---|---|---|
| `https://arxiv.org/abs/<id>` | landing page: versions list, comments, licenses, links to code | read the "Comments" line: it often says "Accepted at NeurIPS 2021" |
| `https://arxiv.org/pdf/<id>` | PDF of latest (or pinned) version | extract with `pdftotext -layout file.pdf out.txt` |
| `https://arxiv.org/html/<id>` | HTML render (LaTeX -> HTML), when the source converts | best for equations/tables as text; not every paper has one (older ones often fail) |
| `https://export.arxiv.org/api/query?id_list=<id>` | Atom XML metadata | official API; be polite: one request every ~3 s |
| `https://arxiv.org/e-print/<id>` | LaTeX source tarball | exact equations and macros; extract into its own empty directory (untrusted) |

Tested stdlib helper (prints id with version, title, dates, authors, comment, category, abstract):

```python
import urllib.request, xml.etree.ElementTree as ET
ATOM, ARXIV = "{http://www.w3.org/2005/Atom}", "{http://arxiv.org/schemas/atom}"

def arxiv_meta(arxiv_id: str) -> dict:
    url = f"https://export.arxiv.org/api/query?id_list={arxiv_id}"
    with urllib.request.urlopen(url, timeout=30) as r:
        entry = ET.fromstring(r.read()).find(f"{ATOM}entry")
    get = lambda tag, ns=ATOM: (entry.findtext(f"{ns}{tag}") or "").strip()
    return {
        "id": get("id"),                       # e.g. http://arxiv.org/abs/2108.13264v4
        "title": " ".join(get("title").split()),
        "published": get("published"),        # v1 date
        "updated": get("updated"),            # latest version date
        "authors": [a.findtext(f"{ATOM}name") for a in entry.findall(f"{ATOM}author")],
        "comment": get("comment", ARXIV),
        "journal_ref": get("journal_ref", ARXIV),
        "primary_category": entry.find(f"{ARXIV}primary_category").get("term"),
        "abstract": " ".join(get("summary").split()),
    }
```

Verified output for `2108.13264`: id `...2108.13264v4`, comment "Outstanding Paper Award at NeurIPS 2021. Website: https://agarwl.github.io/rliable. 28 Pages, 33 Figures".

Text extraction workflow:

```bash
mkdir -p papers/2108.13264 && cd papers/2108.13264
curl -sL -o paper.pdf https://arxiv.org/pdf/2108.13264
pdftotext -layout paper.pdf paper.txt       # -layout keeps tables in columns
grep -n -i "Table 1" paper.txt              # then read around the hit
```

Pitfalls:
- Tables rendered as images (e.g. Nature "Extended Data" tables) do not extract. Look for the official code/config, or a later paper that reprints the table, and say where the numbers came from.
- `pdftotext` scrambles two-column layouts and math. Prefer the HTML render or LaTeX source for equations.
- A preprint's latest version may differ from the conference version. Report the version you read.

## Semantic Scholar Graph API

Base: `https://api.semanticscholar.org/graph/v1`. Works without a key but the unauthenticated pool is shared and frequently returns HTTP 429; retry with backoff, or set a key (request one on the Semantic Scholar API page) and send it as header `x-api-key`.

| Call | Use |
|---|---|
| `/paper/arXiv:<id>?fields=title,year,venue,citationCount,influentialCitationCount,externalIds,openAccessPdf,tldr` | metadata, venue, ids |
| `/paper/arXiv:<id>/references?fields=title,year&limit=100` | what it builds on (bibliography) |
| `/paper/arXiv:<id>/citations?fields=title,year,citationCount&limit=100` | what followed (paginate with `offset`) |
| `/paper/search?query=<words>&fields=title,year,citationCount&limit=10` | find by keywords |
| `/paper/DOI:<doi>` or `/paper/<s2 id>` | other id types |

Helper with backoff (stdlib):

```python
import json, os, time, urllib.error, urllib.parse, urllib.request
BASE = "https://api.semanticscholar.org/graph/v1"

def s2(path: str, retries: int = 5, **params) -> dict:
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    headers = {"x-api-key": os.environ["S2_API_KEY"]} if os.environ.get("S2_API_KEY") else {}
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == retries - 1:
                raise
            time.sleep(2 ** attempt * 3)
    raise RuntimeError("unreachable")

# s2("/paper/arXiv:1707.06347/references", fields="title,year", limit=20)
```

Responses of `/citations` items are `{"citingPaper": {...}}`; `/references` items are `{"citedPaper": {...}}`.

## Code, data, reviews

- **Code:** links in the abstract/footnotes; the arXiv abs page "Code, Data, Media" tab; GitHub search for the title. Check the commit date vs paper version - code may implement a later variant.
- **Official configs beat prose:** e.g. DQN's target-network period (10,000) is in DeepMind's released `run_gpu` script (`target_q=10000`) and in the Nature paper's image-only Extended Data Table 1.
- **Reviews:** OpenReview (ICLR, NeurIPS since 2021, TMLR, many workshops) - read reviews, author rebuttal and the meta-review. Search `site:openreview.net "<title>"`.
- **Errata / retractions:** check later arXiv versions' comments and the authors' pages.

## Reading list hygiene

Keep one line per paper in notes (or the Jarvis brain, slug `papers/<short-name>`):

```
[arXiv:1707.06347v2] Schulman et al. 2017 - PPO. Preprint. Read: passes 1-2 on 2026-12-04. Verdict: core claim supported on MuJoCo (3 seeds). Code: openai/baselines.
```
