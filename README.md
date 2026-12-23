# cartographer-inset

Plugin per [Cartographer](https://github.com/BeppeTemp/cartographer): una vista dell'Atlas che mostra solo il sottografo attorno ai concept scelti.

**Stato: 0.1.0**, installata e provata su un Meridian locale.

## Documentazione

- [Specifica](docs/spec.md): requisiti, vincoli, criteri di accettazione.
- [AGENTS.md](AGENTS.md): regole e comandi per gli agenti (`CLAUDE.md` lo importa).
- `docs/adr/` e `GLOSSARY.md`: decisioni e termini.

## Lavorare al progetto

Serve Cartographer 0.33.0 o successivo. Le decisioni di progetto sono chiuse e stanno in [docs/adr/](docs/adr/), i termini in [GLOSSARY.md](GLOSSARY.md). Serve Go per i test e il server di prova: i comandi sono in [AGENTS.md](AGENTS.md).

Le skill sono in `.claude/skills/`, da [mattpocock/skills](https://github.com/mattpocock/skills), fissate da `skills-lock.json`.

## Plugin collegati

- **Sextant** (`cartographer-sextant`) dipende da Inset e ne usa l'export `subgraph`.
- **Almanac** (`cartographer-almanac`) è indipendente.

## Licenza

[MIT](LICENSE). I file in `plugin/page/vendor/` sono di Mike Bostock, con [licenza ISC](plugin/page/vendor/LICENSE.txt). Le skill in `.claude/skills/` seguono la licenza del loro repository.
