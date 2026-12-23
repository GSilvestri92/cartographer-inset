# Inset

Inset mostra la parte del grafo di una KB che sta attorno ai concept scelti dall'utente.

## Language

**Seed**:
Un concept scelto dall'utente come punto di partenza. Ha distanza 0.
_Avoid_: radice, origine, focus

**Distanza**:
Il numero minimo di link, in qualunque verso, tra un nodo e il seed più vicino.
_Avoid_: livello, hop

**Profondità**:
La distanza massima a cui il vicinato si estende dai seed.
_Avoid_: raggio

**Vicinato**:
L'insieme dei nodi mostrati attorno ai seed, con tutti gli archi che li collegano tra loro.
_Avoid_: vista, sottoinsieme

**Grado**:
Il numero di concept distinti collegati a un concept, nei due sensi, in tutta la KB visibile all'utente.
_Avoid_: numero di link

**Hub**:
Un concept il cui grado raggiunge la soglia configurata. Compare nel vicinato, ma non lo estende, salvo che sia un seed o un hub espanso.
_Avoid_: nodo centrale

**Hub espanso**:
Un hub di cui l'utente ha chiesto di vedere i vicini diretti, anche oltre la profondità.
_Avoid_: hub aperto

**Gruppo**:
Un insieme massimale di nodi del vicinato collegati tra loro. Prende il nome dai seed che contiene.
_Avoid_: componente, cluster
