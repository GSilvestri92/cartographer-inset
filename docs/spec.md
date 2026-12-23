# Specifica di Inset

Fonte: [proposta di requisito](https://claude.ai/artifact/9ByRPAXPsr88goqcyyA1bZ#0c2df610-74ea), letta il 2026-12-23. Le parti segnate **Verifica** vengono dal controllo fatto lo stesso giorno sulla documentazione di Cartographer 0.33.0, la versione installata.

Inset disegna il vicinato di uno o più concept, senza modelli e a zero token. In cartografia l'inset è il riquadro che ingrandisce una zona della carta.

I termini sono definiti in [GLOSSARY.md](../GLOSSARY.md), le decisioni in [adr/](adr/).

## Manifest

```yaml
schema: 2
name: inset
version: 0.1.1
display_name: Inset
description: A focused view of the graph around one or more concepts.
cartographer: ">=0.33.0"
components:
  server:
    sdk: {scripts: 1}
    permissions: {kb: read}
  atlas:
    sdk: {page: 1}
settings:
  hub_degree: {type: int, description: "Distinct linked pages from which a page is a hub.", default: 8}
  max_nodes: {type: int, description: "Nodes per answer.", default: 200}
```

## Tool in `server.star`

Tutti in sola lettura e chiamabili dalla pagina.

| Tool | Parametri | Restituisce |
|---|---|---|
| `subgraph` | `seeds`, `depth` (1–3), `expand` (hub espansi, facoltativo) | Nodi con tipo, distanza, grado, gruppo e se sono hub; archi; numero di gruppi; `truncated` |
| `find` | `query` | Risultati di `search`, con tipo e stato |
| `read` | `id` | Il concept, da leggere accanto al grafo |

`subgraph` è anche un `export`, così Sextant riusa la stessa logica. Il contratto è in [ADR 0002](adr/0002-contratto-di-subgraph.md):

- Restituisce tutti gli archi tra i nodi visibili, anche tra due nodi alla distanza massima.
- Oltre `max_nodes` restano i nodi più vicini. A parità di distanza i seed prendono un nodo a turno, in ordine di id.
- I vicini degli hub in `expand` contano in `max_nodes`.
- I link verso pagine inesistenti si scartano e non contano nel grado.
- Un seed inesistente, o più seed di `max_nodes`, è un errore esplicito.

## Requisiti

1. **Seed.** Si scelgono dalla ricerca della pagina, uno o più insieme. Si aggiungono e si tolgono a mano.
2. **Profondità.** 1 di default, 3 al massimo. I link valgono nei due sensi.
3. **Gruppi.** Seed collegati attraverso i nodi visibili formano un gruppo solo. Altrimenti si vedono gruppi affiancati, ognuno con il nome dei suoi seed.
4. **Hub.** Una pagina di grado almeno `hub_degree` si disegna ma non si espande, salvo che sia un seed. Un clic su «Expand» mostra i suoi vicini diretti, anche oltre la profondità scelta, senza proseguire da lì. Un secondo clic la richiude.
5. **Tipi.** I nodi hanno colore e forma secondo il `type`, con legenda e filtro. Dal nono tipo in poi sono cerchi grigi.
6. **Lettura.** Il clic su un nodo apre il concept in un pannello della pagina.
7. **Grafo incompleto.** Se la risposta è `truncated`, la pagina lo dice.
8. **Attesa.** Mentre una chiamata aspetta, il grafo già disegnato resta usabile e la pagina mostra un avviso. Se la chiamata fallisce, compare «Retry».

Il grafo si disegna in SVG con codice proprio, e `d3-force` calcola le posizioni: [ADR 0001](adr/0001-svg-proprio-con-d3-force.md).

La regola sugli hub è necessaria. La KB ha 24 concept, e con i seed `wedding/rsvp` e `risparmione/forecast` si ottiene:

| Profondità | Senza regola | Con `hub_degree: 8` |
|---|---|---|
| 1 | 5 nodi | 5 nodi |
| 2 | 18 nodi | 10 nodi |
| 3 | 23 nodi | 11 nodi |

**Verifica:** ricalcolata il 2026-12-23 sulla KB, la tabella torna. Gli hub sono quattro pagine `System`: `nekoland/nekoland` ha grado 11; `wedding/wedding`, `nekoland/release-pipeline` e `nekoland/wedding-michela-e-giulio` hanno grado 9. Index e Map non compaiono tra i concept, quindi escluderli per tipo non servirebbe.

## Vincoli di piattaforma

**Verifica** su Cartographer 0.33.0:

- La pagina è `plugin/page/index.html` più file `.js` e `.css` propri: script classici, niente script in linea, `eval`, moduli ES o font web. Al massimo 200 file e 4 MiB.
- La pagina apre una `MessagePort` con un solo handshake (`cartographer:ready`, versione 2). Un messaggio pesa al massimo 64 KiB, con al massimo 8 richieste in volo. Lo stato va tenuto in un solo documento.
- Un tool restituisce al massimo 1 MiB di testo.
- Gli script dei plugin girano uno alla volta per processo, per tutti i plugin insieme. Mentre Sextant aspetta il modello, Inset aspetta fino al proprio `call_timeout` e poi fallisce con `busy`. La proposta chiedeva che rispondesse comunque: non è raggiungibile senza una modifica al core, quindi il criterio è tolto e vale il requisito 8.
- `graph_neighbors` restituisce id e distanze, non gli archi: `subgraph` lo chiama una volta per ogni nodo visibile.
- Al cambio di KB l'Atlas rimonta la pagina, quindi lo stato si perde.

## Fuori portata

Richiedono una modifica al core, da proporre su [BeppeTemp/cartographer](https://github.com/BeppeTemp/cartographer): filtrare o ricolorare il grafo 3D principale, partire dal nodo selezionato nell'Atlas o aprire lì un concept, condividere una vista con un link.

## Repository e installazione

Il plugin sta in `plugin/` e non alla radice, perché Cartographer include nel digest anche i file che non riconosce: con il plugin alla radice, ogni modifica alla documentazione obbligherebbe a riapprovarlo. In cambio si installa dalla cartella clonata e non da un URL git, che vuole il manifest alla radice.

```yaml
plugins_dir: <cartella assoluta>
plugins:
  inset:
    digest: <digest>
    kbs: [cartographer-kb]
    atlas_page: true
```

`cartographer plugin vendor plugin --to <plugins_dir>` copia il plugin e stampa il digest. Ogni aggiornamento cambia il digest e richiede il riavvio di Meridian.

## Criteri di accettazione

1. `cartographer plugin validate plugin` passa.
2. Con seed `wedding/rsvp` e `risparmione/forecast` a profondità 1, mostra due gruppi separati.
3. Con seed `wedding/rsvp` e `wedding/front-end` a profondità 1, mostra un gruppo solo.
4. Con seed `wedding/rsvp` e `risparmione/forecast` a profondità 2 e `hub_degree: 8`, mostra 10 nodi.
5. Oltre `max_nodes` ogni seed resta, i vicini sono divisi a turno e la pagina avvisa che il grafo è incompleto.

## Stato

La versione 0.1.1 è scritta e supera `plugin validate`. È provata fuori da Meridian con il server di prova in `dev/`, che legge la KB vera, esegue `server.star` con l'interprete Starlark e mostra la pagina con la stessa CSP di Cartographer 0.33.0. I criteri da 1 a 5 sono soddisfatti e `d3-force` funziona nella sandbox. Con 200 nodi la pagina calcola le posizioni in circa 0,2 secondi.

La 0.1.1 traduce in inglese l'interfaccia della 0.1.0, senza altre modifiche.

Dal 2026-12-23 la 0.1.0 è installata sul Meridian locale, con `plugins_dir` in `C:\Users\Neko\cartographer-plugins`. Tool e pagina funzionano nell'Atlas.

**Limite noto: il tempo.** Sul server vero ogni `kb.call` richiede circa 75 ms, qualunque sia il tool, e `subgraph` ne fa una per nodo. Tutta la KB (24 nodi) richiede circa 2 secondi a server scarico e fino a 9 sotto carico. In proporzione, 200 nodi richiederebbero da 15 a oltre 60 secondi, quindi potrebbero superare il tempo massimo di una chiamata. Cartographer 0.33.0 non ha un tool adatto a leggere i link di più pagine in una volta.

Resta da provare l'export `subgraph` chiamato da un altro plugin.
