import type { FeatureExtractionPipeline } from '@huggingface/transformers';
import manifest from '../../../scripts/model-manifest.json';

/** Multilingual, so a message in Portuguese, Spanish or English finds the command whichever language its utterances are in. */
export const INTENT_MODEL: string = manifest.model;

/** Where the application serves the model from: `public/models`, vendored by scripts/vendor-model.mjs, whose manifest lists its files. */
const MODEL_URL = `${import.meta.env.BASE_URL}models/${INTENT_MODEL}/`;

/** One way a person asks for an interpretation of a command, as the usage ontology has it. */
export type InterpretationUtterance = {
  interpretation: string;
  /** What the interpretation is called, in the language of the utterance. */
  label: string;
  commandId: string;
  commandLine: string;
  /** For each value the command line asks for between braces, where it comes from: the identifier of its source in the usage ontology. */
  parameters: Record<string, string>;
  utterance: string;
  /** A name the message has to carry for this utterance to be taken: the name of the entity an expanded utterance is made with. */
  requires?: string;
};

/** One way of greeting, and the interpretations the answer to the greeting offers, by their names. */
export type GreetingUtterance = { greeting: string; offers: string[]; utterance: string };

/** One interpretation the message may mean, the utterance of it that is closest to the message, and how close: 1 is the same meaning. */
export type IntentMatch = InterpretationUtterance & { score: number };

/** What a message is: a greeting, or the interpretations it may mean, the closest first. */
export type IntentReading = { greeting: (GreetingUtterance & { score: number }) | null; interpretations: IntentMatch[] };

/** The model asks for this before every text. Message and utterances are both said as a query: it found more commands than passages did. */
const PREFIX = 'query: ';

let loading: Promise<FeatureExtractionPipeline> | null = null;

/** Whether the response is a page and not a file: a server that has not the file asked for answers with the page of the application. */
const isPage = (response: Response): boolean => response.headers.get('content-type')?.startsWith('text/html') === true;

/**
 * The paths a file of the model is served at: its own, or, for a file the manifest says in more than one part, one for each part
 * (`<path>.part0`, `<path>.part1`, …). The site of the application is a git repository, which refuses a file over 100 MB, and the
 * model is bigger: scripts/vendor-model.mjs writes it in parts.
 */
const servedPaths = (path: string, parts: number): string[] =>
  parts === 1 ? [path] : Array.from({ length: parts }, (_, index) => `${path}.part${index}`);

/** The files served in parts, joined: each once, and again only after a join that failed. */
const joined = new Map<string, Promise<Blob>>();

/**
 * The file the library asks for, joined from its parts.
 *
 * Raises:
 *   Error: a part is not served.
 */
function joinParts(address: string, path: string, parts: number): Promise<Blob> {
  const kept = joined.get(address);
  if (kept) return kept;
  const join = Promise.all(servedPaths(path, parts).map(async (served) => {
    const response = await fetch(`${MODEL_URL}${served}`);
    if (!response.ok) throw new Error(`A part of the language model of the assistant is not served: ${MODEL_URL}${served} answers HTTP ${response.status}.`);
    return response.blob();
  })).then((blobs) => new Blob(blobs, { type: 'application/octet-stream' }));
  joined.set(address, join);
  join.catch(() => { if (joined.get(address) === join) joined.delete(address); });
  return join;
}

/** The fetch the library loads the model with: a file served in parts is answered whole, joined from them; any other is fetched. */
function fetchModelFile(input: string | URL, init?: RequestInit): Promise<Response> {
  const page = globalThis.location.href;
  const address = new URL(String(input), page).href;
  const split = manifest.files.find(({ path, parts }) => parts > 1 && new URL(`${MODEL_URL}${path}`, page).href === address);
  if (!split) return fetch(input, init);
  return joinParts(address, split.path, split.parts).then((blob) => new Response(blob, {
    status: 200,
    headers: { 'content-type': 'application/octet-stream', 'content-length': String(blob.size) },
  }));
}

/**
 * The library keeps in the browser, for good and ahead of the server, every file of the model that answers with a 200, and the dev server
 * answers a file it has not with the page of the application and a 200: a model that was not vendored, once, would leave pages in the
 * place of its files, and every message would fail on them after the model is there. So the library is not asked for anything before
 * the files are known to be served, and the pages that an earlier load kept are dropped.
 *
 * Raises:
 *   Error: a file of the model is not served, or is served as the page of the application.
 */
async function ensureModelServed(keptIn: string | null): Promise<void> {
  for (const { path, parts } of manifest.files) {
    for (const served of servedPaths(path, parts)) {
      const response = await fetch(`${MODEL_URL}${served}`, { method: 'HEAD' });
      if (!response.ok || isPage(response)) {
        const answer = response.ok ? 'the page of the application' : `HTTP ${response.status}`;
        throw new Error(`The language model of the assistant is not served: ${MODEL_URL}${served} answers ${answer}. Vendor it with "npm run model:vendor" and build the application again.`);
      }
    }
  }
  if (keptIn === null) return;
  const cache = await caches.open(keptIn);
  for (const request of await cache.keys()) {
    const kept = await cache.match(request);
    if (kept && isPage(kept)) await cache.delete(request);
  }
}

/**
 * The library that runs the model, and the runtime it runs on, come with the model: the application that never reads a message in the
 * browser (the one whose commands run at the server) downloads none of them.
 */
async function createExtractor(): Promise<FeatureExtractionPipeline> {
  const [{ env, pipeline }, { default: ortModule }, { default: ortWasm }] = await Promise.all([
    import('@huggingface/transformers'),
    // The runtime that runs the model, taken from the package by its path: the library asks a CDN for it unless it is told where it is,
    // and a file in public/ cannot be imported by the dev server.
    import('../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url'),
    import('../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'),
  ]);
  // The model is part of the app, vendored into public/models by scripts/vendor-model.mjs: it is never asked of Hugging Face.
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = `${import.meta.env.BASE_URL}models/`;
  env.fetch = fetchModelFile;
  env.backends.onnx.wasm!.wasmPaths = { mjs: ortModule, wasm: ortWasm };
  await ensureModelServed(env.useBrowserCache ? env.cacheKey : null);
  return pipeline('feature-extraction', INTENT_MODEL, { dtype: 'q8' });
}

/** The model, downloaded once and kept by the browser; a load that fails is not kept, so the next one asks again. */
function loadExtractor(): Promise<FeatureExtractionPipeline> {
  if (loading) return loading;
  const request = createExtractor();
  loading = request;
  request.catch(() => { if (loading === request) loading = null; });
  return request;
}

/** The texts of a message or of a way of saying, as vectors of unit length, by the model of the application. */
export async function embed(texts: string[]): Promise<number[][]> {
  const extractor = await loadExtractor();
  const output = await extractor(texts.map((text) => `${PREFIX}${text}`), { pooling: 'mean', normalize: true });
  return output.tolist() as number[][];
}

/**
 * Reads what a free message means by the closeness of meaning to the ways of saying it that the usage ontology has: the ways of
 * greeting and the ways of asking for each interpretation, all in one comparison, so that a greeting is what is closest to
 * "good morning" and not whatever command comes nearest to it. Vectors are normalised, so the dot product is the cosine, and an
 * interpretation is as close as its closest utterance.
 */
export class IntentMatcher {
  private constructor(
    private readonly utterances: InterpretationUtterance[],
    private readonly greetings: GreetingUtterance[],
    private readonly vectors: number[][],
  ) {}

  static async create(utterances: InterpretationUtterance[], greetings: GreetingUtterance[]): Promise<IntentMatcher> {
    if (utterances.length === 0) throw new Error('There is no way of asking for an interpretation: there is nothing to match a message with.');
    if (greetings.length === 0) throw new Error('There is no way of greeting: a greeting cannot be told from a command.');
    const vectors = await embed([...utterances.map((item) => item.utterance), ...greetings.map((item) => item.utterance)]);
    return new IntentMatcher(utterances, greetings, vectors);
  }

  /**
   * A greeting when the closest of all the utterances is one of the greetings; otherwise the interpretations, the closest first,
   * each with its closest utterance. The `made` utterances are the ones made for this message alone (a way of asking made with the
   * name of a kind the message carries): they are embedded now, not with the others.
   */
  async match(text: string, admits: (item: InterpretationUtterance) => boolean = () => true, made: InterpretationUtterance[] = []): Promise<IntentReading> {
    if (!text.trim()) throw new Error('A message with no text cannot be matched with a command.');
    const [query, ...madeVectors] = await embed([text, ...made.map((item) => item.utterance)]);
    const score = (vector: number[]): number => vector.reduce((sum, value, at) => sum + value * query[at], 0);

    let greeting: IntentReading['greeting'] = null;
    this.greetings.forEach((item, index) => {
      const closeness = score(this.vectors[this.utterances.length + index]);
      if (!greeting || closeness > greeting.score) greeting = { ...item, score: closeness };
    });

    const best = new Map<string, IntentMatch>();
    const consider = (item: InterpretationUtterance, vector: number[]): void => {
      if (!admits(item)) return;
      const closeness = score(vector);
      const known = best.get(item.interpretation);
      if (!known || closeness > known.score) best.set(item.interpretation, { ...item, score: closeness });
    };
    this.utterances.forEach((item, index) => consider(item, this.vectors[index]));
    made.forEach((item, index) => consider(item, madeVectors[index]));
    const interpretations = [...best.values()].sort((left, right) => right.score - left.score);

    const greets = greeting !== null && (interpretations.length === 0 || (greeting as { score: number }).score > interpretations[0].score);
    return { greeting: greets ? greeting : null, interpretations };
  }
}
