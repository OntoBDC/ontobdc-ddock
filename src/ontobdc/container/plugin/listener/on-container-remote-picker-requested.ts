import { showRemoteContainers } from '@/ontobdc/shared/adapter/remote-container-dialog';
import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const PICKER_REQUESTED = 'presentation.container.remote.picker.requested';

export class OnContainerRemotePickerRequested {
  static readonly METADATA: ListenerMetadata = {
    id: 'container_on_remote_picker_requested',
    logical_component: 'container',
    description: 'Opens the modal with the containers of the server when the person asks to pick one.',
    arguments: [
      {
        listen: [PICKER_REQUESTED],
        valued: false,
        description: 'The person asked to pick a container of the server.',
        type: 'str',
      },
    ],
  };

  constructor(_event: AppEvent) {}

  /** The modal asks for the list itself, and shows what answers. */
  run(): void {
    showRemoteContainers();
  }
}
