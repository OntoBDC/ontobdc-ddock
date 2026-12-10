import { defineContainerOrigin } from '@/ontobdc/shared/adapter/container-origin';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { folderOf, projectOf } from './folder';

/** Tells the folder of the project where its files come from, which the addons know. */
export class RemoteContainerOriginDefinedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.remote_container_origin_defined',
    description: 'Define where the files of the folder of the project come from.',
  };

  async isSatisfied(): Promise<boolean> {
    return false;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const project = projectOf(context.parameters.container);
    defineContainerOrigin(project, folderOf(context).folder);
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { project }, result: {} });
  }
}
