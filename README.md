# cartographer-inset

Plugin per [Cartographer](https://github.com/BeppeTemp/cartographer): una vista dell'Atlas che mostra solo il sottografo attorno ai concept scelti.

**Stato: progettazione.** Non c'è ancora un plugin da installare.

## Documentazione

- [Specifica](docs/spec.md): requisiti, vincoli, criteri di accettazione.
- [AGENTS.md](AGENTS.md): regole e comandi per gli agenti (`CLAUDE.md` lo importa).
- `docs/adr/` e `GLOSSARY.md`: decisioni e termini. Compaiono con la prima decisione e il primo termine risolti.

## Lavorare al progetto

Serve Cartographer 0.33.0 o successivo. Le decisioni di progetto sono chiuse e stanno in [docs/adr/](docs/adr/), i termini in [GLOSSARY.md](GLOSSARY.md). Il prossimo passo è scrivere `plugin/`.

Le skill sono in `.claude/skills/`, da [mattpocock/skills](https://github.com/mattpocock/skills), fissate da `skills-lock.json`.

## Plugin collegati

- **Sextant** (`cartographer-sextant`) dipende da Inset e ne usa l'export `subgraph`.
- **Almanac** (`cartographer-almanac`) è indipendente.
