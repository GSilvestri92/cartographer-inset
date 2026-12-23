# cartographer-inset

Plugin Cartographer che mostra nell'Atlas solo il sottografo attorno ai concept scelti, senza modelli e a zero token.

Stato: progettazione. La cartella `plugin/` non esiste ancora: prima si chiudono le domande aperte di `docs/spec.md`.

## Prima di lavorare

- Leggi `docs/spec.md`: requisiti, manifest, vincoli verificati, criteri di accettazione e domande aperte.
- Decisioni: un ADR per file in `docs/adr/` (`NNNN-slug.md`). Termini del dominio: `GLOSSARY.md` alla radice, solo definizioni. Nascono durante il lavoro, con la skill `grill-with-docs`: non crearli vuoti.
- Gli ADR sono vincolanti. Se una richiesta ne contraddice uno, segnalalo prima di procedere. Se un ADR e la specifica divergono, vale l'ADR e la specifica va corretta.
- Per il comportamento di Cartographer consulta la documentazione della versione installata, mai la memoria: `cartographer docs graph_context query="<parole chiave>"`.

## Struttura

- `plugin/`: solo ciò che Cartographer installa, con `cartographer-plugin.yaml` alla sua radice. Ogni file qui dentro entra nel digest e obbliga a riapprovare il plugin.
- `docs/`, `GLOSSARY.md`, `AGENTS.md`, `.claude/`: fuori dal digest.
- `.claude/skills/`: skill di terzi, fissate da `skills-lock.json`. Non modificarle a mano.

## Comandi

```powershell
cartographer plugin validate plugin
```

Lanciala dopo ogni modifica a `plugin/`. È offline e non installa nulla.

## Regole

- L'approvazione di un plugin è dell'utente: mai `--yes` né `--approve-plugins` senza una sua richiesta esplicita per quel plugin.
- Non cambiare la configurazione di Meridian e non riavviarlo senza chiedere.
- Dichiara nel manifest il minimo dei permessi.
- Mai chiavi o token nei file o nei `settings`: solo variabili d'ambiente.
- Fine riga LF: il digest dipende dai byte.
- Documentazione in italiano; manifest, codice e descrizioni dei tool in inglese.
- La pagina gira in sandbox: niente rete, niente script in linea, niente moduli ES. Parla solo con i tool del proprio plugin registrati `atlas=True` e `writes=False`.
- `server.star` è un file solo, senza `load()`; Starlark non ha `while`, ricorsione né `try`.
- L'export `subgraph` è il contratto con Sextant: cambiarlo richiede una nuova versione del plugin.
