import { Config } from '@/ontobdc/shared/adapter/config';
import { RemoteContainerRepository } from '@/ontobdc/shared/adapter/remote-container-repository';
import { projectOf } from './folder';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Inspects the container on the server: its command, at the URL of the list ending in the id of the project. */
export class RemoteContainerInspectedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.remote_container_inspected',
    description: 'Ask the server to inspect the container the person chose.',
  };

  /** Nothing tells beforehand that this state already holds. */
  async isSatisfied(): Promise<boolean> {
    return false;
  }

  async execute(context: CapabilityContext): Promise<void> {
    const project = projectOf(context.parameters.container);
    const container = context.parameters.container as string;
    if (!context.machine) throw new Error('The context of the capability carries no machine.');

    const url = new URL(Config.url('server.containers'));
    url.pathname = `${url.pathname.replace(/\/$/, '')}/${project}`;
    // A flag alone is a parameter with an empty value: `true` would be the value of `--inspect`.
    url.searchParams.set('inspect', '');
    const answer = await new RemoteContainerRepository().commandAnswer(url);

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { container },
      result: { answer },
    });
  }
}
