import { alternativeFiles } from '@/ontobdc/shared/adapter/alternative-files';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { fileMetadataOf, openFileTabRequest } from '@/ontobdc/shared/adapter/file-metadata';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const EXTENSIONS = new Set(['heic', 'heif']);
const MIME_TYPES = new Set(['image/heic', 'image/heif']);

/**
 * A responsibility of `file_opening_strategy_found` (see
 * `standard_explorer_file_open_chain.yaml`, region `heic`). `canHandle`
 * claims a file by its MIME type or extension. `execute` asks the surface to open a
 * tab with id `heic:<path>`; the `heic` panel (`web/plugin/panel/heic.ts`)
 * renders it and publishes `presentation.main.heic.closed` when the tab is closed. The original, when it is asked for, opens in the tab
 * `heic-original:<path>`, which `web/plugin/panel/heic-original.ts` renders.
 */
export class HeicTabOpenedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.container.plugin.capability.transformation.strategy.heic_tab_opened',
    description: 'Open a tab showing the activated file as a photo converted from HEIC.',
  };

  canHandle(context: CapabilityContext): boolean {
    const metadata = fileMetadataOf(context);
    if (!metadata) return false;
    if (metadata.type && MIME_TYPES.has(metadata.type)) return true;
    return EXTENSIONS.has(metadata.extension ?? '');
  }

  async execute(context: CapabilityContext): Promise<void> {
    // The original has a tab of its own, which says it is, beside the one of the alternative that is opened in its place.
    if (context.parameters.original !== 'true') {
      // The tab shows the copy the container has to open in its place, when it has one, and its title says it is a copy.
      const request = openFileTabRequest(context, 'heic', 'heic');
      const folder = ContainerRepository.getInstance().get()?.folder;
      const copy = folder ? (await alternativeFiles(folder)).view(context.parameters.item ?? '') : undefined;
      eventBus.publish('presentation.main.panel.open.requested', 'heic_tab_opened', copy === undefined ? request : { ...request, title: `${request.title} (${translate('file.tab.copy')})` });
      return;
    }
    const original = openFileTabRequest(context, 'heic-original', 'heic-original');
    eventBus.publish('presentation.main.panel.open.requested', 'heic_tab_opened', { ...original, title: `${original.title} (${translate('file.tab.original')})` });
  }
}
