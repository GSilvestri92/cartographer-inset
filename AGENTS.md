# cartographer-inset

Plugin Cartographer che mostra nell'Atlas solo il sottografo attorno ai concept scelti, senza modelli e a zero token.

Stato: la versione 0.1.1 è nel repository; sul Meridian locale è installata la 0.1.0. Un aggiornamento richiede una nuova copia con `plugin vendor`, il nuovo digest nella configurazione e un riavvio, sempre su richiesta dell'utente.

## Prima di lavorare

- Leggi `docs/spec.md`: requisiti, manifest, vincoli verificati, criteri di accettazione.
- Decisioni: un ADR per file in `docs/adr/` (`NNNN-slug.md`). Termini del dominio: `GLOSSARY.md` alla radice, solo definizioni. Nascono durante il lavoro, con la skill `grill-with-docs`: non crearli vuoti.
- Gli ADR sono vincolanti. Se una richiesta ne contraddice uno, segnalalo prima di procedere. Se un ADR e la specifica divergono, vale l'ADR e la specifica va corretta.
- Per il comportamento di Cartographer consulta la documentazione della versione installata, mai la memoria: `cartographer docs graph_context query="<parole chiave>"`.

## Struttura

- `plugin/`: solo ciò che Cartographer installa, con `cartographer-plugin.yaml` alla sua radice. Ogni file qui dentro entra nel digest e obbliga a riapprovare il plugin.
- `plugin/page/vendor/`: `d3-force` e dipendenze, copiate da npm. Non modificarle a mano.
- `dev/`: test di `server.star`, server di prova e KB inventata della demo (`demo.json`), in Go. Fuori dal digest.
- `docs/`, `GLOSSARY.md`, `AGENTS.md`, `.claude/`: fuori dal digest.
- `.claude/skills/`: skill di terzi, fissate da `skills-lock.json`. Non modificarle a mano.

## Comandi

```powershell
cartographer plugin validate plugin
```

Lanciala dopo ogni modifica a `plugin/`. È offline e non installa nulla.

```powershell
go -C dev test .
```

Esegue `server.star` con l'interprete Starlark su grafi finti: lanciala dopo ogni modifica allo script.

```powershell
go run -C dev .
```

Apre su `http://127.0.0.1:8733` la pagina in sandbox, con la KB vera in sola lettura e senza approvare il plugin. Serve Chrome o un altro browser: il pannello browser dell'app Claude blocca i file della pagina. Con `-demo` usa la KB inventata, senza Cartographer: immagini e GIF del README (`docs/media/`) vengono da lì, mai dalla KB vera.

## Regole

- L'approvazione di un plugin è dell'utente: mai `--yes` né `--approve-plugins` senza una sua richiesta esplicita per quel plugin.
- Non cambiare la configurazione di Meridian e non riavviarlo senza chiedere.
- Dichiara nel manifest il minimo dei permessi.
- Mai chiavi o token nei file o nei `settings`: solo variabili d'ambiente.
- Fine riga LF: il digest dipende dai byte.
- Documentazione in italiano, tranne `README.md` in inglese; interfaccia, manifest, codice e descrizioni dei tool in inglese.
- La pagina gira in sandbox: niente rete, niente script in linea, niente moduli ES. Parla solo con i tool del proprio plugin registrati `atlas=True` e `writes=False`.
- `server.star` è un file solo, senza `load()`; Starlark non ha `while`, ricorsione né `try`.
- L'export `subgraph` è il contratto con Sextant: cambiarlo richiede una nuova versione del plugin.
