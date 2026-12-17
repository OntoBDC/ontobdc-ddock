import { entityFacadeOf } from '@/ontobdc/shared/adapter/entity-facade';
import { nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Facade } from '@/ontobdc/shared/adapter/facade-labels';
import { forgetListing, listingOfTab, type ListedDataset, type ListedFailure } from '@/ontobdc/shared/adapter/listing-store';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { getLocale, onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

/** One dataset as a table: a column for each field its entity type's facade has and some entity gives a value to, named in the language of the screen. */
function datasetTable(dataset: ListedDataset, facade: Facade): HTMLElement {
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
    for (const field of columns) {
      row.insertCell().textContent = (entity.fields.find((value) => value.name === field.identifier)?.values ?? []).join(', ');
    }
  }
  section.append(heading, table);
  return section;
}

/** The files that could not be read, in red, above the datasets that were. */
function failedFiles(failed: ListedFailure[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'listing-unreadable';
  const heading = document.createElement('h3');
  heading.textContent = translate('listing.unreadable', { count: String(failed.length) });
  const list = document.createElement('ul');
  for (const item of failed) {
    const entry = document.createElement('li');
    const path = document.createElement('strong');
    path.textContent = item.path;
    entry.append(path, ` - ${item.error}`);
    list.append(entry);
  }
  section.append(heading, list);
  return section;
}

/** The name of what the listing lists, in the language of the screen: the entity types of its datasets, once each. */
function listedKinds(facades: Facade[]): string {
  const locale = getLocale();
  const names = facades.map((facade) => {
    const name = nameIn(facade.labels, locale);
    if (!name) throw new Error(`The entity type ${facade.name ?? ''} has no name in ${locale}.`);
    return name;
  });
  return [...new Set(names)].join(', ');
}

/** The tab of a listing a command answered; its id is `listing:<request>`. Closing the tab forgets the listing. */
export default function listingPanel(panel: { id: string }): Mountable {
  const listing = listingOfTab(panel.id);
  const element = document.createElement('div');
  element.className = 'listing-panel';
  element.dataset.state = 'loading';
  let facades: Facade[] = [];
  // The title of the tab is in the language of the screen, and follows it, once the names of the entity types are known.
  const retitle = (): void => {
    if (facades.length === 0) return;
    eventBus.publish('presentation.main.panel.title.requested', 'listing', { container: 'surface', id: panel.id, title: translate('listing.tab', { kind: listedKinds(facades) }) });
  };
  const stopLocale = onLocaleChange(retitle);
  void Promise.all(listing.datasets.map((dataset) => entityFacadeOf(dataset.entity_types[0]))).then(
    (loaded) => {
      facades = loaded;
      element.replaceChildren(
        ...(listing.failed.length > 0 ? [failedFiles(listing.failed)] : []),
        ...listing.datasets.map((dataset, index) => datasetTable(dataset, loaded[index])),
      );
      element.dataset.state = 'ready';
      retitle();
    },
    (error: unknown) => {
      const failure = document.createElement('p');
      failure.className = 'listing-failed';
      failure.textContent = translate('listing.failed', { message: error instanceof Error ? error.message : String(error) });
      element.replaceChildren(failure);
      element.dataset.state = 'ready';
    },
  );
  return { element, dispose: () => { stopLocale(); forgetListing(panel.id); element.remove(); } };
}
