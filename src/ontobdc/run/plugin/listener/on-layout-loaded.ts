import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { runFeatureMessageQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import type {
  PythonFeatureDevice,
  PythonFeatureEnvironment,
} from '@/ontobdc/shared/domain/model/python-command';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';

const LAYOUT_LOADED = 'presentation.main.layout.loaded';


export class OnLayoutLoaded {
  static readonly METADATA: ListenerMetadata = {
    id: 'run_on_layout_loaded',
    logical_component: 'run',
    description: "Looks up the assistant's welcome message once the layout is mounted.",
    arguments: [
      {
        listen: [LAYOUT_LOADED],
        valued: false,
        description: 'The layout was mounted; this event carries no data.',
        type: 'str',
      },
    ],
  };

  constructor(_event: AppEvent) {}

  /** Asks brasidatacenter's feature ontology for the welcome message and posts it to the assistant. */
  async run(): Promise<void> {
    const device: PythonFeatureDevice = isMobile() ? 'Mobile' : 'Desktop';
    const environment: PythonFeatureEnvironment = 'Browser';

    await waitForPythonReady();
    const language = getLocale();
    const { messages } = await runFeatureMessageQuery(
      OnLayoutLoaded.METADATA.id,
      LAYOUT_LOADED,
      device,
      environment,
      language,
      // What the application is called is the word of its brand, `lang.applicationWelcome` of the config.
      { applicationWelcome: Config.lang('applicationWelcome', language) },
    );
    if (messages === null) return;

    for (const message of messages) eventBus.publish('presentation.assistant.reply.requested', OnLayoutLoaded.METADATA.id, { text: message.text, options: message.options });
  }
}
