# The graph is drawn in SVG with our own code, and d3-force computes the positions

The page runs in a sandbox, each of its files is part of the digest the user approves, and the same code will be copied into Sextant. So we draw the graph with our own SVG code, and copy into `page/` only `d3-force` (ISC) and its dependencies `d3-quadtree`, `d3-dispatch` and `d3-timer`. The `max_nodes` limit makes SVG sufficient, and computing the positions is the hardest part to rewrite well.

## Considered Options

- **All our own code**: no third-party code, but we would have to write and maintain the force simulation.
- **A complete library such as Cytoscape.js**: more features ready to use, but much more third-party code to approve in two plugins.

## Consequences

The `d3-force` files are in `plugin/page/vendor/`, copied from the npm packages unchanged and not minified, so whoever approves the plugin can read them. Tested on 2026-12-23 with the CSP of Cartographer 0.33.0, they work as classic scripts.

`graph.js` knows nothing of Inset's page or tools: Sextant copies it as it is, with `vendor/` and two parts of `style.css`: "Graph" and the `:root` blocks with the colours it uses.
