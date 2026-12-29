import { AssistantMobileWelcomeRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_mobile_welcome/port';
import { AssistantMobileWelcomeStateTransitionHandler } from '@/ontobdc/assistant/plugin/machine/assistant_mobile_welcome/machine';
import { currentMobileWelcomePorts } from '@/ontobdc/assistant/adapter/mobile-welcome-ports';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const LAYOUT_LOADED = 'presentation.main.layout.loaded';
const SOURCE = 'assistant_on_layout_loaded_welcome';

export class OnLayoutLoadedWelcome {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'assistant',
    description: 'Shows the welcome of the assistant on the mobile layout, with the Login and Connect remotely buttons, once the layout is mounted, and keeps a loading spinner in the assistant until that welcome appears or the load fails.',
    arguments: [
      {
        listen: [LAYOUT_LOADED],
        valued: false,
        description: 'The layout was mounted; this event carries no data.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent) {}

  /**
   * Only the mobile layout: a phone has no Home tab, so the welcome is the entry of the login. The loader still calls
   * `run` of a tier-0 listener when `accepts` is false, so `run` checks it too.
   */
  static accepts(_event: AppEvent): boolean {
    return currentMobileWelcomePorts().layout.mobile();
  }

  /** Hands the mobile layout to StandardAssistantMobileWelcome. The desktop layout is left as it is. */
  async run(): Promise<void> {
    if (!OnLayoutLoadedWelcome.accepts(this.event)) return;
    const ports = currentMobileWelcomePorts();
    const language = ports.locale.language();
    if (!language.trim()) throw new Error('The mobile welcome of the assistant has no language.');
    ports.presentation.loadingStarted();
    try {
      await new AssistantMobileWelcomeStateTransitionHandler({
        requestId: crypto.randomUUID(),
        etl: new Etl(),
        parameters: { [Request.LANGUAGE_KEY]: language },
        ports,
      }).execute();
    } finally {
      ports.presentation.loadingFinished();
    }
  }
}
