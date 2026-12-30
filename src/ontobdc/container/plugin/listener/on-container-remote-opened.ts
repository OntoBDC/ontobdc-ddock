import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { containerTitle } from '@/ontobdc/shared/adapter/container-title';
import { ContextRepository } from '@/ontobdc/shared/adapter/context';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';

export class OnContainerRemoteOpened {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_container_remote_opened',
    logical_component: 'web',
    description: 'Responds when a remote container is opened: the assistant says which container the person is connected to, with its description, and it is read as a local one is.',
    arguments: [
      {
        listen: ['presentation.container.remote.opened'],
        valued: false,
        description: 'A remote container was opened.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent<ContainerOpened>) {}

  /**
   * Raises:
   *   Error: the event carries no container with a folder, or its inspection carries no title.
   */
  async run(): Promise<void> {
    const container = this.event.payload;
    if (!container?.folder) throw new Error('The opened remote container carries no folder.');
    await new ContextRepository(container.folder).set('container_availability', 'remote');

    const description = container.inspect.content.description?.trim();
    eventBus.publish('presentation.assistant.reply.requested', 'web_on_container_remote_opened', {
      text: `${translate('container.connected', { name: containerTitle(container) })}\n${description || translate('container.connected.noDescription')}`,
    });

    // As for a local container, the refresh is what fills the panels: its success is what asks for the files, the entities and the annotations.
    // The command runs at the server, as the addon of the server answers it.
    eventBus.publish('presentation.main.command.requested', 'web_on_container_remote_opened', {
      requestId: crypto.randomUUID(),
      command: CONTAINER_REFRESH_COMMAND,
    });
  }
}
