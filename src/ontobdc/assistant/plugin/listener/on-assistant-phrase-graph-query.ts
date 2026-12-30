import { AssistantGraphQueryRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_graph_query/port';
import { AssistantGraphQueryStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_graph_query/machine';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UNMATCHED = 'presentation.assistant.phrase.unmatched';
const SOURCE = 'assistant_on_phrase_graph_query';

type UnmatchedPhrase = AppEventMap[typeof UNMATCHED];

export class OnAssistantPhraseGraphQuery {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'assistant',
    description: 'Runs StandardAssistantGraphQuery on a prompt that no catalog command and no usage-ontology phrase matched, before the local best options and before the remote server.',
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

  private readonly message: UnmatchedPhrase | undefined;

  constructor(private readonly event: AppEvent) {
    this.message = event.payload as UnmatchedPhrase | undefined;
  }

  async run(): Promise<void> {
    if (!this.message?.text) throw new Error('The unmatched phrase carries no text.');
    if (!this.message.language?.trim()) throw new Error('The unmatched phrase carries no language.');
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.activity.started', SOURCE, { label: translate('assistant.graphQuery.working') });
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      await new AssistantGraphQueryStateTransitionHandler({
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
