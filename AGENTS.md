# cartographer-inset

A Cartographer plugin that shows in the Atlas only the subgraph around the chosen concepts, with no models and zero tokens.

Status: version 0.1.2 is ready; the maintainer's local Meridian still has 0.1.1. An update requires a new copy with `plugin vendor`, the new digest in the configuration and a restart, always at the user's request.

## Before you start

- Read `docs/spec.md`: requirements, manifest, verified constraints, acceptance criteria.
- Decisions: one ADR per file in `docs/adr/` (`NNNN-slug.md`). Domain terms: `GLOSSARY.md` at the root, definitions only. They are written as the work goes on, with the `grill-with-docs` skill: do not create them empty.
- ADRs are binding. If a request contradicts one, say so before going ahead. If an ADR and the specification disagree, the ADR wins and the specification must be corrected.
- For Cartographer's behaviour, consult the documentation of the installed version, never memory: `cartographer docs graph_context query="<keywords>"`.

## Structure

- `plugin/`: only what Cartographer installs, with `cartographer-plugin.yaml` at its root. Every file in here is part of the digest, so changing one means the plugin must be approved again.
- `plugin/page/vendor/`: `d3-force` and its dependencies, copied from npm. Do not edit them by hand.
- `dev/`: tests of `server.star` (Go) and of the page (`page.test.mjs`, Node.js), dev server and the demo's made-up KB (`demo.json`), in Go. Outside the digest.
- `docs/`, `GLOSSARY.md`, `AGENTS.md`, `.claude/`: outside the digest.
- `.claude/skills/`: third-party skills, pinned by `skills-lock.json`. Do not edit them by hand.

## Commands

```powershell
cartographer plugin validate plugin
```

Run it after every change to `plugin/`. It works offline and installs nothing.

```powershell
go -C dev test .
```

Runs `server.star` with the Starlark interpreter on made-up graphs: run it after every change to the script.

```powershell
node --test dev/page.test.mjs
```

Runs the page's scripts on an imitation of the DOM: run it after every change to `plugin/page/`. GitHub runs both suites on every pull request (`.github/workflows/test.yml`), but not `plugin validate`.

```powershell
go run -C dev .
```

Serves the sandboxed page on `http://127.0.0.1:8733`, with the real KB read-only and without approving the plugin. It needs Chrome or another browser: the browser pane of the Claude app blocks the page's files. With `-demo` it uses the made-up KB, without Cartographer: the README's images and GIF (`docs/media/`) come from there, never from the real KB.

## Rules

- Approving a plugin is up to the user: never use `--yes` or `--approve-plugins` without their explicit request for that plugin.
- Do not change Meridian's configuration or restart it without asking.
- Declare the minimum permissions in the manifest.
- Never put keys or tokens in files or in `settings`: environment variables only.
- LF line endings: the digest depends on the bytes.
- Everything in the repository is in English: documentation, interface, manifest, code and tool descriptions.
- The page runs in a sandbox: no network, no inline scripts, no ES modules. It talks only to its own plugin's tools registered with `atlas=True` and `writes=False`.
- `server.star` is a single file, without `load()`; Starlark has no `while`, recursion or `try`.
- The `subgraph` export is the contract with Sextant: changing it requires a new version of the plugin.
