import { containerTitle } from '@/ontobdc/shared/adapter/container-title';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContextRepository } from '@/ontobdc/shared/adapter/context';
import { runFeatureMessageQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import type {
  PythonFeatureDevice,
  PythonFeatureEnvironment,
} from '@/ontobdc/shared/domain/model/python-command';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';

const CONTAINER_OPENED = 'presentation.container.opened';

export class OnContainerLocalOpened {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_container_local_opened',
    logical_component: 'web',
    description: 'Responds when a local container is opened.',
    arguments: [
      {
        listen: ['presentation.container.local.opened'],
        valued: false,
        description: 'A local container was opened.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent<ContainerOpened>) {}

  async run(): Promise<void> {
    const container = this.event.payload;
    if (container?.access === 'read') return;
    if (!container?.folder) throw new Error('The opened local container carries no folder.');
    await new ContextRepository(container.folder).set('container_availability', 'local');

    // The container was refreshed to be opened (the attach, or the creation and its health, run the whole refresh): what follows a refresh
    // follows the opening, and the refresh is not run again, which for a large project takes as long as the attach did.
    eventBus.publish('presentation.container.refresh.completed', 'web_on_container_local_opened', { requestId: crypto.randomUUID() });

    await this.publishContainerOpenedMessage(container);
  }

  private async publishContainerOpenedMessage(container: ContainerOpened): Promise<void> {
    const description = container.inspect.content.description?.trim();
    const device: PythonFeatureDevice = isMobile() ? 'Mobile' : 'Desktop';
    const environment: PythonFeatureEnvironment = 'Browser';

    await waitForPythonReady();
    const language = getLocale();
    const { messages } = await runFeatureMessageQuery(
      OnContainerLocalOpened.METADATA.id,
      CONTAINER_OPENED,
      device,
      environment,
      language,
      { access: Config.lang('accessLocal', language), name: containerTitle(container), ...(description ? { description } : {}) },
    );
    if (messages === null) return;

    for (const message of messages) eventBus.publish('presentation.assistant.reply.requested', OnContainerLocalOpened.METADATA.id, { text: message.text, options: message.options });
  }
}
