import { entityMention } from '@/ontobdc/shared/adapter/message-text';
import { sayFromOntology } from '@/ontobdc/shared/adapter/assistant-message';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { fieldThinkingId } from '@/ontobdc/shared/adapter/message-field';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const SAVED = 'presentation.entity.saved';
const SAVE_FAILED = 'presentation.entity.save.failed';
const SOURCE = 'container_on_entity_saved_message';

export class OnEntitySavedMessage {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Says in the assistant that the changes of an entity were saved, or that they could not be, with the message the ontology gives.',
    arguments: [
      {
        listen: [SAVED, SAVE_FAILED],
        valued: true,
        parameter: 'id',
        description: 'Global id of the entity that was saved, or whose save failed.',
        type: 'str',
      },
    ],
  };

  private readonly event: AppEvent;

  constructor(event: AppEvent) {
    this.event = event;
  }

  /** Asks brasidatacenter's feature ontology for the message of the event, in the layout and the language of the screen. */
  async run(): Promise<void> {
    const payload = this.event.payload as AppEventMap[typeof SAVED] | AppEventMap[typeof SAVE_FAILED] | undefined;
    if (!payload?.id) throw new Error('The save event carries no entity id.');
    try {
      const found = EntityRepository.getInstance().find(payload.id);
      if (!found) throw new Error(`The entity ${payload.id} is not one the container shows.`);

      const failed = this.event.type === SAVE_FAILED;
      await sayFromOntology(
        SOURCE,
        failed ? SAVE_FAILED : SAVED,
        { entity: entityMention(payload.id, found.item.name), ...(failed ? { message: (payload as AppEventMap[typeof SAVE_FAILED]).message } : {}) },
        failed,
      );
    } finally {
      // If a message asked for this save, the assistant was writing until now; a save that no message asked for is nothing to it.
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id: fieldThinkingId(payload.id) });
    }
  }
}
