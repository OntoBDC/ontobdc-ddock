import { AssistantBestOptionsRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_best_options/port';
import { AssistantBestOptionsStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_best_options/machine';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { isRemoteContainerOpen } from '@/ontobdc/shared/adapter/remote-jobs';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UNMATCHED = 'presentation.assistant.phrase.unmatched';
const SOURCE = 'assistant_on_phrase_unmatched';

type UnmatchedPhrase = AppEventMap[typeof UNMATCHED];

export class OnAssistantPhraseUnmatched {
  static readonly METADATA: ListenerMetadata = {
    id: 'assistant_on_phrase_unmatched',
    logical_component: 'assistant',
    description: 'Runs StandardAssistantBestOptions on a prompt that no catalog command and no usage-ontology phrase matched, when the open container is not of a server, showing progress while it scores and clearing its own activity when it finishes or fails.',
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

  /**
   * A local container, or none: the five closest options are scored here. A container of the server is left to the listener
   * that asks the server. The loader still calls `run` of a tier-0 listener when `accepts` is false, so `run` checks it too.
   */
  static accepts(_event: AppEvent): boolean {
    return !isRemoteContainerOpen();
  }

  async run(): Promise<void> {
    if (!OnAssistantPhraseUnmatched.accepts(this.event)) return;
    if (!this.message?.text) throw new Error('The unmatched phrase carries no text.');
    if (!this.message.language?.trim()) throw new Error('The unmatched phrase carries no language.');
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.activity.started', SOURCE, { label: translate('assistant.phrase.unmatched') });
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      await new AssistantBestOptionsStateTransitionHandler({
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
