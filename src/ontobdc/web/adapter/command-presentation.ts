import { helpOf, type CommandHelp } from '@/ontobdc/shared/adapter/command-help';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';
import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';
import type { Json } from '@/ontobdc/shared/domain/model/command-execution';
import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';

type Record_ = { [key: string]: Json };

const isRecord = (value: Json | undefined): value is Record_ =>
  value !== null && value !== undefined && typeof value === 'object' && !Array.isArray(value);
const text = (value: Json | undefined): string => (typeof value === 'string' ? value : '');
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, content?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};

/** The label of a key of the answer: the interface's name for it when it has one, else the key written as words, the way the CLI names it. */
function label(key: string): string {
  const words = key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  const translated = translate(`result.key.${key.toLowerCase()}` as MessageKey);
  return translated === `result.key.${key.toLowerCase()}` ? words : translated;
}

/** A value that is not a list or a record, as the person reads it. */
function scalar(value: Json): string {
  if (value === null) return translate('result.none');
  if (typeof value === 'boolean') return translate(value ? 'result.yes' : 'result.no');
  return String(value);
}

/** The label of a thing the CLI names in English when the interface has its name in the language of the screen. */
function known(key: string, cliLabel: string): string {
  const translated = translate(key as MessageKey);
  return translated === key ? cliLabel : translated;
}

/** Nothing to show: no text, no value, no item, no field. It is left out, so a card has only what tells something. */
function isEmpty(value: Json): boolean {
  if (value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.every(isEmpty);
  if (typeof value === 'object') return Object.values(value).every(isEmpty);
  return false;
}

/**
 * What a record is called, to head its card, and the field that says it, which the card does not repeat: its label in the language of
 * the screen, else its name, title or id.
 */
function headingOf(record: Record_, language: string): { heading: string; field: string } | null {
  const labels = record.labels;
  if (isRecord(labels)) {
    const wanted = language.toLowerCase();
    const found = Object.entries(labels).find(([code]) => code.toLowerCase() === wanted) ?? Object.entries(labels).find(([code]) => wanted.startsWith(`${code.toLowerCase()}-`));
    if (found && text(found[1])) return { heading: text(found[1]), field: 'labels' };
  }
  for (const key of ['name', 'title', 'label', 'identifier', 'id', 'global_id']) if (text(record[key])) return { heading: text(record[key]), field: key };
  return null;
}

/** The fields that name a thing for the machine, and not for the person: the phone leaves them out of a card, where there is no room for them. */
const TECHNICAL_FIELDS = ['id', 'global_id', 'identifier', 'iri', 'uri', 'urn', 'location', 'path'];

/** A field that names a thing for the machine: one of those, or an IRI or a path of something (`annotation_type_iri`, `dataset_path`). */
const isTechnical = (key: string): boolean => {
  const name = key.toLowerCase();
  return TECHNICAL_FIELDS.includes(name) || name.endsWith('_iri') || name.endsWith('_path');
};

/** One field of a record: its label above, and under it what it holds, the width of the card for both. */
function field(key: string, value: Json, language: string): HTMLElement {
  const row = element('div', 'assistant-card-field');
  if (isTechnical(key)) row.dataset.technical = 'true';
  row.append(element('span', 'assistant-card-label', label(key)));
  if (value !== null && typeof value === 'object') row.append(blockOf(value, language));
  else row.append(element('span', 'assistant-card-value', scalar(value)));
  return row;
}

/** The fields of a record, one under the other, the ones with nothing to show left out. */
function fields(record: Record_, language: string, skip: string[] = []): HTMLElement {
  const group = element('div', 'assistant-card-fields');
  for (const [key, value] of Object.entries(record)) if (!skip.includes(key) && !isEmpty(value)) group.append(field(key, value, language));
  return group;
}

const ENTITY_LINK_SOURCE = 'assistant_card_entity_link';

/**
 * Makes the card of a record a link to the entity it is, when its `global_id` is one of the entities of the open container: a click,
 * or Enter or Space on it, opens the tab of the entity, as a double click on it in a panel does. A record with no `global_id`, or one
 * the container does not have (not known yet, or not any more), stays a card.
 */
function openOnClick(card: HTMLElement, record: Record_): void {
  const id = text(record.global_id);
  if (!id) return;
  const found = EntityRepository.getInstance().find(id);
  if (!found) return;

  const open = (): void => {
    eventBus.publish('presentation.database.item.opened', ENTITY_LINK_SOURCE, { group: found.group.id, id });
  };
  card.classList.add('assistant-card-item-link');
  card.setAttribute('role', 'link');
  card.tabIndex = 0;
  card.addEventListener('click', open);
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  });
}

/**
 * A list or a record as a block. A list of records is a card for each item, headed by what the item is called; a list of the
 * rest is a bullet for each; a record is its fields, one under the other, and inside a record the next record leans on a line
 * at its side so that depth takes the width of a phone as little as it can.
 */
function blockOf(value: Json, language: string): HTMLElement {
  if (Array.isArray(value)) {
    const items = value.filter((item) => !isEmpty(item));
    if (items.every(isRecord)) {
      const cards = element('div', 'assistant-card-items');
      for (const item of items as Record_[]) {
        const card = element('div', 'assistant-card-item');
        const named = headingOf(item, language);
        if (named) card.append(element('strong', 'assistant-card-item-title', named.heading));
        card.append(fields(item, language, named ? [named.field] : []));
        openOnClick(card, item);
        cards.append(card);
      }
      return cards;
    }
    const list = element('ul', 'assistant-card-list');
    for (const item of items) {
      const row = element('li');
      if (item !== null && typeof item === 'object') row.append(blockOf(item, language));
      else row.textContent = scalar(item);
      list.append(row);
    }
    return list;
  }
  const nested = fields(value as Record_, language);
  nested.classList.add('assistant-card-nested');
  return nested;
}

/** A tree as nested lists, each node with its name and what it is. */
function tree(node: Record_): HTMLElement {
  const list = element('ul', 'assistant-card-tree');
  const item = element('li');
  item.append(element('span', 'assistant-card-node', text(node.name)));
  if (text(node.kind)) item.append(element('span', 'assistant-card-kind', text(node.kind)));
  const children = Array.isArray(node.children) ? node.children.filter(isRecord) : [];
  if (children.length > 0) {
    const nested = element('div', 'assistant-card-children');
    for (const child of children) nested.append(tree(child));
    item.append(nested);
  }
  list.append(item);
  return list;
}

/** The health of the container: whether it is healthy, and each verification, with the ones that did not hold in sight. */
function health(content: Record_): HTMLElement {
  const body = element('div');
  const healthy = content.healthy === true;
  body.append(element('p', 'assistant-card-lead', translate(healthy ? 'health.healthy' : 'health.unhealthy')));
  const list = element('ul', 'assistant-card-checks');
  for (const check of Array.isArray(content.checks) ? content.checks.filter(isRecord) : []) {
    const passed = check.passed === true;
    const state = passed ? 'ok' : check.warning === true ? 'warning' : 'failed';
    const row = element('li');
    row.dataset.state = state;
    row.append(element('span', 'assistant-card-mark', passed ? '✓' : state === 'warning' ? '!' : '✕'));
    row.append(element('span', undefined, known(`health.check.${text(check.identifier)}`, text(check.label))));
    list.append(row);
  }
  body.append(list);
  if (!healthy) body.append(element('p', 'assistant-card-hint', translate('health.hint')));
  return body;
}

/** What the container is: its title and description, and the tree of what it holds. */
function inspection(content: Record_): HTMLElement {
  const body = element('div');
  const rows = element('div', 'assistant-card-fields');
  for (const key of ['title', 'description', 'id'] as const) {
    if (!text(content[key])) continue;
    const row = element('div', 'assistant-card-field');
    if (key === 'id') row.dataset.technical = 'true';
    row.append(element('span', 'assistant-card-label', translate(`inspect.${key}`)), element('span', 'assistant-card-value', text(content[key])));
    rows.append(row);
  }
  body.append(rows);
  if (isRecord(content.tree)) {
    body.append(element('p', 'assistant-card-lead', translate('inspect.tree')));
    body.append(tree(content.tree));
  }
  return body;
}

/** The space the container uses: the total, and for each type of file the files, the size and a bar of how much of the whole it is. */
function usage(content: Record_): HTMLElement {
  const body = element('div');
  const totalBytes = typeof content.total_bytes === 'number' ? content.total_bytes : 0;
  const types = Array.isArray(content.types) ? content.types.filter(isRecord) : [];
  const filesTotal = typeof content.total_files === 'number' ? content.total_files : 0;
  const totalSize = types.length > 0 ? types.reduce((sum, item) => sum + (typeof item.bytes === 'number' ? item.bytes : 0), 0) : 0;
  body.append(element('p', 'assistant-card-lead', translate('usage.total', { files: filesTotal, size: sizeOf(totalBytes) })));
  const table = element('table', 'assistant-card-table');
  const head = element('tr');
  for (const key of ['usage.type', 'usage.files', 'usage.size'] as const) head.append(element('th', undefined, translate(key)));
  table.append(head);
  for (const item of types) {
    const bytes = typeof item.bytes === 'number' ? item.bytes : 0;
    const row = element('tr');
    const extension = text(item.extension);
    const kind = element('td');
    const cell = element('div', 'assistant-card-cell');
    cell.append(element('span', undefined, extension === '' ? translate('usage.noExtension') : extension));
    const bar = element('span', 'assistant-card-bar');
    bar.style.width = `${totalSize > 0 ? Math.max(2, Math.round((bytes / totalSize) * 100)) : 0}%`;
    cell.append(bar);
    kind.append(cell);
    row.append(kind, element('td', undefined, scalar(item.files ?? null)), element('td', undefined, sizeOf(bytes)));
    table.append(row);
  }
  body.append(table);
  return body;
}

/** A help: each command as it is typed, and under it what it does. */
function helpList(help: CommandHelp): HTMLElement {
  const list = element('div', 'assistant-card-items');
  for (const { usage: typed, description } of help.entries) {
    const item = element('div', 'assistant-card-item');
    item.append(element('code', 'assistant-card-usage', typed), element('p', 'assistant-card-description', description));
    list.append(item);
  }
  return list;
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
/** A size in the biggest unit that keeps it above one. */
function sizeOf(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${value} ${UNITS[unit]}` : `${value.toFixed(1)} ${UNITS[unit]}`;
}

/** The presentations of the commands that have one of their own, by the component, the flag that says what it does, and what it reads. */
const PRESENTERS: Array<{ component: string; flag: string; heading: MessageKey; present: (content: Record_) => HTMLElement }> = [
  { component: 'container', flag: '--health', heading: 'health.heading', present: health },
  { component: 'container', flag: '--inspect', heading: 'inspect.heading', present: inspection },
  { component: 'container', flag: '--usage', heading: 'usage.heading', present: usage },
];

/** Which presentation of its own the command line asks for, when there is one; an entity inspection is not the one of the container. */
function presenterOf(commandLine: string): (typeof PRESENTERS)[number] | undefined {
  let words: string[];
  try {
    words = splitCommandLine(commandLine);
  } catch {
    return undefined;
  }
  if (words[1] === 'container' && words.includes('--entity')) return undefined;
  return PRESENTERS.find((presenter) => words[1] === presenter.component && words.includes(presenter.flag));
}

/**
 * The answer of a command as a card: the severity and the title, and what the command returned. The commands that have a
 * presentation of their own show it in the language of the screen, with the details that matter; any other shows what it
 * returned as labelled rows and lists.
 */
export function presentCommandResult(commandLine: string, value: Record_, failed: boolean): HTMLElement {
  const severity = typeof value.severity === 'string' ? value.severity : failed ? 'ERROR' : 'INFO';
  const card = element('div', 'assistant-card');
  card.dataset.severity = severity;

  const help = failed ? null : helpOf(value);
  const presenter = presenterOf(commandLine);
  const content = isRecord(value.content) ? value.content : undefined;
  // What the command returned when it failed is not what it returns when it works: only the one that worked is presented as such.
  const presented = !failed && presenter !== undefined && content !== undefined;

  const header = element('div', 'assistant-card-header');
  header.append(element('span', 'assistant-card-badge', known(`result.severity.${severity}`, severity)));
  const heading = help ? translate('help.heading', { command: help.command }) : presented ? translate(presenter.heading) : text(value.title);
  if (heading) header.append(element('strong', undefined, heading));
  card.append(header);

  if (help) {
    card.append(helpList(help));
    return card;
  }
  if (presented) {
    card.append(presenter.present(content));
    return card;
  }
  if (text(value.description)) card.append(element('p', 'assistant-card-description', text(value.description)));
  if (value.content !== undefined && value.content !== null && !isEmpty(value.content)) card.append(blockOf(value.content, getLocale()));
  return card;
}

/** The heading of the answer of a command, in the language of the screen: the one its presentation has, else the title it answered. */
export function resultHeadingOf(commandLine: string, value: Record_): string {
  const help = helpOf(value);
  if (help) return translate('help.heading', { command: help.command });
  const presenter = presenterOf(commandLine);
  return presenter !== undefined && isRecord(value.content) ? translate(presenter.heading) : text(value.title);
}

/**
 * The card of an entity a command of the assistant created, as the card of a listing: the fields its facade gives the role of a
 * title head it and the ones it gives the role of a summary are its lines, label above value, in the order the entity has them. An
 * entity whose facade gives no field the role of a title is headed by its name, as the card of the table is. A field with no value is
 * left out.
 *
 * Raises:
 *   Error: a field of the card has no name in the language of the screen.
 */
export function presentCreatedEntity(entity: EntityItem, listing: Record<string, 'title' | 'summary'>, language: string): HTMLElement {
  const tag = language.toLowerCase();
  const filled = (role: 'title' | 'summary') => entity.fields.filter((field) => listing[field.name] === role && field.values.some((value) => value.trim()));
  const card = element('div', 'assistant-card');
  card.dataset.severity = 'INFO';

  const header = element('div', 'assistant-card-header');
  header.append(element('span', 'assistant-card-badge', known('result.severity.INFO', 'INFO')));
  const titled = filled('title');
  header.append(element('strong', undefined, titled.length > 0 ? titled.map((field) => field.values.join(', ')).join(' ') : entity.name));
  card.append(header);

  const rows = element('div', 'assistant-card-fields');
  for (const field of filled('summary')) {
    const label = field.labels[tag];
    if (!label) throw new Error(`The field ${field.name} of the entity ${entity.id} has no name in ${language}.`);
    const row = element('div', 'assistant-card-field');
    row.append(element('span', 'assistant-card-label', label), element('span', 'assistant-card-value', field.values.join(', ')));
    rows.append(row);
  }
  card.append(rows);
  return card;
}
