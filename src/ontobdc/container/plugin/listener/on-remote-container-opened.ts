import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { RemoteContainerOpeningStateTransitionHandler } from '@/ontobdc/container/plugin/machine/remote_container_opening/machine';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const INSPECT_SUCCEEDED = 'presentation.container.remote.inspect.succeeded';
const SOURCE = 'container_on_remote_container_opened';

type Inspected = { container: string; answer: unknown };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export class OnRemoteContainerOpened {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Opens the container of the server that the inspection answered for.',
    arguments: [
      {
        listen: [INSPECT_SUCCEEDED],
        valued: true,
        parameter: 'container',
        description: 'URI of the container the server inspected.',
        type: 'str',
      },
    ],
  };

  private readonly inspected: Inspected | undefined;

  constructor(event: AppEvent) {
    this.inspected = event.payload as Inspected | undefined;
  }

  /** Opens the container from the folder of the project, and tells the person when it cannot. */
  async run(): Promise<void> {
    const container = this.inspected?.container;
    if (!container) throw new Error('The inspection of the remote container carries no container.');
    if (this.inspected?.answer === undefined) throw new Error(`The server answered nothing for the container "${container}".`);

    try {
      await new RemoteContainerOpeningStateTransitionHandler({ container }).execute();
    } catch (error) {
      eventBus.publish('presentation.container.remote.open.failed', SOURCE, { container, message: messageOf(error) });
    }
  }
}
