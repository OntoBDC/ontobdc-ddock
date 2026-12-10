import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const COMMAND_ANSWERED = 'presentation.remote.command.answered';
type CommandAnswered = AppEventMap[typeof COMMAND_ANSWERED];
const SOURCE = 'web_on_remote_command_answered';

export class OnRemoteCommandAnswered {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Makes the assistant say the messages a server sent in its answer to a command that are for the layout the application has, the desktop or the mobile, with the commands they suggest as buttons.',
    arguments: [
      {
        listen: [COMMAND_ANSWERED],
        valued: false,
        description: 'A server answered a command; its `messages` for this layout are what the assistant says, one after the other, in the order the server gave them.',
        type: 'str',
      },
    ],
  };

  private readonly answered: CommandAnswered | undefined;

  constructor(event: AppEvent) {
    this.answered = event.payload as CommandAnswered | undefined;
  }

  run(): void {
    if (!this.answered) throw new Error('The answer of the server carries no payload.');
    const device = isMobile() ? 'mobile' : 'desktop';
    for (const message of this.answered.payload.messages) {
      if (!message.devices.includes(device)) continue;
      eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
        text: message.text,
        failed: message.failed,
        ...(message.suggestions ? { suggestions: message.suggestions } : {}),
      });
    }
  }
}
