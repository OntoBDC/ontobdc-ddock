import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const CONNECT_REQUESTED = 'presentation.container.connect.requested';
const SOURCE = 'container_on_connect_requested_busy';

export class OnContainerConnectRequestedBusy {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Darkens the application with a spinner from the moment the person chooses a container of the server until it is open, or could not be, so the wait is not taken for nothing happening.',
    arguments: [
      {
        listen: [CONNECT_REQUESTED],
        valued: true,
        parameter: 'container',
        description: 'URI of the container, as the server lists it.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent) {}

  run(): void {
    const done = showBusy(translate('busy.remote'));
    const stops: Array<() => void> = [];
    const finish = (): void => {
      stops.forEach((stop) => stop());
      done();
    };
    stops.push(
      eventBus.subscribe('presentation.container.remote.opened', finish),
      eventBus.subscribe('presentation.container.remote.inspect.failed', finish),
      eventBus.subscribe('presentation.container.remote.open.failed', finish),
      eventBus.subscribe('presentation.container.open.failed', finish),
    );
  }
}
