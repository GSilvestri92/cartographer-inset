# Specifica di Inset

Fonte: [proposta di requisito](https://claude.ai/artifact/9ByRPAXPsr88goqcyyA1bZ#0c2df610-74ea), letta il 2026-12-23. Le parti segnate **Verifica** vengono dal controllo fatto lo stesso giorno sulla documentazione di Cartographer 0.33.0, la versione installata.

Inset disegna il vicinato di uno o più concept, senza modelli e a zero token. In cartografia l'inset è il riquadro che ingrandisce una zona della carta.

## Manifest

```yaml
schema: 2
name: inset
version: 0.1.0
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
  hub_degree: {type: int, description: "Links from which a page is a hub.", default: 8}
  max_nodes: {type: int, description: "Nodes per answer.", default: 200}
```

## Tool in `server.star`

Tutti in sola lettura e chiamabili dalla pagina.

| Tool | Parametri | Restituisce |
|---|---|---|
| `subgraph` | `seeds`, `depth` (1–3) | Nodi con tipo, distanza e componente; archi; numero di componenti; `truncated` |
| `find` | `query` | Risultati di `search`, con tipo e stato |
| `read` | `id` | Il concept, da leggere accanto al grafo |

`subgraph` è anche un `export`, così Sextant riusa la stessa logica.

## Requisiti

1. **Seed.** Si scelgono dalla ricerca della pagina, uno o più insieme. Si aggiungono e si tolgono a mano.
2. **Profondità.** 1 di default, 3 al massimo. I link valgono nei due sensi.
3. **Componenti.** Seed collegati entro la profondità scelta formano un grafo solo. Altrimenti si vedono gruppi affiancati, ognuno con il nome del suo seed.
4. **Hub.** Una pagina con almeno `hub_degree` link si disegna ma non si espande, salvo che sia un seed. Un clic su «espandi» la apre.
5. **Tipi.** I nodi sono colorati per `type`, con legenda e filtro.
6. **Lettura.** Il clic su un nodo apre il concept in un pannello della pagina.

La regola sugli hub è necessaria. La KB ha 24 concept, e con i seed `wedding/rsvp` e `risparmione/forecast` si ottiene:

| Profondità | Senza regola | Con `hub_degree: 8` |
|---|---|---|
| 1 | 5 nodi | 5 nodi |
| 2 | 18 nodi | 10 nodi |
| 3 | 23 nodi | 11 nodi |

Gli hub sono pagine `System`: `nekoland/nekoland` ha 11 link, `wedding/wedding` 9. Index e Map non compaiono tra i concept, quindi escluderli per tipo non servirebbe.

## Vincoli di piattaforma

**Verifica** su Cartographer 0.33.0:

- La pagina è `plugin/page/index.html` più file `.js` e `.css` propri: script classici, niente script in linea, `eval`, moduli ES o font web. Al massimo 200 file e 4 MiB.
- La pagina apre una `MessagePort` con un solo handshake (`cartographer:ready`, versione 2). Un messaggio pesa al massimo 64 KiB, con al massimo 8 richieste in volo. Lo stato va tenuto in un solo documento.
- Un tool restituisce al massimo 1 MiB di testo.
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
3. Con seed `wedding/rsvp` e `wedding/front-end` a profondità 1, mostra un grafo solo.

## Stato

Secondo la proposta, un prototipo minimo supera `plugin validate` e il suo script risponde su una copia locale della KB in meno di 0,2 secondi. Il prototipo non è in questo repo. La pagina con il grafo è da provare.

## Domande aperte

1. **Come convive con Sextant?** La proposta dice che Meridian esegue una chiamata alla volta *per plugin*, e chiede che Inset risponda mentre Sextant aspetta il modello. **Verifica:** la documentazione dice una alla volta *per processo*, per tutti i plugin insieme. Durante una risposta di Sextant, quindi, Inset aspetta o fallisce con `busy`. Il criterio non è raggiungibile sulla 0.33.0: va tolto, o serve una modifica al core.
2. **Come si disegna il grafo?** Codice proprio in SVG o canvas, oppure una libreria copiata in `page/`. Il codice sarà copiato anche in Sextant.
3. **Cosa succede oltre `max_nodes`?** La proposta prevede `truncated` ma non dice quali nodi restano.
