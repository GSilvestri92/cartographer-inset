# Il grafo si disegna in SVG con codice proprio, e d3-force calcola le posizioni

La pagina gira in sandbox, ogni suo file entra nel digest che l'utente approva, e lo stesso codice verrà copiato in Sextant. Disegniamo quindi il grafo con codice nostro in SVG e copiamo in `page/` solo `d3-force` (ISC) con le sue dipendenze `d3-quadtree`, `d3-dispatch` e `d3-timer`. Il limite di `max_nodes` rende SVG sufficiente, e il calcolo delle posizioni è la parte più delicata da riscrivere.

## Considered Options

- **Tutto codice nostro**: nessun codice di terzi, ma la simulazione delle forze sarebbe da scrivere e mantenere.
- **Una libreria completa come Cytoscape.js**: più funzioni pronte, ma molto più codice di terzi da approvare in due plugin.

## Consequences

`d3-force` è ancora da provare nella sandbox, con script classici. Se non funziona, questa decisione va rivista.
