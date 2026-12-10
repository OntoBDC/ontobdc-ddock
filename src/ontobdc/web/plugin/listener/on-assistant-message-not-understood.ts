import { sayFromOntology } from '@/ontobdc/shared/adapter/assistant-message';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
const SOURCE = 'web_on_assistant_message_not_understood';

export class OnAssistantMessageNotUnderstood {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Says the assistant could not understand the message of the person when no other listener of the messages, nor a fallback before it, takes it.',
    // The last of the fallbacks: what the ones before it did not take, it answers. Tier 2 is left to the addons: a server may
    // be asked first.
    fallback: 3,
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person wrote a message to the assistant.',
        type: 'str',
      },
    ],
  };

  /** The assistant is writing until the ontology has said it. */
  async run(): Promise<void> {
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      await sayFromOntology(SOURCE, 'presentation.assistant.message.not_understood', {}, true);
    } finally {
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id });
    }
  }
}
