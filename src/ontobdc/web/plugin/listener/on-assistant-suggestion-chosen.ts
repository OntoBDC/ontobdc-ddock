import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const CHOSEN = 'presentation.assistant.suggestion.chosen';
type Chosen = AppEventMap[typeof CHOSEN];
const SOURCE = 'web_on_assistant_suggestion_chosen';
/** A value the person has to say, as the usage ontology writes it in the line of a command. */
const VALUE_TO_SAY = /\{[A-Za-z_]+\}/;

export class OnAssistantSuggestionChosen {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Runs the command the person chose among the ones the assistant suggested, as if the person had written it; when the line has a value to say, puts it in the box of the messages for the person to finish.',
    arguments: [
      {
        listen: [CHOSEN],
        valued: false,
        description: 'The person chose one of the suggested commands.',
        type: 'str',
      },
    ],
  };

  private readonly chosen: Chosen | undefined;

  constructor(event: AppEvent) {
    this.chosen = event.payload as Chosen | undefined;
  }

  run(): void {
    if (!this.chosen) throw new Error('The chosen suggestion carries no command line.');
    const { commandLine } = this.chosen;
    if (!commandLine.trim()) throw new Error('The chosen suggestion carries no command line.');
    if (VALUE_TO_SAY.test(commandLine)) eventBus.publish('presentation.assistant.input.fill.requested', SOURCE, { text: commandLine });
    else eventBus.publish('presentation.assistant.message.sent', SOURCE, { text: commandLine });
  }
}
