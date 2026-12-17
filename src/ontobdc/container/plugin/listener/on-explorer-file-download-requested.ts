import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { entryName } from '@/ontobdc/shared/adapter/container-entries';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const DOWNLOAD_REQUESTED = 'presentation.explorer.file.download.requested';
type DownloadRequested = AppEventMap[typeof DOWNLOAD_REQUESTED];
const SOURCE = 'container_on_explorer_file_download_requested';

export class OnExplorerFileDownloadRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Gives the person a copy of a file of the container, saved by the browser with the name the file has.',
    arguments: [
      {
        listen: [DOWNLOAD_REQUESTED],
        valued: true,
        parameter: 'item',
        description: 'Path, in the container, of the file to download.',
        type: 'str',
      },
    ],
  };

  private readonly request: DownloadRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as DownloadRequested | undefined;
  }

  /**
   * Reads the file and hands it to the browser to save. A container that is not open, or a file that cannot be read,
   * publishes `presentation.explorer.file.download.failed`; the container is not changed either way.
   */
  async run(): Promise<void> {
    const item = this.request?.item;
    if (!item) throw new Error('The request to download carries no path.');

    try {
      const folder = ContainerRepository.getInstance().get()?.folder;
      if (!folder) throw new Error(translate('file.noContainer'));
      const file = await ContainerFileRepository.of(folder).file(item);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      const extension = entryName(item).includes('.') ? entryName(item).slice(entryName(item).lastIndexOf('.')) : '';
      link.download = this.request?.name ? `${this.request.name}${extension}` : entryName(item);
      document.body.append(link);
      link.click();
      link.remove();
      // The browser has taken the file once the click is handled.
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      eventBus.publish('presentation.explorer.file.download.failed', SOURCE, { item, message: error instanceof Error ? error.message : String(error) });
    }
  }
}
