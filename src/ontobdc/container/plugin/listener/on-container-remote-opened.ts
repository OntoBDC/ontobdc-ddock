import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContextRepository } from '@/ontobdc/shared/adapter/context';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';

export class OnContainerRemoteOpened {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_container_remote_opened',
    logical_component: 'web',
    description: 'Responds when a remote container is opened: it is read as a local one is, and the messages about the project are the ones the server sends in its answers to the commands, not the ones of the application.',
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

  /** The messages about the project are not said here: the server says them, in its answers to the commands. */
  async run(): Promise<void> {
    const container = this.event.payload;
    if (!container?.folder) throw new Error('The opened remote container carries no folder.');
    await new ContextRepository(container.folder).set('container_availability', 'remote');

    // As for a local container, the refresh is what fills the panels: its success is what asks for the files, the entities and the annotations.
    // The command runs at the server, as the addon of the server answers it.
    eventBus.publish('presentation.main.command.requested', 'web_on_container_remote_opened', {
      requestId: crypto.randomUUID(),
      command: CONTAINER_REFRESH_COMMAND,
    });
  }
}
