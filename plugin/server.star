"""Inset: the graph around one or more concepts, read-only."""

MAX_DEPTH = 3
PAGE = 1000  # the largest page graph_neighbors and concept_list accept


def _concepts():
    """Every visible concept by id, with its title, type and status."""
    found = {}
    offset = 0
    for _ in range(1000):
        page = kb.call("concept_list", limit = PAGE, offset = offset)
        for c in page["results"]:
            found[c["id"]] = c
        offset = page.get("next_offset")
        if not offset:
            break
    return found


def _links(id, cache, concepts):
    """The concepts linked with id, either way: sorted ids, degree, whether cut."""
    if id not in cache:
        answer = kb.call("graph_neighbors", id = id, direction = "both", depth = 1, limit = PAGE)
        ids = sorted([
            n["id"]
            for n in answer["neighbors"]
            if not n.get("missing") and n["id"] in concepts and n["id"] != id
        ])
        cut = bool(answer.get("truncated"))
        cache[id] = {"ids": ids, "degree": answer["total"] if cut else len(ids), "cut": cut}
    return cache[id]


def _unique_ids(value, name):
    if type(value) != "list":
        fail("%s must be a list of concept ids" % name)
    out = []
    for id in value:
        if type(id) != "string" or not id:
            fail("%s must be a list of concept ids" % name)
        if id not in out:
            out.append(id)
    return out


def _groups(ids, pairs):
    """Number the connected sets of visible nodes, in the order of ids."""
    neighbours = {id: [] for id in ids}
    for a, b in pairs:
        neighbours[a].append(b)
        neighbours[b].append(a)

    group = {}
    count = 0
    for start in ids:
        if start in group:
            continue
        group[start] = count
        frontier = [start]
        for _ in range(len(ids)):
            reached = []
            for id in frontier:
                for other in neighbours[id]:
                    if other not in group:
                        group[other] = count
                        reached.append(other)
            if not reached:
                break
            frontier = reached
        count += 1
    return group, count


def _validate(params):
    seeds = _unique_ids(params.get("seeds"), "seeds")
    expand = _unique_ids(params.get("expand") or [], "expand")
    depth = params.get("depth", 1)
    max_nodes = settings["max_nodes"]

    if not seeds:
        fail("seeds is empty: give at least one concept id")
    if type(depth) != "int" or depth < 1 or depth > MAX_DEPTH:
        fail("depth must be an integer from 1 to %d" % MAX_DEPTH)
    if len(seeds) > max_nodes:
        fail("%d seeds are more than max_nodes (%d)" % (len(seeds), max_nodes))

    concepts = _concepts()
    for id in seeds:
        if id not in concepts:
            fail("seed not found: %s" % id)
    return seeds, depth, expand, concepts


def _take_turns(queues, room):
    """Take one node per seed in id order each turn. Return owners and whether cut."""
    waiting = [sorted(queue) for queue in queues]
    position = [0 for _ in queues]
    chosen = {}
    for _ in range(max([len(ids) for ids in waiting])):
        for i, ids in enumerate(waiting):
            # Pass over what another seed took, so that no turn is lost.
            for at in range(position[i], len(ids)):
                position[i] = at + 1
                id = ids[at]
                if id in chosen:
                    continue
                if len(chosen) >= room:
                    return chosen, True
                chosen[id] = i
                break
    return chosen, False


def _walk(seeds, depth, expand, concepts):
    """Visit one level at a time. Expanded hubs add neighbours without walking on."""
    hub_degree = settings["hub_degree"]
    max_nodes = settings["max_nodes"]
    cache = {}
    distance = {id: 0 for id in seeds}  # distance shown
    walked = {id: 0 for id in seeds}  # distance at which the walk reached it
    owner = {id: i for i, id in enumerate(seeds)}
    truncated = False

    for level in range(depth + len(expand) + 1):
        queues = [{} for _ in seeds]
        for id in distance:
            walks = walked.get(id) == level and level < depth
            opens = distance[id] == level and id in expand
            if not walks and not opens:
                continue
            links = _links(id, cache, concepts)
            hub = links["degree"] >= hub_degree
            walks = walks and (not hub or id in seeds)
            if not walks and not (opens and hub):
                continue
            truncated = truncated or links["cut"]
            for other in links["ids"]:
                if other not in distance:
                    queues[owner[id]][other] = True
                # A walk from any seed counts, whichever seed takes the node.
                if walks and other not in walked:
                    walked[other] = level + 1

        chosen, cut = _take_turns(queues, max_nodes - len(distance))
        for id, i in chosen.items():
            distance[id] = level + 1
            owner[id] = i
        truncated = truncated or cut
        if truncated and len(distance) >= max_nodes:
            break
    return distance, cache, truncated


def _edges(distance, cache, concepts):
    # A link is known from both ends, unless the list of one end was cut.
    pairs = {}
    for id in distance:
        for other in _links(id, cache, concepts)["ids"]:
            if other in distance:
                pairs[(min(id, other), max(id, other))] = True
    return pairs


def _nodes(distance, cache, concepts, seeds, expand, group):
    hub_degree = settings["hub_degree"]
    nodes = []
    for id in distance:
        c = concepts[id]
        degree = cache[id]["degree"]
        nodes.append({
            "id": id,
            "title": c.get("title") or id,
            "type": c.get("type") or "",
            "distance": distance[id],
            "degree": degree,
            "group": group[id],
            "seed": id in seeds,
            "hub": degree >= hub_degree,
            "expanded": degree >= hub_degree and id in expand,
        })
    return nodes


def subgraph(params):
    seeds, depth, expand, concepts = _validate(params)
    distance, cache, truncated = _walk(seeds, depth, expand, concepts)
    pairs = _edges(distance, cache, concepts)
    group, groups = _groups(list(distance), pairs)
    return {
        "nodes": _nodes(distance, cache, concepts, seeds, expand, group),
        "edges": [{"source": a, "target": b} for a, b in sorted(pairs)],
        "groups": groups,
        "truncated": truncated,
    }


def find(params):
    query = params["query"].strip()
    if not query:
        fail("query is empty")

    # A probe from a search box, not a question the KB failed to answer.
    answer = kb.call("search", query = query, limit = 20, record_miss = False)
    return {"results": [
        {
            "id": r["id"],
            "title": r.get("title") or r["id"],
            "type": r.get("type") or "",
            "status": r.get("status") or "",
        }
        for r in answer["results"]
    ]}


def read(params):
    c = kb.call("concept_read", id = params["id"], full = True)
    out = kb.call("graph_neighbors", id = c["id"], direction = "out", depth = 1, limit = PAGE)
    meta = c.get("frontmatter") or {}
    return {
        "id": c["id"],
        "title": meta.get("title") or c["id"],
        "type": meta.get("type") or "",
        "status": meta.get("status") or "",
        "body": c.get("body") or "",
        "links": [n["id"] for n in out["neighbors"] if not n.get("missing")],
    }


IDS = {"type": "array", "items": {"type": "string"}}

SUBGRAPH = {
    "type": "object",
    "properties": {
        "seeds": IDS,
        "depth": {"type": "integer"},
        "expand": IDS,
    },
    "required": ["seeds"],
}

SUBGRAPH_HELP = (
    "The graph within depth links (1-3, default 1) of the seeds, either way: nodes with type, distance, degree and " +
    "group, and every link between them. A hub is shown but not walked through, unless it is a seed; expand lists hubs " +
    "whose direct neighbours to add. distance follows the walk, so it never passes through a hub that is not expanded. " +
    "truncated: true when max_nodes cut the answer."
)

tool("subgraph", subgraph, SUBGRAPH_HELP, params = SUBGRAPH, atlas = True)
export("subgraph", subgraph, SUBGRAPH_HELP, params = SUBGRAPH)

tool(
    "find",
    find,
    "Keyword search over concepts, with type and status.",
    params = {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]},
    atlas = True,
)

tool(
    "read",
    read,
    "One concept: title, type, status, body and the ids it links to.",
    params = {"type": "object", "properties": {"id": {"type": "string"}}, "required": ["id"]},
    atlas = True,
)
