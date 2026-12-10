import { StorageRoot } from '@/ontobdc/shared/adapter/storage-root';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Brings the container of the workspace in line with the files it holds. */
export class WorkspaceContainerHealthyCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.workspace_container_healthy',
    description: 'Run ontobdc container --refresh on the container of the workspace.',
  };

  /**
   * A container that was attached is refreshed: the attach runs the whole refresh, with the config of the application.
   * One that was just made has not been refreshed yet.
   */
  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    return new StorageRoot(context).containerFolder() !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    const root = new StorageRoot(context);
    const folder = root.createdFolder();
    if (!folder) throw new Error('No state recorded the folder the container was made in.');
    await root.refreshContainer(folder);
  }
}
