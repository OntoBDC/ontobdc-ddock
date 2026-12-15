import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/**
 * Reads the activated file from the opened container folder and extracts its
 * metadata so the next state can decide how to open it.
 */
export class FileMetadataExtractedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.target.file_metadata_extracted',
    description: 'Read the activated file and extract its metadata.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const item = context.parameters.item;
    if (!item) throw new Error('No file was activated.');

    const container = ContainerRepository.getInstance().get();
    if (!container?.folder) throw new Error('No container is open.');

    const files = ContainerFileRepository.of(container.folder);
    // A link of an entity, or an entry of the explorer, can name a file that was moved or renamed since: the person is told which one.
    if (!(await files.exists(item))) {
      eventBus.publish('presentation.explorer.file.missing', 'file_metadata_extracted', { item });
      throw new Error(`The file ${item} is not in the folder of the container.`);
    }
    const file = await files.file(item);
    const metadata = {
      path: item,
      name: file.name,
      // The text after the last dot; a name with no dot, or only a leading one (`.env`), has no extension.
      extension: file.name.lastIndexOf('.') > 0 ? file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase() : '',
      size: file.size,
      lastModified: file.lastModified,
      type: file.type,
    };

    context.etl.write('explorer_file_open', context.requestId, context.state, {
      phase: 'done',
      entity: { path: item },
      result: metadata,
    });
  }
}
