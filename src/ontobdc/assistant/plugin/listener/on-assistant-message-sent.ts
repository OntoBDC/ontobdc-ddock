import { isCommandMessage } from '@/ontobdc/assistant/adapter/command-message';
import { AssistantCommandTurnRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_command_turn/port';
import { AssistantCommandTurnStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_command_turn/machine';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
const SOURCE = 'assistant_on_message_sent';

type MessageSent = AppEventMap[typeof MESSAGE_SENT];

export class OnAssistantMessageSent {
  static readonly METADATA: ListenerMetadata = {
    id: 'assistant_on_message_sent',
    logical_component: 'assistant',
    description: 'Starts a command turn when the person wrote a command, and otherwise says the message is natural language.',
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: true,
        parameter: 'text',
        description: 'What the person wrote.',
        type: 'str',
      },
    ],
  };

  private readonly message: MessageSent | undefined;

  constructor(event: AppEvent) {
    this.message = event.payload as MessageSent | undefined;
  }

  /**
   * A command is handed to StandardAssistantCommandTurn. Any other message is published as natural language
   * and the command machine is not run. What goes wrong is thrown, and the listener loader tells it.
   */
  async run(): Promise<void> {
    if (!this.message?.text) throw new Error('The message to the assistant carries no text.');
    const text = this.message.text;
    const language = getLocale();
    if (!language) throw new Error('The turn has no language.');
    if (!isCommandMessage(text)) {
      eventBus.publish('presentation.assistant.message.natural_language', SOURCE, { text, language });
      return;
    }
    const outcome = await new AssistantCommandTurnStateTransitionHandler({
      requestId: crypto.randomUUID(),
      etl: new Etl(),
      parameters: { [Request.MESSAGE_KEY]: text, [Request.LANGUAGE_KEY]: language },
    }).execute();
    eventBus.publish('presentation.assistant.command.shown', SOURCE, {
      command: outcome.command,
      result: outcome.result,
      failed: outcome.failed,
      ...(outcome.help ? { help: outcome.help } : {}),
    });
  }
}
