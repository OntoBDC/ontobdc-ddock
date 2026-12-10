import { containerTitle } from '@/ontobdc/shared/adapter/container-title';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContextRepository } from '@/ontobdc/shared/adapter/context';
import { runFeatureMessageQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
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

    // The terminal shows this command and the run listener executes it, as both hear the same event.
    eventBus.publish('presentation.main.command.requested', 'web_on_container_local_opened', {
      requestId: crypto.randomUUID(),
      command: CONTAINER_REFRESH_COMMAND,
    });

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
