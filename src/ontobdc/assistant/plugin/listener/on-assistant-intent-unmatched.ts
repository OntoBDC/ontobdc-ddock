import { AssistantPhraseResolutionRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_phrase_resolution/port';
import { AssistantPhraseResolutionStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_phrase_resolution/machine';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UNMATCHED = 'presentation.assistant.intent.unmatched';
const SOURCE = 'assistant_on_intent_unmatched';

type UnmatchedIntent = AppEventMap[typeof UNMATCHED];

export class OnAssistantIntentUnmatched {
  static readonly METADATA: ListenerMetadata = {
    id: 'assistant_on_intent_unmatched',
    logical_component: 'assistant',
    description: 'Runs StandardAssistantPhraseResolution on a prompt that no catalog command matched, showing progress while it scores and clearing its own activity when it finishes or fails.',
    arguments: [
      {
        listen: [UNMATCHED],
        valued: true,
        parameter: 'text',
        description: 'What the person wrote.',
        type: 'str',
      },
    ],
  };

  private readonly message: UnmatchedIntent | undefined;

  constructor(event: AppEvent) {
    this.message = event.payload as UnmatchedIntent | undefined;
  }

  async run(): Promise<void> {
    if (!this.message?.text) throw new Error('The unmatched intent carries no text.');
    if (!this.message.language?.trim()) throw new Error('The unmatched intent carries no language.');
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.activity.started', SOURCE, { label: translate('assistant.intent.unmatched') });
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      await new AssistantPhraseResolutionStateTransitionHandler({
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
