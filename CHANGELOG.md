# Changelog

## 0.1.2 (2026-12-23)

- The waiting notice no longer stays on after a cancelled call, and calls that no longer matter are not sent.
- `max_nodes` is 100 by default, no longer 200.
- `read` also returns `links`. The panel opens relative Markdown links and wiki links inside tables, and shows nested and spaced lists correctly.
- A new graph that would fall outside the view is fitted to it, and the keyboard focus survives a redraw.
- The `subgraph` export returns the same answers; only its description says how the distance is counted.
