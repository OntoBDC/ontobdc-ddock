import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { openContainer } from '@/ontobdc/shared/adapter/container-source';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { folderOf } from './folder';

const SOURCE = 'container_remote_container_opened';

/**
 * Opens the temporary folder as the container, and tells the application it is a remote one. It is written, but through the
 * commands the server runs, not through the folder: the folder only holds what was brought from the server.
 */
export class RemoteContainerOpenedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.remote_container_opened',
    description: 'Open the temporary folder as the remote container.',
  };

  async isSatisfied(): Promise<boolean> {
    return false;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const { folder, mount } = folderOf(context);
    const files = ContainerFileRepository.of(folder);
    // openContainer tells what came of it by events, and does not throw: a container that could not be opened is a failure of
    // this state, so the machine fails and the person is told why, instead of the opening ending as if it had worked.
    let failure: { reason: string; message?: string } | undefined;
    const stop = eventBus.subscribe('presentation.container.open.failed', (event) => {
      if (event.source === SOURCE && event.payload) failure = event.payload;
    });
    try {
      await openContainer({
        name: folder.name,
        access: 'readwrite',
        folder,
        location: mount.path,
        read: (path) => files.file(path),
        mount: async (path) => ({ path, handle: folder }),
      }, SOURCE, 'remote');
    } finally {
      stop();
    }
    if (failure) throw new Error(failure.message ?? `The container could not be opened (${failure.reason}).`);
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { name: folder.name }, result: {} });
  }
}
