# Inset specification

Source: [requirement proposal](https://claude.ai/artifact/9ByRPAXPsr88goqcyyA1bZ#0c2df610-74ea), read on 2026-12-23. The parts marked **Verified** come from a check made the same day against the documentation of Cartographer 0.33.0, the version installed at the time.

Inset draws the neighbourhood of one or more concepts, with no models and zero tokens. In cartography, an inset is the box that enlarges one area of a map.

The terms are defined in [GLOSSARY.md](../GLOSSARY.md), the decisions in [adr/](adr/).

The page ids in the examples, such as `wedding/rsvp`, belong to the maintainer's private KB. To try Inset without it, use the demo KB: `go run -C dev . -demo`.

## Manifest

```yaml
schema: 2
name: inset
version: 0.1.1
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
  max_nodes: {type: int, description: "Nodes per answer.", default: 200}
```

## Tools in `server.star`

All read-only and callable from the page.

| Tool | Parameters | Returns |
|---|---|---|
| `subgraph` | `seeds`, `depth` (1–3), `expand` (expanded hubs, optional) | Nodes with type, distance, degree, group and whether they are hubs; edges; number of groups; `truncated` |
| `find` | `query` | `search` results, with type and status |
| `read` | `id` | The concept, to read beside the graph |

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
6. **Reading.** A click on a node opens the concept in a panel of the page.
7. **Incomplete graph.** If the answer is `truncated`, the page says so.
8. **Waiting.** While a call is waiting, the graph already drawn stays usable and the page shows a notice. If the call fails, "Retry" appears.

The graph is drawn in SVG with our own code, and `d3-force` computes the positions: [ADR 0001](adr/0001-own-svg-with-d3-force.md).

The hub rule is necessary. The KB has 24 concepts, and the seeds `wedding/rsvp` and `risparmione/forecast` give:

| Depth | Without the rule | With `hub_degree: 8` |
|---|---|---|
| 1 | 5 nodes | 5 nodes |
| 2 | 18 nodes | 10 nodes |
| 3 | 23 nodes | 11 nodes |

**Verified:** recomputed on the KB on 2026-12-23, the table is correct. The hubs are four `System` pages: `nekoland/nekoland` has degree 11; `wedding/wedding`, `nekoland/release-pipeline` and `nekoland/wedding-michela-e-giulio` have degree 9. Indexes and Maps do not appear among the concepts, so excluding them by type would not help.

## Platform constraints

**Verified** on Cartographer 0.33.0:

- The page is `plugin/page/index.html` plus its own `.js` and `.css` files: classic scripts, with no inline scripts, `eval`, ES modules or web fonts. At most 200 files and 4 MiB.
- The page opens a `MessagePort` with a single handshake (`cartographer:ready`, version 2). A message is at most 64 KiB, with at most 8 requests in flight. State must be kept in a single document.
- A tool returns at most 1 MiB of text.
- Plugin scripts run one at a time per process, for all plugins together. While Sextant waits for the model, Inset waits until its own `call_timeout` and then fails with `busy`. The proposal asked for Inset to answer anyway: that is not achievable without a change to the core, so the criterion was dropped and requirement 8 applies.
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
2. With seeds `wedding/rsvp` and `risparmione/forecast` at depth 1, it shows two separate groups.
3. With seeds `wedding/rsvp` and `wedding/front-end` at depth 1, it shows a single group.
4. With seeds `wedding/rsvp` and `risparmione/forecast` at depth 2 and `hub_degree: 8`, it shows 10 nodes.
5. Beyond `max_nodes` every seed stays, the neighbours are shared out in turn and the page warns that the graph is incomplete.

## Status

Version 0.1.1 is written and passes `plugin validate`. It has been tested outside Meridian with the dev server in `dev/`, which reads the real KB, runs `server.star` with the Starlark interpreter and shows the page with the same CSP as Cartographer 0.33.0. Criteria 1 to 5 are met and `d3-force` works in the sandbox. With 200 nodes the page computes the positions in about 0.2 seconds.

Version 0.1.1 translates the interface of 0.1.0 into English, with no other changes.

Since 2026-12-23, 0.1.1 has been installed on the maintainer's local Meridian, with `plugins_dir` in `C:\Users\Neko\cartographer-plugins`. The tools and the page work in the Atlas.

**Known limit: time.** On the real server every `kb.call` takes about 75 ms, whatever the tool, and `subgraph` makes one per node. The whole KB (24 nodes) takes about 2 seconds on an idle server and up to 9 under load. In proportion, 200 nodes would take from 15 to over 60 seconds, so they could exceed the maximum time of a call. Cartographer 0.33.0 has no suitable tool to read the links of several pages at once.

The `subgraph` export called from another plugin has yet to be tested.
