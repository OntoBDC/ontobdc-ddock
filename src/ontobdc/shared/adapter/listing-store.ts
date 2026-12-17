import type { Json } from '@/ontobdc/shared/domain/model/command-execution';

/** An entity of a listing, as the command that listed it answers it: its fields by their identifier in the facade of its type. */
export type ListedEntity = { iri: string; name: string; fields: Array<{ name: string; values: string[] }> };
/** The entities of one dataset that a listing answers, all of the entity types it names. */
export type ListedDataset = { title: string; path: string; entity_types: string[]; entities: ListedEntity[] };
/** A file the command could not read, with why; the listing shows it next to the datasets that were read. */
export type ListedFailure = { path: string; error: string };
export type Listing = { title: string; datasets: ListedDataset[]; failed: ListedFailure[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The listing an answer is, when it is one: its content is datasets of entities. Raises when the answer says it is one
 * and a dataset is not shaped as one.
 */
export function listingOf(answer: Json): Listing | null {
  if (!isRecord(answer) || !isRecord(answer.content) || !Array.isArray(answer.content.datasets)) return null;
  const datasets = answer.content.datasets.map((dataset): ListedDataset => {
    if (!isRecord(dataset) || typeof dataset.title !== 'string' || typeof dataset.path !== 'string'
      || !Array.isArray(dataset.entity_types) || dataset.entity_types.length !== 1 || typeof dataset.entity_types[0] !== 'string'
      || !Array.isArray(dataset.entities)) {
      throw new Error('A dataset of the listing is not a title, a path, one entity type and a list of entities.');
    }
    return dataset as unknown as ListedDataset;
  });
  // `failed` is optional in the answer: it is there only when some file could not be read.
  const failed = answer.content.failed === undefined ? [] : answer.content.failed;
  if (!Array.isArray(failed) || failed.some((item) => !isRecord(item) || typeof item.path !== 'string' || typeof item.error !== 'string')) {
    throw new Error('The failed files of the listing are not a list of a path and an error.');
  }
  return { title: typeof answer.title === 'string' ? answer.title : '', datasets, failed: failed as ListedFailure[] };
}

const kept = new Map<string, Listing>();

/** Keeps the listing for the tab that shows it, which is told by the id of its panel. */
export function keepListing(id: string, listing: Listing): void {
  kept.set(id, listing);
}

/** The listing of the tab; raises when the tab has none. */
export function listingOfTab(id: string): Listing {
  const listing = kept.get(id);
  if (!listing) throw new Error(`The tab ${id} has no listing to show.`);
  return listing;
}

/** Forgets the listing of a tab that was closed. */
export function forgetListing(id: string): void {
  kept.delete(id);
}
