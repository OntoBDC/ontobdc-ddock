import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContextRepository } from '@/ontobdc/shared/adapter/context';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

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
  }
}
