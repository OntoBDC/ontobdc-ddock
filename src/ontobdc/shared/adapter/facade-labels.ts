import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext } from '@/ontobdc/shared/domain/model/capability';

export type FacadeField = {
  identifier: string;
  order?: number;
  editable?: boolean;
  /** The IRI of the value generator that gives the field its value on creation when none was given. */
  default?: string | null;
  /** The value the facade gives the field on every instance created without one: it is not asked for. */
  default_value?: string | null;
  /** The entity the field points to belongs to the entity: it is made for it, not chosen, and deleted with it. */
  owned?: boolean;
  /** The field has to have a value. */
  required?: boolean;
  /** The field holds a list: its values are separated by `|`. */
  multivalued?: boolean;
  labels: Record<string, string>;
  /** The only values the field takes, when the facade lists them. */
  options?: string[];
  /** The property the value is written to, an IRI. */
  maps_to_resource?: string;
  /** What the field is in the card of the entity in a listing on a small screen: its title or part of its summary; none when it is not in the card. */
  listing?: 'title' | 'summary' | null;
  /** The identifiers of the entity types the field belongs to; none when it belongs to every entity. */
  applies_to?: string[];
  /** The names of the options, by option and lower-case language tag. */
  option_labels?: Record<string, Record<string, string>>;
  /** The datatype of the values, an IRI such as `http://www.w3.org/2001/XMLSchema#dateTime`. */
  datatype?: string;
  /** The masks the values are shown with, by language (`csvw:format`). */
  formats?: Record<string, string>;
  /** The visualization the field asks for in place of text, and the files it shows. */
  alternative_visualization?: { iri: string; accepts: { mime_types: string[]; extensions: string[] } } | null;
  /** The facade of the resources the values of the field point to; absent for a plain text field. */
  resource_facade?: { resource_iri: string | null; /** The entity types a field that points to entities can point to; none when it can point to any. */ entity_types?: string[]; /** What each of those types is called, by type and by language. */ entity_type_labels?: Record<string, Record<string, string>>; fields: FacadeField[] } | null;
};
export type Facade = {
  name?: string;
  labels?: Record<string, string>;
  /** An instance of the entity can be deleted; a facade that does not say so forbids it. */
  deletable?: boolean;
  /** An instance of the entity can be commented on; a facade that does not say so forbids it. */
  commentable?: boolean;
  /** An instance of the entity can be created; a facade that does not say so forbids it. */
  creatable?: boolean;
  /** The identifier of the field whose value decides which of the other fields an entity has (`applies_to`); null when the facade declares none. */
  discriminator?: string | null;
  fields: FacadeField[];
};

/** The name in the language, else in its base language, else English; none if there is none. */
/**
 * Marks the value of each field as still being worked out (`text`: a mask on a text; `visual`: a
 * visualization in place of it), so the panel draws a skeleton in its place until it is cleared.
 * A field with no value is left as it is.
 */
export function markPending(panel: HTMLElement, fields: ReadonlyMap<string, 'text' | 'visual'>): void {
  for (const term of panel.querySelectorAll<HTMLElement>('.entity-fields dt[data-field]')) {
    const kind = fields.get(term.dataset.field ?? '');
    const detail = term.nextElementSibling as HTMLElement | null;
    if (kind && detail && !detail.classList.contains('entity-empty')) {
      detail.dataset.pending = kind;
      expire(detail);
    }
  }
}

/** The longest a field waits behind a skeleton, whatever became of what it waits for: a skeleton is never left for good. */
const PENDING_LIMIT_MS = 30000;
const expiries = new WeakMap<HTMLElement, number>();

function expire(detail: HTMLElement): void {
  window.clearTimeout(expiries.get(detail));
  expiries.set(detail, window.setTimeout(() => { delete detail.dataset.pending; }, PENDING_LIMIT_MS));
}

/** Takes the skeleton off the fields named, or off every field when none is named. */
export function clearPending(panel: HTMLElement, identifiers?: Iterable<string>): void {
  const named = identifiers === undefined ? undefined : new Set(identifiers);
  for (const term of panel.querySelectorAll<HTMLElement>('.entity-fields dt[data-field]')) {
    if (named && !named.has(term.dataset.field ?? '')) continue;
    const detail = term.nextElementSibling as HTMLElement | null;
    if (!detail) continue;
    delete detail.dataset.pending;
    window.clearTimeout(expiries.get(detail));
  }
}

export function nameIn(labels: Record<string, string> | undefined, locale: string): string | undefined {
  const tag = locale.toLowerCase();
  return labels?.[tag] ?? labels?.[tag.split('-')[0]] ?? labels?.en;
}

/** The mounted entity panel of the request, and the facade a previous state found for it. */
export function panelAndFacade(context: CapabilityContext): { panel: HTMLElement; facade: Facade } {
  const { id, panelId } = context.parameters;
  if (!id || !panelId) throw new Error('Entity label resolution requires entity and panel ids.');
  const panel = document.getElementById(panelId);
  if (!panel?.isConnected) throw new Error(`The entity panel ${panelId} is not mounted.`);
  const record = context.etl.read('set_up_entity_facade', context.requestId, 'entity_facade_found');
  const facade = (record?.result as { facade?: Facade } | undefined)?.facade;
  if (!facade || !Array.isArray(facade.fields)) throw new Error(`The entity ${id} has no facade whose labels can be resolved.`);
  return { panel, facade };
}

/**
 * Applies the facade's names to the panel now, and again whenever the tab draws
 * its own labels again (the language changed, or the container was read again),
 * for as long as the panel is in the page. Setting the same panel up again
 * replaces what was kept before. Returns the language it applied.
 */
export async function keepApplied(
  panel: HTMLElement,
  registry: WeakMap<HTMLElement, () => void>,
  apply: (locale: string) => void,
): Promise<string> {
  // Loaded here, not at the top: the i18n module sets the page language as it loads,
  // and the machine loads every capability of the module to find the one it runs.
  const { getLocale, onLocaleChange } = await import('@/ontobdc/shared/plugin/i18n');
  registry.get(panel)?.();
  const refresh = (locale: string = getLocale()): void => {
    // A tab that is not the active one is out of the page (Dockview takes it out), and comes back as it is:
    // it is applied all the same, and only a tab that was disposed is let go.
    if (panel.dataset.disposed === 'true') return stop();
    // While the entity is edited its fields are what the person is changing: what was applied is not put over them, and comes back when the editing ends and the tab is read again.
    if (panel.dataset.mode === 'editing') return;
    apply(locale);
  };
  const unsubscribers = [
    onLocaleChange(refresh),
    eventBus.subscribe('presentation.container.entities.found', () => refresh()),
    eventBus.subscribe('presentation.container.entity.found', () => refresh()),
  ];
  const stop = (): void => {
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    registry.delete(panel);
  };
  registry.set(panel, stop);
  refresh();
  return getLocale();
}
