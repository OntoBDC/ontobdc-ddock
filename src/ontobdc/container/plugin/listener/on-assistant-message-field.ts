import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { entityMention } from '@/ontobdc/shared/adapter/message-text';
import { sayFromOntology } from '@/ontobdc/shared/adapter/assistant-message';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { FieldMessageError, fieldOfMessage, fieldThinkingId, isFieldMessage } from '@/ontobdc/shared/adapter/message-field';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
type MessageSent = AppEventMap[typeof MESSAGE_SENT];
const SOURCE = 'container_on_assistant_message_field';

export class OnAssistantMessageField {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Changes a field of the entity whose tab is open when the person writes #<name of the field> <value>; any other message is left to the other listeners.',
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person wrote a message to the assistant: this one acts on it when its first character is a #.',
        type: 'str',
      },
    ],
  };

  private readonly message: MessageSent | undefined;

  constructor(private readonly event: AppEvent) {
    this.message = event.payload as MessageSent | undefined;
  }

  /** Whether the message changes a field: its first character is the one that marks it. */
  static accepts(event: AppEvent): boolean {
    const message = event.payload as MessageSent | undefined;
    return message !== undefined && isFieldMessage(message.text);
  }

  /**
   * Asks for the field to be saved, as the tab does. The assistant is writing until it says what came of it: when the message
   * cannot be taken, here; when the save is asked for, when the listener of the saves has said it.
   */
  async run(): Promise<void> {
    const message = this.message;
    if (!message || !OnAssistantMessageField.accepts(this.event)) return;

    const id = activeEntityId();
    const thinking = fieldThinkingId(id ?? crypto.randomUUID());
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id: thinking });
    let saving = false;
    try {
      const found = id === null ? null : EntityRepository.getInstance().find(id);
      if (id === null || found === null) return await sayFromOntology(SOURCE, 'presentation.assistant.field.entity_missing', {}, true);

      try {
        const { field, value } = fieldOfMessage(message.text, entityMention(id, found.item.name), found.item.fields, EntityRepository.getInstance().facadeOf(found.group.id));
        saving = true;
        eventBus.publish('presentation.entity.save.requested', SOURCE, { id, changes: { [field.name]: value } });
      } catch (error) {
        if (!(error instanceof FieldMessageError)) throw error;
        await sayFromOntology(SOURCE, error.identifier, error.parameters, true);
      }
    } finally {
      if (!saving) eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id: thinking });
    }
  }
}
