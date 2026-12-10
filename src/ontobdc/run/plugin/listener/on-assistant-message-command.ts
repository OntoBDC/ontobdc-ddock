import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { isCommandLine, MESSAGE_COMMAND_SOURCE } from '@/ontobdc/shared/adapter/message-command';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
type MessageSent = AppEventMap[typeof MESSAGE_SENT];

export class OnAssistantMessageCommand {
  static readonly METADATA: ListenerMetadata = {
    id: MESSAGE_COMMAND_SOURCE,
    logical_component: 'run',
    description: 'Runs what the person wrote to the assistant when it is a command; any other message is left to the other listeners.',
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person wrote a message to the assistant.',
        type: 'str',
      },
    ],
  };

  private readonly message: MessageSent | undefined;

  constructor(private readonly event: AppEvent) {
    this.message = event.payload as MessageSent | undefined;
  }

  /** Whether the message is a command. */
  static accepts(event: AppEvent): boolean {
    const message = event.payload as MessageSent | undefined;
    return message !== undefined && isCommandLine(message.text);
  }

  /** Runs the command, and says the assistant is writing until the answer of the command is in the conversation. */
  run(): void {
    if (!this.message || !OnAssistantMessageCommand.accepts(this.event)) return;

    const requestId = crypto.randomUUID();
    eventBus.publish('presentation.assistant.thinking.started', MESSAGE_COMMAND_SOURCE, { id: requestId });
    // The assistant is subscribed before this, so it has drawn the answer when this hears it.
    const stops: Array<() => void> = [];
    const finish = (): void => {
      stops.forEach((stop) => stop());
      eventBus.publish('presentation.assistant.thinking.finished', MESSAGE_COMMAND_SOURCE, { id: requestId });
    };
    stops.push(
      eventBus.subscribe('presentation.main.code.success', ({ payload }) => { if (payload?.requestId === requestId) finish(); }),
      eventBus.subscribe('presentation.main.code.failure', ({ payload }) => { if (payload?.requestId === requestId) finish(); }),
      eventBus.subscribe('presentation.main.command.invalid', ({ payload }) => { if (payload?.requestId === requestId) finish(); }),
    );
    eventBus.publish('presentation.main.command.requested', MESSAGE_COMMAND_SOURCE, { requestId, command: this.message.text });
  }
}
