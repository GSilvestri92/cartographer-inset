# `subgraph` returns every edge between visible nodes and cuts by taking turns among the seeds

`subgraph` is the contract with Sextant, so changing it requires a new version of the plugin. The server keeps no state: seeds, depth and expanded hubs arrive with every call.

- **Edges.** It returns every edge between two visible nodes, even if both are at the maximum distance. Groups are computed on these edges, so two seeds can be in the same group even if they are farther apart than the depth. Hiding a link between two visible pages would be misleading.
- **Cut.** Beyond `max_nodes`, the closest nodes are kept. At equal distance the seeds take one node each in turn, in id order, so a highly connected seed does not leave the others without neighbours. Every node that is kept still has a path to a seed. The answer carries `truncated`, without the total: counting it would mean visiting what is discarded.
- **Expanded hubs.** The `expand` parameter lists the hubs whose direct neighbours are added, even beyond the depth, without going on from there. Turning them into seeds would have brought in their whole neighbourhood.
- **Distance.** It is counted along the walk, so it does not pass through a hub that is not expanded, even if that way is shorter and its links are drawn. This is the distance that `depth` limits.

## Consequences

`graph_neighbors` returns ids and distances, not edges, so one call is needed for each visible node. The same calls give the degree, and therefore tell which nodes are hubs. Each call takes about 75 ms on Meridian 0.33.0, so the time grows with the number of nodes: see "Status" in the specification.
