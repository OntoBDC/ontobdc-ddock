/** Python that builds the ontology index and runs SPARQL against the open container. */
export const GRAPH_QUERY_PYTHON = `
import csv, json, re
from pathlib import Path
from rdflib import Graph, Literal, URIRef, Namespace
from rdflib.namespace import RDF, RDFS, OWL, SKOS, DCTERMS, XSD

CONTAINER = Path(CONTAINER_PATH)
OPERATION = OPERATION_NAME
SPARQL = SPARQL_TEXT

FACADE = Namespace("http://datacenter.app.br/ontology/tool/ontobdc/facade/ns.ttl#")
SCHEMA = Namespace("http://schema.org/")
OBDC = Namespace("http://datacenter.app.br/ontology/tool/ontobdc/core/ns.ttl#")
AECO = Namespace("http://datacenter.app.br/ontology/domain/aeco/core/schema.ttl#")
IFC = Namespace("https://standards.buildingsmart.org/IFC/DEV/IFC4/FINAL/OWL#")

LABELS = (RDFS.label, SKOS.prefLabel, SKOS.altLabel, SCHEMA.name, DCTERMS.identifier)

def local_name(iri):
    text = str(iri)
    cut = max(text.rfind("#"), text.rfind("/"))
    return text if cut < 0 else text[cut + 1:]

_ONTOLOGY = None

def load_ontology():
    global _ONTOLOGY
    if _ONTOLOGY is not None:
        return _ONTOLOGY
    graph = Graph()
    try:
        import brasidatacenter
        root = Path(brasidatacenter.__file__).resolve().parent / "ontology"
        if root.is_dir():
            for path in root.rglob("*.ttl"):
                try:
                    graph.parse(path)
                except Exception as error:
                    raise RuntimeError(f"The ontology file {path} could not be read: {error}") from error
    except ImportError as error:
        raise RuntimeError("The brasidatacenter package is not installed, so the ontology cannot be read.") from error
    try:
        import infobim
        root = Path(infobim.__file__).resolve().parent
        for path in root.rglob("*.ttl"):
            try:
                graph.parse(path)
            except Exception as error:
                raise RuntimeError(f"The ontology file {path} could not be read: {error}") from error
    except ImportError:
        pass
    _ONTOLOGY = graph
    return graph

def parse_ttl(graph, path):
    try:
        graph.parse(path)
    except Exception as error:
        raise RuntimeError(f"The graph file {path} could not be read: {error}") from error

def facade_fields(path):
    graph = Graph()
    parse_ttl(graph, path)
    fields = []
    for field in graph.subjects(RDF.type, FACADE.FacadeField):
        identifier = graph.value(field, SCHEMA.identifier)
        mapped = graph.value(field, FACADE.mapsToResource) or graph.value(field, FACADE.mapsToProperty)
        if identifier is None or mapped is None:
            continue
        fields.append({
            "id": str(identifier),
            "property": str(mapped),
            "multivalued": str(graph.value(field, FACADE.isMultivalued) or "false").lower() == "true",
            "references": graph.value(field, FACADE.hasResourceFacade) is not None,
        })
    types = [str(item) for item in graph.objects(None, FACADE.isFacadeOf)]
    return fields, types

def newest_csv(dataset):
    folder = dataset / "payload" / "document"
    if not folder.is_dir():
        return None
    files = sorted(folder.glob("*_Dataset_*.csv"))
    return files[-1] if files else None

def find_facade(dataset, ontology, types):
    for candidate in [
        dataset / "payload" / "linkset" / "dataset_facade.ttl",
        dataset / ".__ontobdc__" / "facade.ttl",
    ]:
        if candidate.is_file():
            fields, facade_types = facade_fields(candidate)
            if any(item != str(OBDC.EntityDataset) for item in facade_types) or any(field["id"] == "global_id" for field in fields):
                return candidate
    wanted = {URIRef(item) for item in types}
    specific = wanted - {OBDC.DataEntity, OBDC.EntityDataset}
    search = specific or wanted
    best = None
    best_score = 0
    for facade in ontology.subjects(FACADE.isFacadeOf, None):
        declared = set(ontology.objects(facade, FACADE.isFacadeOf))
        score = len(declared & search)
        if score > best_score:
            best = facade
            best_score = score
    return best

def facade_fields_of(source, ontology):
    if isinstance(source, Path):
        return facade_fields(source)
    graph = ontology
    fields = []
    for field in graph.objects(source, FACADE.hasFacadeField):
        identifier = graph.value(field, SCHEMA.identifier)
        mapped = graph.value(field, FACADE.mapsToResource) or graph.value(field, FACADE.mapsToProperty)
        if identifier is None or mapped is None:
            continue
        fields.append({
            "id": str(identifier),
            "property": str(mapped),
            "multivalued": str(graph.value(field, FACADE.isMultivalued) or "false").lower() == "true",
            "references": graph.value(field, FACADE.hasResourceFacade) is not None or str(mapped) == str(OBDC.relatedEntity),
        })
    types = [str(item) for item in graph.objects(source, FACADE.isFacadeOf)]
    return fields, types

def entity_iri(global_id):
    return URIRef(f"urn:ontobdc:entity/{global_id}")

def lift_container(graph, ontology):
    if not CONTAINER.is_dir():
        raise RuntimeError(f"The container folder {CONTAINER} is not in the runtime.")
    ids = {}
    for path in CONTAINER.rglob("*.ttl"):
        if path.name in {"context.ttl"}:
            continue
        parse_ttl(graph, path)
    for dataset in CONTAINER.iterdir():
        if not dataset.is_dir() or dataset.name.startswith("."):
            continue
        csv_path = newest_csv(dataset)
        dataset_ttl = dataset / ".__ontobdc__" / "dataset.ttl"
        types = []
        if dataset_ttl.is_file():
            meta = Graph()
            parse_ttl(meta, dataset_ttl)
            types = [str(item) for item in meta.objects(None, RDF.type) if str(item) not in {str(OWL.Ontology), str(OBDC.EntityDataset)}]
        fields = []
        facade_path = find_facade(dataset, ontology, types)
        if facade_path:
            fields, facade_types = facade_fields_of(facade_path, ontology)
            if facade_types:
                types = facade_types
        if csv_path is None:
            continue
        with csv_path.open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        type_field = next((field for field in fields if field["property"] == str(RDF.type)), None)
        id_field = next((field for field in fields if field["id"] == "global_id"), None)
        for row in rows:
            global_id = (row.get("global_id") or "").strip()
            if not global_id:
                continue
            subject = entity_iri(global_id)
            ids[global_id] = subject
            graph.add((subject, DCTERMS.identifier, Literal(global_id)))
            graph.add((subject, RDF.type, OBDC.DataEntity))
            for type_iri in types:
                graph.add((subject, RDF.type, URIRef(type_iri)))
            if type_field:
                token = (row.get(type_field["id"]) or "").strip()
                if token:
                    graph.add((subject, URIRef("urn:ontobdc:typeToken"), Literal(token)))
            for field in fields:
                raw = (row.get(field["id"]) or "").strip()
                if not raw or field["id"] == "global_id":
                    continue
                values = [part.strip() for part in raw.split("|") if part.strip()] if field["multivalued"] or "|" in raw else [raw]
                for value in values:
                    if field["property"] == str(RDF.type):
                        graph.add((subject, URIRef("urn:ontobdc:typeToken"), Literal(value)))
                    elif field["references"] or field["property"] == str(OBDC.relatedEntity):
                        graph.add((subject, OBDC.relatedEntity, Literal(value)))
                    else:
                        graph.add((subject, URIRef(field["property"]), Literal(value)))
    # Resolve type tokens such as "issue" to the class that has that identifier.
    for subject, token in list(graph.subject_objects(URIRef("urn:ontobdc:typeToken"))):
        for cls in graph.subjects(DCTERMS.identifier, Literal(str(token))):
            graph.add((subject, RDF.type, cls))
        graph.remove((subject, URIRef("urn:ontobdc:typeToken"), token))
    # Resolve related global ids to entity IRIs, including IFC subjects already in the graph.
    for subject, obj in list(graph.subject_objects(OBDC.relatedEntity)):
        text = str(obj)
        if text.startswith("urn:") or text.startswith("http"):
            continue
        target = ids.get(text)
        if target is None:
            for candidate, ident in graph.subject_objects(DCTERMS.identifier):
                if str(ident) == text:
                    target = candidate
                    break
        if target is None:
            for candidate, ident in graph.subject_objects(IFC.globalId_IfcRoot):
                if str(ident) == text:
                    target = candidate
                    break
        if target is not None:
            graph.remove((subject, OBDC.relatedEntity, obj))
            graph.add((subject, OBDC.relatedEntity, target))
            graph.add((target, OBDC.relatedEntity, subject))
    return graph

def surfaces_of(graph, term):
    found = []
    for predicate in LABELS:
        for value in graph.objects(term, predicate):
            found.append({"text": str(value), "language": getattr(value, "language", None)})
    name = local_name(term)
    found.append({"text": name, "language": None})
    spaced = re.sub(r"([a-z])([A-Z])", lambda match: match.group(1) + " " + match.group(2), name)
    if spaced != name:
        found.append({"text": spaced, "language": None})
    return found

def class_parents(graph, term):
    return [str(parent) for parent in graph.objects(term, RDFS.subClassOf) if isinstance(parent, URIRef)]

def ifc_bindings(graph):
    found = {}
    for restriction in graph.subjects(OWL.onProperty, AECO.bindsIfcElementFor):
        target = graph.value(restriction, OWL.hasValue)
        if target is None:
            continue
        classes = found.setdefault(str(target), [])
        for binding in graph.subjects(RDFS.subClassOf, restriction):
            for parent in graph.objects(binding, RDFS.subClassOf):
                text = str(parent)
                name = local_name(text)
                if name.startswith("Ifc") and name != "IfcElementBinding" and text not in classes:
                    classes.append(text)
    return found

def build_index(graph):
    terms = []
    seen = set()
    classes = set(graph.subjects(RDF.type, OWL.Class)) | set(graph.subjects(RDF.type, RDFS.Class))
    properties = set(graph.subjects(RDF.type, OWL.ObjectProperty)) | set(graph.subjects(RDF.type, OWL.DatatypeProperty)) | set(graph.subjects(RDF.type, RDF.Property))
    bindings = ifc_bindings(graph)
    for term in classes:
        if not isinstance(term, URIRef) or str(term) in seen:
            continue
        seen.add(str(term))
        terms.append({
            "iri": str(term),
            "kind": "class",
            "surfaces": surfaces_of(graph, term),
            "domain": [],
            "range": [],
            "parents": class_parents(graph, term),
            "ifcClasses": bindings.get(str(term), []),
        })
    edges = []
    for term in properties:
        if not isinstance(term, URIRef) or str(term) in seen:
            continue
        seen.add(str(term))
        domains = [str(item) for item in graph.objects(term, RDFS.domain) if isinstance(item, URIRef)]
        ranges = [str(item) for item in graph.objects(term, RDFS.range) if isinstance(item, URIRef)]
        terms.append({
            "iri": str(term),
            "kind": "property",
            "surfaces": surfaces_of(graph, term),
            "domain": domains,
            "range": ranges,
            "parents": [str(parent) for parent in graph.objects(term, RDFS.subPropertyOf) if isinstance(parent, URIRef)],
            "ifcClasses": [],
        })
        for domain in domains or [str(OBDC.DataEntity)]:
            for range_ in ranges or [str(OBDC.DataEntity)]:
                edges.append({"property": str(term), "domain": domain, "range": range_})
    for term in graph.subjects(DCTERMS.identifier, None):
        if not isinstance(term, URIRef) or str(term) in seen:
            continue
        if (term, RDF.type, OWL.Class) in graph or (term, RDF.type, RDFS.Class) in graph:
            continue
        seen.add(str(term))
        terms.append({
            "iri": str(term),
            "kind": "individual",
            "surfaces": surfaces_of(graph, term),
            "domain": [],
            "range": [],
            "parents": [],
            "ifcClasses": [],
        })
    return {"terms": terms, "edges": edges, "containerOpen": True}

def run_sparql(graph, sparql):
    result = graph.query(sparql)
    columns = [str(var) for var in result.vars] if result.vars else []
    rows = []
    if result.type == "SELECT":
        for row in result:
            item = {}
            for column in columns:
                value = row[column]
                item[column] = "" if value is None else str(value)
            rows.append(item)
    elif result.type == "ASK":
        columns = ["ask"]
        rows = [{"ask": "true" if bool(result) else "false"}]
    else:
        raise RuntimeError("The graph query answered something other than a SELECT.")
    return {"columns": columns, "rows": rows}

ontology = load_ontology()
graph = Graph()
for triple in ontology:
    graph.add(triple)
lift_container(graph, ontology)
if OPERATION == "index":
    RESULT = json.dumps(build_index(graph))
elif OPERATION == "sparql":
    if not SPARQL or not str(SPARQL).strip():
        raise RuntimeError("The graph query has no SPARQL to run.")
    RESULT = json.dumps(run_sparql(graph, SPARQL))
else:
    raise RuntimeError(f"The graph query operation {OPERATION} is not one of index or sparql.")
RESULT
`;
