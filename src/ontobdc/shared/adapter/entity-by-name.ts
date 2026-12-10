import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { translate } from '@/ontobdc/shared/plugin/i18n';

/** An entity of the container that is open, with the group it is in. */
export type NamedEntity = { group: EntityGroup; item: EntityItem };

/** The text without accents or capitals, so that "cocoricó" is "Cocoricó". */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether the message asks to open something: it starts with one of the verbs the language of the screen has for it
 * (`assistant.open.verbs`, an alternation of the verbs written in small letters and without accents, as the message is compared).
 */
export function asksToOpen(message: string): boolean {
  return new RegExp(`^\\s*(?:${translate('assistant.open.verbs')})(?![\\p{L}\\p{N}])`, 'u').test(plain(message));
}

/**
 * The entities of the open container whose name is in the message, as whole words and ignoring accents and capitals. When
 * several are named, the ones with the longest name are kept: "Cocoricó Dois" is not "Cocoricó".
 */
export function entitiesNamedIn(message: string): NamedEntity[] {
  const text = plain(message);
  const found: Array<NamedEntity & { length: number }> = [];
  for (const group of EntityRepository.getInstance().all()) {
    for (const item of group.items) {
      const name = plain(item.name);
      if (name.length < 2) continue;
      if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, 'u').test(text)) found.push({ group, item, length: name.length });
    }
  }
  const longest = Math.max(0, ...found.map((entity) => entity.length));
  return found.filter((entity) => entity.length === longest).map(({ group, item }) => ({ group, item }));
}
