import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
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
   * it, or by the fallbacks when none does.
   */
  static accepts(): boolean {
    return false;
  }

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
