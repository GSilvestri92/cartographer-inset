# cartographer-inset

- Requirements and platform constraints: [docs/spec.md](docs/spec.md).
- Decisions: [docs/adr/](docs/adr/). ADRs are binding and win over the spec; flag conflicts first.
- Domain terms: [GLOSSARY.md](GLOSSARY.md).
- Commands: "Development" in [README.md](README.md).
- Cartographer's behaviour: `cartographer docs graph_context query="<keywords>"`, never memory.

## Rules

- After a change to `plugin/`, run `cartographer plugin validate plugin` and both test suites.
- Every file in `plugin/` is part of the digest: a change needs a new approval.
- Never use `--yes` or `--approve-plugins`, change Meridian's configuration, or restart it without the user's explicit request.
- Do not edit `plugin/page/vendor/` or `.claude/skills/` by hand.
- Changing the `subgraph` export needs a new plugin version.
- Minimum permissions in the manifest; secrets only in environment variables.
- README media come from `-demo`, never from the real KB.
- English only, LF line endings.
