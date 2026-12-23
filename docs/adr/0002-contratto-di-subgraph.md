# `subgraph` restituisce tutti gli archi tra i nodi visibili e taglia a turno tra i seed

`subgraph` è il contratto con Sextant, quindi cambiarlo richiede una nuova versione del plugin. Il server non conserva stato: seed, profondità e hub espansi arrivano a ogni chiamata.

- **Archi.** Restituisce ogni arco tra due nodi visibili, anche se entrambi sono alla distanza massima. I gruppi si calcolano su questi archi: due seed possono quindi stare nello stesso gruppo anche se distano più della profondità. Nascondere un link tra due pagine visibili sarebbe fuorviante.
- **Taglio.** Oltre `max_nodes` restano i nodi più vicini. A parità di distanza i seed prendono un nodo a turno, in ordine di id, così un seed molto collegato non lascia gli altri senza vicini. Ogni nodo tenuto conserva un percorso verso un seed. La risposta porta `truncated`, senza il totale: contarlo obbligherebbe a visitare ciò che si scarta.
- **Hub espansi.** Il parametro `expand` elenca gli hub di cui aggiungere i vicini diretti, anche oltre la profondità, senza proseguire da lì. Trasformarli in seed avrebbe portato con sé tutto il loro vicinato.

## Consequences

`graph_neighbors` restituisce id e distanze, non gli archi: serve una chiamata per ogni nodo visibile. Le stesse chiamate danno il grado, e quindi dicono quali nodi sono hub. Ogni chiamata costa circa 75 ms su Meridian 0.33.0: il tempo cresce con i nodi, vedi «Stato» nella specifica.
