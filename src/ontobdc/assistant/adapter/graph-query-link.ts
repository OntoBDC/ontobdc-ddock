import { cosine, foldText, isStopSpan, questionSpans, stemText, wordsOfLocalName } from '@/ontobdc/assistant/adapter/graph-query-text';
import type { LinkedTerm, OntologyIndex, OntologyTerm } from '@/ontobdc/assistant/domain/model/graph-query-turn';

/** Embeds texts as unit vectors. Production uses multilingual-e5-small; tests inject a table. */
export type GraphQueryEmbedder = {
  embed(texts: string[]): Promise<number[][]>;
};

const surfacesOf = (term: OntologyTerm): string[] => {
  const texts = term.surfaces.map((surface) => surface.text);
  return [...new Set(texts.flatMap((text) => [text, wordsOfLocalName(text)]))].filter((text) => text.trim());
};

const lexicalScore = (span: string, term: OntologyTerm): number => {
  const stemmed = stemText(span);
  const folded = foldText(span);
  let stem = 0;
  for (const surface of surfacesOf(term)) {
    if (foldText(surface) === folded) return 1;
    if (stemText(surface) === stemmed) stem = 0.97;
  }
  return stem;
};

const BATCH = 8;
const cached = new Map<string, number[]>();

/** Embeds in small batches: the ontology index is thousands of terms, and one call of all of them exhausts the model. */
async function embedAll(embedder: GraphQueryEmbedder, texts: string[]): Promise<number[][]> {
  const missing = texts.filter((text) => !cached.has(text));
  for (let at = 0; at < missing.length; at += BATCH) {
    const slice = missing.slice(at, at + BATCH);
    const part = await embedder.embed(slice);
    if (part.length !== slice.length) throw new Error('The graph query embedder answered the wrong number of vectors.');
    slice.forEach((text, index) => cached.set(text, part[index]));
  }
  return texts.map((text) => {
    const vector = cached.get(text);
    if (!vector) throw new Error('The graph query embedder left a text without a vector.');
    return vector;
  });
}

/**
 * Link the spans of a question to the terms of the ontology index.
 * A lexical match scores 1. Otherwise the cosine of the embeddings has to reach the floor.
 * When two terms of the same kind share a span and their scores differ by less than 0.02, they stay ambiguous.
 */
export async function linkQuestion(
  text: string,
  index: OntologyIndex,
  embedder: GraphQueryEmbedder,
  minimumScore: number,
  drop: string[] = [],
): Promise<{ linked: LinkedTerm[]; ambiguous: LinkedTerm[] | null }> {
  if (!text.trim()) throw new Error('A question with no text cannot be linked.');
  if (typeof minimumScore !== 'number' || !Number.isFinite(minimumScore)) throw new Error('The graph query has no minimum score.');
  if (index.terms.length === 0) return { linked: [], ambiguous: null };

  const spans = questionSpans(text, drop).filter((span) => span.split(' ').every((token) => !isStopSpan(token)));
  if (spans.length === 0) return { linked: [], ambiguous: null };

  const unmatchedSpans = spans.filter((span) => !span.includes(' ') && !index.terms.some((term) => lexicalScore(span, term) >= 0.97));
  const termSurfaces = unmatchedSpans.length === 0 ? [] : index.terms.map((term) => surfacesOf(term).join(' | ') || term.iri);
  const vectors = unmatchedSpans.length === 0 ? [] : await embedAll(embedder, [...unmatchedSpans, ...termSurfaces]);

  const linked: LinkedTerm[] = [];
  const ambiguous: LinkedTerm[] = [];

  spans.forEach((span) => {
    const spanAt = unmatchedSpans.indexOf(span);
    const lexicalHits = index.terms.filter((term) => lexicalScore(span, term) >= 0.97);
    const exactHits = lexicalHits.filter((term) => lexicalScore(span, term) === 1);
    const chosen = exactHits.length > 0 ? exactHits : lexicalHits;
    const scored = (chosen.length > 0 ? chosen : index.terms).map((term) => {
      const lexical = lexicalScore(span, term);
      const termAt = index.terms.indexOf(term);
      const embedded = chosen.length > 0 || spanAt < 0 ? 0 : cosine(vectors[spanAt], vectors[unmatchedSpans.length + termAt]);
      return { span, term, score: Math.max(lexical, embedded) };
    }).filter((item) => item.score >= (item.score >= 0.97 ? minimumScore : Math.max(minimumScore, 0.92)))
      .sort((left, right) => right.score - left.score);

    if (scored.length === 0) return;
    const best = scored[0];
    const rivals = scored.filter((item) => item.term.kind === best.term.kind && item.term.iri !== best.term.iri && best.score - item.score < 0.02);
    if (rivals.length > 0) {
      ambiguous.push(best, ...rivals);
      return;
    }
    const known = linked.find((item) => item.term.iri === best.term.iri);
    if (!known) linked.push(best);
    else if (best.score > known.score) {
      known.span = best.span;
      known.score = best.score;
    }
  });

  return { linked, ambiguous: ambiguous.length > 0 ? ambiguous : null };
}
