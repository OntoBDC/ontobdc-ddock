/** What a graph-query turn of the assistant knows once the unmatched prompt is received. */
export type AssistantGraphQueryTurn = {
  text: string;
  language: string;
};

/** One surface a person may use for a term: a label, a local name, or an identifier. */
export type OntologySurface = {
  text: string;
  language: string | null;
};

/** A class, a property, a named individual, or a known value of the graphs that are loaded. */
export type OntologyTerm = {
  iri: string;
  kind: 'class' | 'property' | 'individual' | 'value';
  surfaces: OntologySurface[];
  domain: string[];
  range: string[];
  parents: string[];
  /** The IFC classes a kind is bound to, when the term is a kind. */
  ifcClasses: string[];
};

/** One property edge of the schema: from its domain classes to its range classes. */
export type SchemaEdge = {
  property: string;
  domain: string;
  range: string;
};

/** The ontology index built from the graphs that are loaded. */
export type OntologyIndex = {
  terms: OntologyTerm[];
  edges: SchemaEdge[];
  /** Whether a container graph was loaded: without one there is nothing to ask. */
  containerOpen: boolean;
};

/** One span of the question linked to a term, with the cosine that chose it. */
export type LinkedTerm = {
  span: string;
  term: OntologyTerm;
  score: number;
};

/** The operators the question asked for. */
export type GraphQueryOperators = {
  count: boolean;
  negation: boolean;
  comparison: { op: 'gt' | 'lt' | 'ge' | 'le'; value: number } | null;
  order: 'asc' | 'desc' | null;
  limit: number | null;
  recent: boolean;
};

/** What linking left: the terms that reached the floor, and whether two of them still compete. */
export type GraphQueryLink = {
  matched: boolean;
  linked: LinkedTerm[];
  ambiguous: LinkedTerm[] | null;
  operators: GraphQueryOperators;
};

/** One class the composed query asks about, with the label of the language of the question. */
export type GraphQueryReadingClass = {
  label: string;
  /** Whether the class is an annotation, or a kind of annotation. */
  annotation: boolean;
};

/** What the composed query asks, in the words the reply is built from. */
export type GraphQueryReading = {
  focus: GraphQueryReadingClass;
  related: GraphQueryReadingClass[];
  negation: boolean;
};

/** What composing left: a SPARQL query, a clarifying question, or that nothing confident could be built. */
export type GraphQueryComposition = {
  status: 'composed' | 'clarify' | 'unmatched';
  sparql: string | null;
  understood: string[];
  clarify: string[] | null;
  focus: string | null;
  reading: GraphQueryReading | null;
};

/** The rows a SPARQL SELECT answered. */
export type GraphQueryRows = {
  columns: string[];
  rows: Array<Record<string, string>>;
};

/** What a graph-query turn left. */
export type AssistantGraphQueryResult = AssistantGraphQueryTurn & {
  matched: boolean;
  clarified: boolean;
  sparql: string | null;
  reply: string | null;
};
