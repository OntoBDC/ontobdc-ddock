import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { entityFacadeOf } from '@/ontobdc/shared/adapter/entity-facade';
import { nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { forgetListing, listingOfTab, type ListedDataset } from '@/ontobdc/shared/adapter/listing-store';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';

/** One dataset as a table: a column for each field its entity type's facade has and some entity gives a value to, named in the language of the screen. */
async function datasetTable(dataset: ListedDataset, federated: ReadonlySet<string>): Promise<HTMLElement> {
  const facade = await entityFacadeOf(dataset.entity_types[0]);
  const locale = getLocale();
  const columns = [...facade.fields]
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
    .filter((field) => dataset.entities.some((entity) => entity.fields.some((value) => value.name === field.identifier && value.values.length > 0)));

  const section = document.createElement('section');
  section.className = 'listing-dataset';
  const heading = document.createElement('h3');
  heading.textContent = `${dataset.title} (${dataset.entities.length})`;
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

/** The GlobalIds of the elements the project has federated (`infobim project --federated`): the ones a listing marks. */
async function federatedGuids(): Promise<ReadonlySet<string>> {
  const result = await requestCommand('infobim project --federated', 'listing');
  const elements = (result.stdout as { content?: { elements?: Array<{ guid: string }> } } | null)?.content?.elements;
  if (!Array.isArray(elements)) throw new Error('The listing of the federated elements carries no elements.');
  return new Set(elements.map((element) => element.guid));
}

/** The tab of a listing a command answered; its id is `listing:<request>`. Closing the tab forgets the listing. */
export default function listingPanel(panel: { id: string }): Mountable {
  const listing = listingOfTab(panel.id);
  const element = document.createElement('div');
  element.className = 'listing-panel';
  element.dataset.state = 'loading';
  void federatedGuids().then((federated) => Promise.all(listing.datasets.map((dataset) => datasetTable(dataset, federated)))).then(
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
