import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UNMATCHED = 'presentation.assistant.options.unmatched';
const SOURCE = 'assistant_on_options_unmatched';

type UnmatchedOptions = AppEventMap[typeof UNMATCHED];

export class OnAssistantOptionsUnmatched {
  static readonly METADATA: ListenerMetadata = {
    id: 'assistant_on_options_unmatched',
    logical_component: 'assistant',
    description: 'Answers the person, as an assistant reply, that nothing close to the prompt was found.',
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

  private readonly message: UnmatchedOptions | undefined;

  constructor(event: AppEvent) {
    this.message = event.payload as UnmatchedOptions | undefined;
  }

  run(): void {
    if (!this.message?.text) throw new Error('The unmatched options carry no text.');
    if (!this.message.language?.trim()) throw new Error('The unmatched options carry no language.');
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
      text: translate('assistant.optionsUnmatched'),
    });
  }
}
