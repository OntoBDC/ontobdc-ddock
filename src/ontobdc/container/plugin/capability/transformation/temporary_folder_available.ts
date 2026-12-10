import { projectFolderName, projectOf } from './folder';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Finds, or creates, the folder of the project in storage the browser can access: it is the same one every time the project is opened. */
export class TemporaryFolderAvailableCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.temporary_folder_available',
    description: 'Find or create the folder of the project in the storage of the browser.',
  };

  /** Nothing tells beforehand that this state already holds: the folder is found or created every time. */
  async isSatisfied(): Promise<boolean> {
    return false;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const name = projectFolderName(projectOf(context.parameters.container));
    // What is kept here is what the person reopens the project with: the browser must not clear it when the disk is short.
    const persisted = await navigator.storage.persist();
    const storage = await navigator.storage.getDirectory();
    const folder = (await ContainerFileRepository.of(storage).directory(name, { create: true })).handle;
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { name },
      result: { storage, folder, name, persisted },
    });
  }
}
