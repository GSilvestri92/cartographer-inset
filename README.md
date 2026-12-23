<div align="center">

# 🔎 Inset

**See only the part of the graph that matters.**

A [Cartographer](https://github.com/BeppeTemp/cartographer) plugin that adds to the Atlas a focused view<br>of the graph around the concepts you choose. No models, zero tokens.

![Version 0.1.3](https://img.shields.io/badge/version-0.1.3-2370cd)
![Cartographer 0.33.0 or later](https://img.shields.io/badge/cartographer-%E2%89%A5%200.33.0-6a4ce2)
![KB access: read-only](https://img.shields.io/badge/KB%20access-read--only-008a17)
[![MIT license](https://img.shields.io/badge/license-MIT-666666)](LICENSE)

<img src="docs/media/demo.gif" width="880" alt="Inset demo: two concepts are searched and added as seeds, forming two separate groups. At depth 2 the groups join through a hub, which is then expanded. A click on a node opens its page beside the graph.">

</div>

In cartography, an *inset* is the small box that enlarges one area of a map. This one does the same for a knowledge base: pick a few concepts and see how they connect.

## 🎬 What the demo shows

1. 🌱 **Pick a seed.** Search for *Checkout* and its linked pages appear.
2. 🧩 **Add another.** *Catalog search* has nothing in common with it yet, so you see two groups.
3. 🔭 **Go deeper.** At depth 2 the two groups meet at *Platform*.
4. 🕸️ **Open a hub.** *Platform* links to many pages, so it stays closed until you click **+**.
5. 📖 **Read.** Click a node to open its page beside the graph.

The bookshop in the demo is made up.

## ✨ Features

| | |
|---|---|
| 🌱 **Multiple seeds** | Start from one or more concepts, and add or remove them at any time. |
| 🔭 **Depth from 1 to 3** | Links count in both directions. |
| 🧩 **Groups** | Seeds that are not connected are drawn side by side, each group under its own name. |
| 🕸️ **Hubs under control** | Highly connected pages are shown but not expanded, so they don't flood the view. |
| 🎨 **Types at a glance** | Color and shape follow the concept's type, with a legend that also filters. |
| 📖 **Built-in reader** | Read a concept and follow its links without leaving the graph. |
| 🌗 **Light and dark** | The page follows the Atlas theme. |
| 🔒 **Read-only and sandboxed** | The plugin only asks to read the KB, and its page has no network access. |

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/dark.png">
  <img src="docs/media/light.png" width="720" alt="Inset with two seeds at depth 2 and the Checkout page open beside the graph">
</picture>
</div>

## 🚀 Try it without installing

You need [Go](https://go.dev/dl/) 1.26 or later and a browser. You don't need Cartographer or a KB.

```sh
git clone https://github.com/GSilvestri92/cartographer-inset.git
cd cartographer-inset
go run -C dev . -demo
```

Then open <http://127.0.0.1:8733> and search for `checkout`.

## 📦 Install

You need Cartographer 0.33.0 or later and access to the configuration of its server, Meridian.

1. **Copy the plugin** from the cloned repository to your plugins folder. The command prints the plugin's digest.

   ```sh
   cartographer plugin vendor plugin --to <plugins_dir>
   ```

2. **Approve it** by adding that digest to the Meridian configuration:

   ```yaml
   plugins_dir: <absolute path>
   plugins:
     inset:
       digest: <digest>
       kbs: [<your-kb>]
       atlas_page: true
   ```

3. **Restart Meridian** and open Inset in the Atlas.

To update, repeat the three steps: every version has a new digest.

## ⚙️ Settings

| Setting | Default | Meaning |
|---|---|---|
| `hub_degree` | `8` | Number of distinct linked pages from which a page is a hub. |
| `max_nodes` | `100` | Maximum number of nodes in one answer. Beyond it, the nodes closest to the seeds are kept and the page says the graph is incomplete. |

## 🛠️ Tools

| Tool | What it returns |
|---|---|
| `subgraph` | The nodes and links around the seeds. Also exported for other plugins. |
| `find` | Concepts that match a keyword search. |
| `read` | One concept: title, type, status, body and the ids it links to. |

> [!NOTE]
> ⏱️ **Large graphs are slow.** Inset makes one KB call per node, about 75 ms each on Cartographer 0.33.0. A 24-node graph takes about 2 seconds, and one of 100 nodes from 8 to about 40 seconds. If calls time out, set a longer `call_timeout` (up to `5m`) for the plugin in the Meridian configuration.

## 🧑‍💻 Development

| Command | What it does |
|---|---|
| `cartographer plugin validate plugin` | Checks the plugin, offline. |
| `go -C dev test .` | Tests `server.star` on made-up graphs. |
| `node --test "dev/*.test.mjs"` | Tests the page's scripts, with Node.js 22 or later. |
| `go run -C dev .` | Opens the page on your real KB, read-only. |
| `go run -C dev . -demo` | Opens the page on the demo KB. |

The dev server needs Chrome or another browser: the Claude app's browser pane blocks the page's files. GitHub runs both test suites on every pull request, but not `plugin validate`.

📚 Project documentation: [specification](docs/spec.md), [decisions](docs/adr/), [glossary](GLOSSARY.md), [changelog](CHANGELOG.md) and [rules for agents](AGENTS.md).

## 🧭 Related plugins

- **Sextant** (`cartographer-sextant`) depends on Inset and uses its `subgraph` export.
- **Almanac** (`cartographer-almanac`) is independent.

## 📄 License

[MIT](LICENSE). The files in `plugin/page/vendor/` are by Mike Bostock, under the [ISC license](plugin/page/vendor/LICENSE.txt). The skills in `.claude/skills/` come from [mattpocock/skills](https://github.com/mattpocock/skills) under the [MIT license](.claude/skills/LICENSE).
