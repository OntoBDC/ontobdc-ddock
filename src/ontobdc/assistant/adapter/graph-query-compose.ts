import { foldText, localName } from '@/ontobdc/assistant/adapter/graph-query-text';
import type {
  GraphQueryComposition,
  GraphQueryOperators,
  GraphQueryReadingClass,
  LinkedTerm,
  OntologyIndex,
  OntologyTerm,
} from '@/ontobdc/assistant/domain/model/graph-query-turn';

const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const RDFS_SUBCLASS = 'http://www.w3.org/2000/01/rdf-schema#subClassOf';
const DCT_TITLE = 'http://purl.org/dc/terms/title';
const DCT_IDENTIFIER = 'http://purl.org/dc/terms/identifier';
const DCT_CREATED = 'http://purl.org/dc/terms/created';
const RELATED = 'http://datacenter.app.br/ontology/tool/ontobdc/core/ns.ttl#relatedEntity';
const SCHEMA_NAME = 'http://schema.org/name';

const iri = (value: string): string => `<${value}>`;

const childrenOf = (index: OntologyIndex, parent: string): string[] =>
  index.terms.filter((term) => term.kind === 'class' && term.parents.includes(parent)).map((term) => term.iri);

const descendants = (index: OntologyIndex, root: string): string[] => {
  const found = new Set<string>([root]);
  const walk = (iriValue: string): void => {
    for (const child of childrenOf(index, iriValue)) {
      if (found.has(child)) continue;
      found.add(child);
      walk(child);
    }
  };
  walk(root);
  return [...found];
};

const expandClass = (index: OntologyIndex, term: OntologyTerm): string[] => {
  const iris = new Set(descendants(index, term.iri));
  for (const ifc of term.ifcClasses) {
    for (const item of descendants(index, ifc)) iris.add(item);
  }
  return [...iris];
};

const classOf = (index: OntologyIndex, iriValue: string): OntologyTerm | undefined =>
  index.terms.find((term) => term.iri === iriValue);

const ancestors = (index: OntologyIndex, iriValue: string): Set<string> => {
  const found = new Set<string>([iriValue]);
  const walk = (current: string): void => {
    const term = classOf(index, current);
    for (const parent of term?.parents ?? []) {
      if (found.has(parent)) continue;
      found.add(parent);
      walk(parent);
    }
  };
  walk(iriValue);
  return found;
};

const compatible = (index: OntologyIndex, left: string, right: string): boolean => {
  const leftSet = ancestors(index, left);
  const rightSet = ancestors(index, right);
  return [...leftSet].some((item) => rightSet.has(item));
};

type Hop = { property: string; from: string; to: string; reverse: boolean };

/** The shortest property path between two classes in the schema, following domain to range and the other way. */
export function shortestPropertyPath(index: OntologyIndex, from: string, to: string): Hop[] | null {
  if (from === to) return [];
  const nodes = new Set(index.terms.filter((term) => term.kind === 'class').map((term) => term.iri));
  nodes.add(from);
  nodes.add(to);
  const adj = new Map<string, Hop[]>();
  const add = (node: string, hop: Hop): void => {
    adj.set(node, [...(adj.get(node) ?? []), hop]);
  };
  for (const edge of index.edges) {
    add(edge.domain, { property: edge.property, from: edge.domain, to: edge.range, reverse: false });
    add(edge.range, { property: edge.property, from: edge.range, to: edge.domain, reverse: true });
  }
  // A property whose domain or range is a superclass also reaches the subclasses.
  for (const node of nodes) {
    for (const parent of ancestors(index, node)) {
      if (parent === node) continue;
      for (const hop of adj.get(parent) ?? []) {
        add(node, { ...hop, from: node, to: hop.to === parent ? node : hop.to });
      }
    }
  }

  const queue: Array<{ at: string; path: Hop[] }> = [{ at: from, path: [] }];
  const seen = new Set<string>([from]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const hop of adj.get(current.at) ?? []) {
      const next = hop.to;
      if (compatible(index, next, to) || next === to) return [...current.path, hop];
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push({ at: next, path: [...current.path, hop] });
    }
  }
  return null;
}

const typeFilter = (variable: string, classes: string[]): string => {
  if (classes.length === 1) return `${variable} ${iri(RDF_TYPE)} ${iri(classes[0])} .`;
  return `${variable} ${iri(RDF_TYPE)} ?${variable.slice(1)}Type .\n  FILTER(?${variable.slice(1)}Type IN (${classes.map(iri).join(', ')}))`;
};

const labelOf = (term: OntologyTerm, language: string): string => {
  const wanted = language.toLowerCase();
  const hit = term.surfaces.find((surface) => surface.language && surface.language.toLowerCase() === wanted)
    ?? term.surfaces.find((surface) => surface.language && wanted.startsWith(surface.language.toLowerCase()))
    ?? term.surfaces[0];
  return hit?.text ?? localName(term.iri);
};

const ANNOTATION_NAMES = new Set(['annotation', 'anotacao', 'anotacion']);

const readingClass = (index: OntologyIndex, term: OntologyTerm, language: string): GraphQueryReadingClass => {
  const label = labelOf(term, language).trim();
  if (!label) throw new Error(`The class ${term.iri} has no label for the reply.`);
  const names = [term, ...[...ancestors(index, term.iri)].map((iriValue) => classOf(index, iriValue)).filter((item): item is OntologyTerm => item !== undefined)];
  const annotation = names.some((item) => ANNOTATION_NAMES.has(foldText(localName(item.iri))) || item.surfaces.some((surface) => ANNOTATION_NAMES.has(foldText(surface.text))));
  return { label: label.toLocaleLowerCase(language), annotation };
};

/**
 * Stitch the linked terms into a SPARQL SELECT, using domain, range and the subclass hierarchy.
 * When two classes are not directly connected, the shortest property path fills the hops.
 */
export function composeGraphQuery(
  linked: LinkedTerm[],
  operators: GraphQueryOperators,
  index: OntologyIndex,
  language: string,
): GraphQueryComposition {
  const linkedClasses = linked.filter((item) => item.term.kind === 'class').sort((left, right) => right.score - left.score);
  const classes = linkedClasses.filter((item) => !linkedClasses.some((other) => other.term.iri !== item.term.iri && ancestors(index, other.term.iri).has(item.term.iri)));
  const properties = linked.filter((item) => item.term.kind === 'property').sort((left, right) => right.score - left.score);
  const values = linked.filter((item) => item.term.kind === 'value' || item.term.kind === 'individual');
  if (classes.length === 0 && properties.length === 0) {
    return { status: 'unmatched', sparql: null, understood: [], clarify: null, focus: null, reading: null };
  }

  const understood = linked.map((item) => labelOf(item.term, language));
  const focus = classes[0]?.term ?? null;
  const lines: string[] = [];
  const variables = new Map<string, string>();

  const variableOf = (term: OntologyTerm): string => {
    const known = variables.get(term.iri);
    if (known) return known;
    const name = `?${localName(term.iri).replace(/[^A-Za-z0-9]/g, '') || 'x'}${variables.size}`;
    variables.set(term.iri, name);
    return name;
  };

  if (focus) {
    const focusVar = variableOf(focus);
    lines.push(typeFilter(focusVar, expandClass(index, focus)));
    lines.push(`OPTIONAL { ${focusVar} ${iri(DCT_TITLE)} ${focusVar}Title }`);
    lines.push(`OPTIONAL { ${focusVar} ${iri(SCHEMA_NAME)} ${focusVar}Name }`);
    lines.push(`OPTIONAL { ${focusVar} ${iri(DCT_IDENTIFIER)} ${focusVar}Id }`);
  }

  for (const extra of classes.slice(1)) {
    if (!focus) break;
    const extraVar = variableOf(extra.term);
    const found = shortestPropertyPath(index, focus.iri, extra.term.iri);
    const related = index.terms.some((term) => term.iri === RELATED) || index.edges.some((edge) => edge.property === RELATED);
    const path = found ?? (related ? [{ property: RELATED, from: focus.iri, to: extra.term.iri, reverse: false }] : null);
    if (path === null) {
      return { status: 'unmatched', sparql: null, understood, clarify: null, focus: labelOf(focus, language), reading: null };
    }
    const block: string[] = [typeFilter(extraVar, expandClass(index, extra.term))];
    let current = variableOf(focus);
    path.forEach((hop, at) => {
      const next = at === path.length - 1 ? extraVar : `?hop${at}`;
      if (hop.property === RELATED) {
        block.push(`{ ${current} ${iri(RELATED)} ${next} } UNION { ${next} ${iri(RELATED)} ${current} }`);
      } else if (hop.reverse) block.push(`${next} ${iri(hop.property)} ${current} .`);
      else block.push(`${current} ${iri(hop.property)} ${next} .`);
      current = next;
    });
    if (path.length === 0) {
      block.push(`{ ${variableOf(focus)} ${iri(RELATED)} ${extraVar} } UNION { ${extraVar} ${iri(RELATED)} ${variableOf(focus)} }`);
    }
    if (operators.negation) lines.push(`FILTER NOT EXISTS {\n    ${block.join('\n    ')}\n  }`);
    else lines.push(...block);
  }

  if (classes.length === 1 && operators.negation && values.length === 0 && properties.length === 0) {
    return { status: 'unmatched', sparql: null, understood, clarify: null, focus: focus ? labelOf(focus, language) : null, reading: null };
  }

  for (const property of properties) {
    const subject = focus ? variableOf(focus) : '?subject';
    const object = `${variableOf(focus ?? property.term)}Value`;
    lines.push(`${subject} ${iri(property.term.iri)} ${object} .`);
    if (operators.comparison) {
      const op = { gt: '>', lt: '<', ge: '>=', le: '<=' }[operators.comparison.op];
      lines.push(`FILTER(${object} ${op} ${operators.comparison.value})`);
    }
  }

  for (const value of values) {
    const subject = focus ? variableOf(focus) : '?subject';
    if (value.term.kind === 'individual') lines.push(`${subject} ${iri(RELATED)} ${iri(value.term.iri)} .`);
    else lines.push(`FILTER(CONTAINS(LCASE(STR(${subject})), ${JSON.stringify(value.span)}))`);
  }

  if (lines.length === 0) return { status: 'unmatched', sparql: null, understood, clarify: null, focus: null, reading: null };

  const focusVar = focus ? variableOf(focus) : '?subject';
  const select = operators.count
    ? `SELECT (COUNT(DISTINCT ${focusVar}) AS ?count)`
    : `SELECT DISTINCT ${focusVar} ${focusVar}Title ${focusVar}Name ${focusVar}Id`;
  const order = operators.recent || operators.order
    ? `\nORDER BY ${operators.order === 'asc' ? '' : 'DESC('}${operators.recent ? `?${focusVar.slice(1)}Created` : focusVar}${operators.order === 'asc' ? '' : ')'} `
    : '';
  if (operators.recent) lines.push(`OPTIONAL { ${focusVar} ${iri(DCT_CREATED)} ${focusVar}Created }`);
  const limit = operators.limit ? `\nLIMIT ${operators.limit}` : '';
  const sparql = `${select}\nWHERE {\n  ${lines.join('\n  ')}\n}${order}${limit}`;
  if (!focus) return { status: 'unmatched', sparql: null, understood, clarify: null, focus: null, reading: null };
  return {
    status: 'composed',
    sparql,
    understood,
    clarify: null,
    focus: labelOf(focus, language),
    reading: {
      focus: readingClass(index, focus, language),
      related: classes.slice(1).map((item) => readingClass(index, item.term, language)),
      negation: operators.negation,
    },
  };
}

const ALLOWED = new Set([RDF_TYPE, RDFS_SUBCLASS, DCT_TITLE, DCT_IDENTIFIER, DCT_CREATED, RELATED, SCHEMA_NAME]);

/** Whether the composed query only names terms of the schema, and is a SELECT. */
export function validateGraphQuery(sparql: string, index: OntologyIndex): void {
  if (!sparql.trim()) throw new Error('The graph query is empty.');
  if (!/^\s*SELECT\b/i.test(sparql)) throw new Error('The graph query is not a SELECT.');
  if (/\b(INSERT|DELETE|DROP|CLEAR|LOAD|CREATE)\b/i.test(sparql)) throw new Error('The graph query is not read-only.');
  const known = new Set([...index.terms.map((term) => term.iri), ...index.terms.flatMap((term) => term.ifcClasses), ...ALLOWED]);
  for (const edge of index.edges) known.add(edge.property);
  const iris = [...sparql.matchAll(/<([^>]+)>/g)].map((match) => match[1]);
  if (iris.length === 0) throw new Error('The graph query names no term of the schema.');
  for (const item of iris) {
    if (!known.has(item)) throw new Error(`The graph query names ${item}, which the schema does not have.`);
  }
}
