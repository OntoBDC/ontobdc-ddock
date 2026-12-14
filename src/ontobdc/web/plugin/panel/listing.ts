import { quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { entityFacadeOf } from '@/ontobdc/shared/adapter/entity-facade';
import { nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { forgetListing, listingOfTab, type ListedDataset } from '@/ontobdc/shared/adapter/listing-store';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';

/** One dataset as a table: a column for each field its entity type's facade has and some entity gives a value to, named in the language of the screen. */
async function datasetTable(dataset: ListedDataset, federated: ReadonlySet<string>, title = dataset.title): Promise<HTMLElement> {
  const facade = await entityFacadeOf(dataset.entity_types[0]);
  const locale = getLocale();
  const columns = [...facade.fields]
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
    .filter((field) => dataset.entities.some((entity) => entity.fields.some((value) => value.name === field.identifier && value.values.length > 0)));

  const section = document.createElement('section');
  section.className = 'listing-dataset';
  const heading = document.createElement('h3');
  heading.textContent = `${title} (${dataset.entities.length})`;
  heading.title = dataset.path;
  const table = document.createElement('table');
  table.className = 'listing-table';
  const head = table.createTHead().insertRow();
  const flag = document.createElement('th');
  flag.textContent = translate('listing.federated');
  head.append(flag);
  for (const field of columns) {
    const label = nameIn(field.labels, locale);
    if (!label) throw new Error(`The field ${field.identifier} has no name in ${locale}.`);
    const cell = document.createElement('th');
    cell.textContent = label;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const entity of dataset.entities) {
    const row = body.insertRow();
    const guid = entity.fields.find((value) => value.name === 'global_id')?.values[0];
    row.insertCell().textContent = guid !== undefined && federated.has(guid) ? '\u2713' : '';
    for (const field of columns) {
      row.insertCell().textContent = (entity.fields.find((value) => value.name === field.identifier)?.values ?? []).join(', ');
    }
  }
  section.append(heading, table);
  return section;
}

type FederatedElement = { guid: string; ifc_class: string };

/** The elements the project has federated (`infobim project --federated`): the ones a listing marks, and the ones it shows in a block of their own. */
async function federatedElements(): Promise<FederatedElement[]> {
  const result = await requestCommand('infobim project --federated', 'listing');
  const elements = (result.stdout as { content?: { elements?: FederatedElement[] } } | null)?.content?.elements;
  if (!Array.isArray(elements)) throw new Error('The listing of the federated elements carries no elements.');
  return elements;
}

/** The name of a type without its namespace: `IfcCondenser` for `http://…/IfcCondenser`. */
const localName = (iri: string): string => iri.slice(Math.max(iri.lastIndexOf('/'), iri.lastIndexOf('#')) + 1);

/**
 * The block of the federated elements of the classes the listing is of, which comes before the datasets: an element that exists only in the
 * federation (made there, or whose model is not in the container) is in no dataset, so no other block shows it. It is read from the federation,
 * as the table of the class is, so it has what was written there.
 */
async function federatedBlocks(listing: { datasets: ListedDataset[] }, elements: FederatedElement[]): Promise<HTMLElement[]> {
  const listed = new Set(listing.datasets.flatMap((dataset) => dataset.entity_types.map(localName)));
  const classes = [...new Set(elements.map((element) => element.ifc_class))].filter((ifcClass) => listed.has(ifcClass)).sort();
  const guids = new Set(elements.map((element) => element.guid));
  return Promise.all(classes.map(async (ifcClass) => {
    const result = await requestCommand(`infobim project --federated-entities --ifc-class ${quoted(ifcClass)}`, 'listing');
    const group = (result.stdout as unknown as { content?: { group?: { entityTypes: string[]; items: Array<{ id: string; name: string; fields: Array<{ name: string; values: string[] }> }> } } }).content?.group;
    if (!group || !Array.isArray(group.items)) throw new Error(`The listing of the federated ${ifcClass} elements carries no group.`);
    const dataset: ListedDataset = {
      title: ifcClass,
      path: `federated:${ifcClass}`,
      entity_types: [group.entityTypes[0]],
      entities: group.items.map((item) => ({ iri: item.id, name: item.name, fields: item.fields })),
    };
    return datasetTable(dataset, guids, translate('listing.federatedBlock', { ifcClass }));
  }));
}

/** The tab of a listing a command answered; its id is `listing:<request>`. Closing the tab forgets the listing. */
export default function listingPanel(panel: { id: string }): Mountable {
  const listing = listingOfTab(panel.id);
  const element = document.createElement('div');
  element.className = 'listing-panel';
  element.dataset.state = 'loading';
  void federatedElements().then(async (federated) => {
    const guids = new Set(federated.map((item) => item.guid));
    return [...(await federatedBlocks(listing, federated)), ...(await Promise.all(listing.datasets.map((dataset) => datasetTable(dataset, guids))))];
  }).then(
    (tables) => {
      element.replaceChildren(...tables);
      element.dataset.state = 'ready';
    },
    (error: unknown) => {
      const failure = document.createElement('p');
      failure.className = 'listing-failed';
      failure.textContent = translate('listing.failed', { message: error instanceof Error ? error.message : String(error) });
      element.replaceChildren(failure);
      element.dataset.state = 'ready';
    },
  );
  return { element, dispose: () => { forgetListing(panel.id); element.remove(); } };
}
