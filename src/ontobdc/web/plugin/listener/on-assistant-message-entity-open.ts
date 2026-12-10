import { asksToOpen, entitiesNamedIn } from '@/ontobdc/shared/adapter/entity-by-name';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
type MessageSent = AppEventMap[typeof MESSAGE_SENT];
const SOURCE = 'web_on_assistant_message_entity_open';

export class OnAssistantMessageEntityOpen {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Opens the tab of an entity of the open container when the person asks for it by its name, such as "open Cocoricó"; any other message is left to the other listeners.',
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person wrote a message to the assistant: this one acts on it when it starts with a verb of opening and names an entity.',
        type: 'str',
      },
    ],
  };

  private readonly message: MessageSent | undefined;

  constructor(event: AppEvent) {
    this.message = event.payload as MessageSent | undefined;
  }

  /** Whether the message asks to open something and names an entity of the open container. */
  static accepts(event: AppEvent): boolean {
    const message = event.payload as MessageSent | undefined;
    return message !== undefined && asksToOpen(message.text) && entitiesNamedIn(message.text).length > 0;
  }

  /** Opens the one entity the message names; when it names more than one with the same name, offers each as a button. */
  run(): void {
    if (!this.message || !asksToOpen(this.message.text)) return;
    const named = entitiesNamedIn(this.message.text);
    if (named.length === 0) return;
    if (named.length === 1) {
      const { group, item } = named[0];
      eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: translate('assistant.open.opened', { name: item.name }) });
      eventBus.publish('presentation.database.item.opened', SOURCE, { group: group.id, id: item.id });
      return;
    }
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
      text: translate('assistant.open.ambiguous'),
      suggestions: named.map(({ group, item }) => ({ label: `${item.name} — ${group.title}`, open: { group: group.id, id: item.id } })),
    });
  }
}
