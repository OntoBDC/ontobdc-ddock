import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/** An entity of the repository, with the group of the dataset that keeps it. */
export type EntityOfGroup = { group: EntityGroup; item: EntityItem };

/**
 * A button an addon puts on the bar of the tab of an entity, to the left of the ones of the core. A file in the
 * `plugin/action` folder of an addon exports one as its default; taking the file away takes the button away.
 * The button publishes `presentation.entity.action.requested` with the `id` of the action and the global id of the entity:
 * what that asks for is up to the listeners of the addon.
 */
export type EntityAction = {
  /** Unique among the actions of the addons, and different from the ones of the core; it is the `data-action` of the button. */
  id: string;
  /** The inside of the SVG of the button, in a 16 by 16 box, drawn with a stroke as the buttons of the core are. */
  icon: string;
  /** Tooltip and accessible name of the button. */
  label: MessageKey;
  /** Whether the button is on the bar of this entity. It is asked each time the tab is drawn, so it has to answer at once; what it depends on and that changes later is told by `presentation.entity.actions.changed`. */
  applies: (entity: EntityOfGroup) => boolean;
};

/** The buttons of the core, which an action of an addon cannot take the name of. */
const CORE_ACTIONS: ReadonlySet<string> = new Set(['comment', 'edit', 'save', 'discard', 'delete', 'refresh']);

const modules = import.meta.glob<EntityAction>('@/addon/*/ddock/plugin/action/*.ts', { eager: true, import: 'default' });

/** The buttons the addons put on the bar of the tab of an entity, in the order of their files. */
export function entityActions(): EntityAction[] {
  const actions: EntityAction[] = [];
  for (const path of Object.keys(modules).sort()) {
    const action = modules[path];
    if (!action || typeof action.id !== 'string' || !action.id) throw new Error(`The action of ${path} does not export an action as its default.`);
    if (CORE_ACTIONS.has(action.id) || actions.some((other) => other.id === action.id)) throw new Error(`The action "${action.id}" of ${path} is already taken.`);
    actions.push(action);
  }
  return actions;
}
