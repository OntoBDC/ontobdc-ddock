/** Fold a text for linking: lower case, no accents, punctuation to spaces. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** A simple plural stem so "paredes" meets "parede" and "walls" meets "wall". */
export function stemText(text: string): string {
  const folded = foldText(text);
  if (folded.endsWith('oes') && folded.length > 4) return `${folded.slice(0, -3)}ao`;
  if (folded.endsWith('aes') && folded.length > 4) return `${folded.slice(0, -3)}ao`;
  if (folded.endsWith('s') && !folded.endsWith('ss') && folded.length > 3) return folded.slice(0, -1);
  return folded;
}

/** The local name of an IRI: the fragment, or the last path segment. */
export function localName(iri: string): string {
  const cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'));
  return cut < 0 ? iri : iri.slice(cut + 1);
}

/** Split a local name into words: IfcWall is ifc wall, relatedEntity is related entity. */
export function wordsOfLocalName(name: string): string {
  return foldText(name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' '));
}

/** The 1-to-3 word spans of a question, after the operator phrases have been taken out. */
export function questionSpans(text: string, drop: string[] = []): string[] {
  let folded = ` ${foldText(text)} `;
  for (const phrase of [...drop].sort((left, right) => right.length - left.length)) {
    const needle = ` ${foldText(phrase)} `;
    if (needle.trim()) folded = folded.split(needle).join(' ');
  }
  const tokens = folded.trim().split(/\s+/).filter((token) => token.length > 1);
  const spans: string[] = [];
  for (let size = 1; size <= 3; size += 1) {
    for (let at = 0; at + size <= tokens.length; at += 1) spans.push(tokens.slice(at, at + size).join(' '));
  }
  return [...new Set(spans)];
}

const STOP = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'to', 'for', 'and', 'or', 'with', 'from', 'that', 'this', 'those', 'these',
  'which', 'what', 'who', 'whom', 'whose', 'are', 'is', 'was', 'were', 'be', 'been', 'do', 'does', 'did',
  'have', 'has', 'had', 'there', 'exist', 'exists', 'please', 'show', 'list', 'give', 'me', 'my',
  'o', 'a', 'os', 'as', 'um', 'uma', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
  'que', 'qual', 'quais', 'quem', 'com', 'sem', 'por', 'para', 'e', 'ou', 'tem', 'têm', 'ha', 'há',
  'existe', 'existem', 'me', 'meu', 'minha', 'sao', 'são', 'foi',
  'el', 'la', 'los', 'las', 'un', 'una', 'del', 'al', 'en', 'con', 'sin', 'por', 'para', 'y', 'o',
  'cual', 'cuales', 'hay', 'tiene', 'tienen',
]);

/** Whether a span is only function words, so it is not linked. */
export function isStopSpan(span: string): boolean {
  return span.split(' ').every((token) => STOP.has(token));
}

/** Cosine of two vectors of the same length. */
export function cosine(left: number[], right: number[]): number {
  if (left.length === 0 || left.length !== right.length) throw new Error('The embeddings of a graph query have different lengths.');
  let sum = 0;
  for (let at = 0; at < left.length; at += 1) sum += left[at] * right[at];
  return sum;
}
