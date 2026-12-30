import { askServerAssistant } from '@/ontobdc/assistant/adapter/server-assistant';
import { AssistantIntentResolutionRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_intent_resolution/port';
import { AssistantIntentResolutionStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_intent_resolution/machine';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const NATURAL_LANGUAGE = 'presentation.assistant.message.natural_language';
const SOURCE = 'assistant_on_message_natural_language';

type NaturalLanguageMessage = AppEventMap[typeof NATURAL_LANGUAGE];

export class OnAssistantMessageNaturalLanguage {
  static readonly METADATA: ListenerMetadata = {
    id: 'assistant_on_message_natural_language',
    logical_component: 'assistant',
    description: 'Runs StandardAssistantIntentResolution on a natural language prompt, scoring it against the CLI command catalog, showing progress while it scores and clearing it when it finishes or fails.',
    arguments: [
      {
        listen: [NATURAL_LANGUAGE],
        valued: true,
        parameter: 'text',
        description: 'What the person wrote.',
        type: 'str',
      },
    ],
  };

  private readonly message: NaturalLanguageMessage | undefined;

  constructor(event: AppEvent) {
    this.message = event.payload as NaturalLanguageMessage | undefined;
  }

  async run(): Promise<void> {
    if (!this.message?.text) throw new Error('The natural language message carries no text.');
    if (!this.message.language?.trim()) throw new Error('The natural language message carries no language.');
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.activity.started', SOURCE, { label: translate('assistant.naturalLanguage') });
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      // An application whose commands run at the server has no Python in the browser, so the catalog of the commands
      // (`ontobdc --json`) and the ways of asking cannot be read here: the server understands the message.
      if (Runtime.isServer()) {
        await askServerAssistant(SOURCE, this.message.text, this.message.language);
        return;
      }
      await new AssistantIntentResolutionStateTransitionHandler({
        requestId: id,
        etl: new Etl(),
        parameters: { [Request.TEXT_KEY]: this.message.text, [Request.LANGUAGE_KEY]: this.message.language },
      }).execute();
    } finally {
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id });
      eventBus.publish('presentation.assistant.activity.finished', SOURCE);
    }
  }
}
