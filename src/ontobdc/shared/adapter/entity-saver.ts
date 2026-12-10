import type { EntitySaver } from '@/ontobdc/shared/domain/model/entity-saver';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';

/** The savers of the addons, each one the `saver` of a file of `plugin/save` of the addon. */
const modules = import.meta.glob<{ saver?: EntitySaver }>(['@/addon/*/ddock/plugin/save/*.ts', '!@/addon/*/ddock/plugin/save/*.d.ts'], { eager: true });

/** The saver of an addon that saves the entity, or none when the container saves it. */
export function saverOf(group: EntityGroup, item: EntityItem): EntitySaver | undefined {
  return Object.values(modules)
    .flatMap((module) => (module.saver ? [module.saver] : []))
    .find((saver) => saver.handles(group, item));
}
