import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
const SOURCE = 'web_on_assistant_message_sent_shown';

export class OnAssistantMessageSentShown {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Brings the tab of the assistant to the front when the person sends it a message, whatever is open, so the answer is seen without looking for it.',
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person sent a message to the assistant.',
        type: 'str',
      },
    ],
  };

  /**
   * It takes no message: it only brings the tab to the front, and the message is still answered by the listener that takes
   * it. On daybreak-release a tier-0 listener still runs even when `accepts` is false; `accepts` is asked only of a lower
   * tier when a fallback is deciding whether someone already took the event.
   */
  static accepts(): boolean {
    return false;
  }

  constructor(_event: AppEvent) {}

  /** Asks for the tab of the assistant, which activates it when it is there; on a phone, a tab asked for also closes the menu. */
  run(): void {
    eventBus.publish('presentation.main.panel.open.requested', SOURCE, {
      container: 'assistant',
      id: 'assistant',
      component: 'assistant',
      title: translate('assistant.tab'),
    });
  }
}
