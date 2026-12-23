# Inset

Inset shows the part of a KB's graph that surrounds the concepts chosen by the user.

## Language

**Seed**:
A concept the user chose as a starting point. Its distance is 0.
_Avoid_: root, origin, focus

**Distance**:
The minimum number of links, in either direction, between a node and the closest seed, without passing through a hub that is neither a seed nor expanded.
_Avoid_: level, hop

**Depth**:
The maximum distance the neighbourhood extends from the seeds.
_Avoid_: radius

**Neighbourhood**:
The set of nodes shown around the seeds, with all the edges that connect them to each other.
_Avoid_: view, subset

**Degree**:
The number of distinct concepts linked to a concept, in both directions, in the whole KB visible to the user.
_Avoid_: number of links

**Hub**:
A concept whose degree reaches the configured threshold. It appears in the neighbourhood but does not extend it, unless it is a seed or an expanded hub.
_Avoid_: central node

**Expanded hub**:
A hub whose direct neighbours the user asked to see, even beyond the depth.
_Avoid_: open hub

**Group**:
A maximal set of neighbourhood nodes connected to each other. It is named after the seeds it contains.
_Avoid_: component, cluster
