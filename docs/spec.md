# Inset specification

Written on 2026-12-23. The parts marked **Verified** come from checks against the documentation of the installed Cartographer: 0.33.0 at first, 0.33.1 where stated.

Inset draws the neighbourhood of one or more concepts, with no models and zero tokens. In cartography, an inset is the box that enlarges one area of a map.

The terms are defined in [GLOSSARY.md](../GLOSSARY.md), the decisions in [adr/](adr/).

The page ids in the examples belong to the made-up KB of the dev server: `go run -C dev . -demo`.

## Manifest

```yaml
schema: 2
name: inset
version: 0.1.2
display_name: Inset
description: A focused view of the graph around one or more concepts.
cartographer: ">=0.33.0"
components:
  server:
    sdk: {scripts: 1}
    permissions: {kb: read}
  atlas:
    sdk: {page: 1}
settings:
  hub_degree: {type: int, description: "Distinct linked pages from which a page is a hub.", default: 8}
  max_nodes: {type: int, description: "Nodes per answer.", default: 100}
```

## Tools in `server.star`

All read-only and callable from the page.

| Tool | Parameters | Returns |
|---|---|---|
| `subgraph` | `seeds`, `depth` (1–3), `expand` (expanded hubs, optional) | Nodes with type, distance, degree, group and whether they are hubs; edges; number of groups; `truncated` |
| `find` | `query` | `search` results, with type and status |
| `read` | `id` | The concept, to read beside the graph, and the ids it links to |

`subgraph` is also an `export`, so Sextant reuses the same logic. The contract is in [ADR 0002](adr/0002-subgraph-contract.md):

- It returns all the edges between visible nodes, even between two nodes at the maximum distance.
- Beyond `max_nodes`, the closest nodes are kept. At equal distance the seeds take one node each in turn, in id order.
- The neighbours of the hubs in `expand` count towards `max_nodes`.
- Links to pages that do not exist are discarded and do not count in the degree.
- A seed that does not exist, or more seeds than `max_nodes`, is an explicit error.

## Requirements

1. **Seeds.** They are chosen from the page's search, one or more together. They are added and removed by hand.
2. **Depth.** 1 by default, 3 at most. Links count in both directions.
3. **Groups.** Seeds connected through visible nodes form a single group. Otherwise separate groups appear side by side, each named after its seeds.
4. **Hubs.** A page whose degree is at least `hub_degree` is drawn but not expanded, unless it is a seed. A click on "Expand" shows its direct neighbours, even beyond the chosen depth, without going on from there. A second click collapses it.
5. **Types.** Nodes have a colour and shape according to their `type`, with a legend and a filter. From the ninth type on, they are grey circles.
6. **Reading.** A click on a node opens the concept in a panel of the page. Its links to other concepts, `[[wiki]]` or relative Markdown, open them there.
7. **Incomplete graph.** If the answer is `truncated`, the page says so.
8. **Waiting.** While a call is waiting, the graph already drawn stays usable and the page shows a notice. If the call fails, "Retry" appears. Each kind of call (graph, search, reading) has one in flight: of those asked meanwhile, only the last is sent.

The graph is drawn in SVG with our own code, and `d3-force` computes the positions: [ADR 0001](adr/0001-own-svg-with-d3-force.md).

The hub rule keeps one highly connected page from bringing in the whole KB. On the demo KB, which has 18 concepts, the seeds `systems/checkout` and `systems/catalog-search` give:

| Depth | Without the rule | With `hub_degree: 8` |
|---|---|---|
| 1 | 8 nodes | 8 nodes |
| 2 | 12 nodes | 12 nodes |
| 3 | 18 nodes | 13 nodes |

The only hub is `systems/platform`, with degree 8. Indexes and Maps do not appear among the concepts, so excluding them by type would not help.

## Platform constraints

**Verified** on Cartographer 0.33.0, and on 0.33.1 for how scripts share the server:

- The page is `plugin/page/index.html` plus its own `.js` and `.css` files: classic scripts, with no inline scripts, `eval`, ES modules or web fonts. At most 200 files and 4 MiB.
- The page opens a `MessagePort` with a single handshake (`cartographer:ready`, version 2). A message is at most 64 KiB, with at most 8 requests in flight. State must be kept in a single document.
- A tool returns at most 1 MiB of text.
- Two calls of the same plugin never run together. Calls of different plugins do, at most four at once in the process. A call that finds no room within its `call_timeout` (set in the plugin's configuration, from 1 second to 5 minutes) fails with `busy`. An export runs inside its caller's slot: while Sextant waits for the model, Inset still answers.
- `graph_neighbors` returns ids and distances, not edges: `subgraph` calls it once for every visible node.
- When the KB changes, the Atlas remounts the page, so its state is lost.

## Out of scope

These require a change to the core, to be proposed on [BeppeTemp/cartographer](https://github.com/BeppeTemp/cartographer): filtering or recolouring the main 3D graph, starting from the node selected in the Atlas or opening a concept there, sharing a view with a link.

## Repository and installation

The plugin is in `plugin/` and not at the root, because Cartographer also includes in the digest the files it does not recognise: with the plugin at the root, every change to the documentation would require approving it again. In exchange, it is installed from the cloned folder and not from a git URL, which needs the manifest at the root.

```yaml
plugins_dir: <absolute folder>
plugins:
  inset:
    digest: <digest>
    kbs: [cartographer-kb]
    atlas_page: true
```

`cartographer plugin vendor plugin --to <plugins_dir>` copies the plugin and prints the digest. Every update changes the digest and requires restarting Meridian.

## Acceptance criteria

1. `cartographer plugin validate plugin` passes.
2. With seeds `systems/checkout` and `systems/catalog-search` at depth 1, the demo KB shows two separate groups.
3. With seeds `systems/checkout` and `systems/payments-api` at depth 1, it shows a single group.
4. With seeds `systems/checkout` and `systems/catalog-search` at depth 3 and `hub_degree: 8`, it shows 13 nodes.
5. Beyond `max_nodes` every seed stays, the neighbours are shared out in turn and the page warns that the graph is incomplete.

## Status

Version 0.1.2 is written and passes `plugin validate`, but is not installed yet. It has been tested outside Meridian with the dev server in `dev/`, which runs `server.star` with the Starlark interpreter and shows the page with the same CSP as Cartographer 0.33.0. The tests in `dev/` cover criteria 2 to 4 and the cut of criterion 5.

Changes from 0.1.1:

- The waiting notice no longer stays on after a cancelled call, and calls that no longer matter are not sent.
- `max_nodes` is 100 by default, no longer 200.
- `read` also returns `links`. The panel opens relative Markdown links and wiki links inside tables, and shows nested and spaced lists correctly.
- A new graph that would fall outside the view is fitted to it, and the keyboard focus survives a redraw.
- The `subgraph` export returns the same answers; only its description says how the distance is counted.

Version 0.1.1 is installed on the maintainer's local Meridian since 2026-12-23. Its tools and page work in the Atlas.

**Known limit: time.** On the real server every `kb.call` takes about 75 ms, whatever the tool, and `subgraph` makes one per node. The whole KB (24 nodes) takes about 2 seconds on an idle server and up to 9 under load. In proportion, 100 nodes take from 8 to about 40 seconds and 200 from 15 to over 60, so a large graph can exceed the plugin's `call_timeout`: raise the two settings together. Cartographer 0.33.0 has no suitable tool to read the links of several pages at once.

The `subgraph` export called from another plugin has yet to be tested.
