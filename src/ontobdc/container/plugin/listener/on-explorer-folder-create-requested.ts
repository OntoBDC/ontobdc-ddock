import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { containerOriginOf } from '@/ontobdc/shared/adapter/container-origin';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { promptDialog } from '@/ontobdc/shared/adapter/prompt-dialog';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const CREATE_REQUESTED = 'presentation.explorer.folder.create.requested';
type CreateRequested = AppEventMap[typeof CREATE_REQUESTED];
const SOURCE = 'container_on_explorer_folder_create_requested';

/** A name that can be given to a folder: one name, not a path, and not a hidden one, which is the metadata of the container. */
const isFolderName = (name: string): boolean => name !== '' && name !== '.' && name !== '..' && !/[\\/]/.test(name) && !name.startsWith('.');

export class OnExplorerFolderCreateRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Asks the name of a new folder and makes it in a directory of the container.',
    arguments: [
      {
        listen: [CREATE_REQUESTED],
        valued: true,
        parameter: 'path',
        description: 'Where the folder goes, in the container: a directory, or an empty text for the root of the container.',
        type: 'str',
      },
    ],
  };

  private readonly request: CreateRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as CreateRequested | undefined;
  }

  /**
   * Asks the name the person wants and makes the folder in `path`: in the folder of the container, or, for a project of
   * the server, at the server, where it is kept. Nothing happens when they cancel. A name that is not valid, or is taken,
   * or a container that cannot be written, publishes `presentation.explorer.folder.create.failed` and changes nothing.
   * The explorer shows the new folder at once, empty as it is: the RO-Crate lists files, so it is not read from there.
   */
  async run(): Promise<void> {
    const path = this.request?.path;
    if (typeof path !== 'string') throw new Error('The request for a folder carries no path.');

    try {
      const container = ContainerRepository.getInstance().get();
      if (container?.access !== 'readwrite' || !container.folder) throw new Error(translate('explorer.file.readOnly'));
      const segments = path.split('/').filter((segment) => segment !== '');
      if (segments.some((segment) => segment === '.' || segment === '..')) throw new Error(`The path ${path} is not valid.`);

      const name = await promptDialog({
        title: translate('explorer.newFolder.title'),
        label: translate('explorer.newFolder.label'),
        initial: '',
        confirmLabel: translate('explorer.newFolder.confirm'),
        cancelLabel: translate('confirm.cancel'),
      });
      if (name === null) return;
      if (!isFolderName(name)) throw new Error(translate('explorer.newFolder.invalid'));

      const target = [...segments, name].join('/');
      let made: boolean;
      if (container.origin === 'remote') {
        const origin = containerOriginOf(container.folder);
        if (!origin) throw new Error(translate('container.noOrigin'));
        made = await origin.createFolder(target);
      } else {
        made = await ContainerFileRepository.of(container.folder).createDirectory(target);
      }
      if (!made) throw new Error(translate('explorer.newFolder.exists', { name }));

      // The refresh documents the folder in the RO-Crate, and the files are drawn again from it when it is over.
      eventBus.publish('presentation.container.refresh.requested', SOURCE);
    } catch (error) {
      eventBus.publish('presentation.explorer.folder.create.failed', SOURCE, { path, message: error instanceof Error ? error.message : String(error) });
    }
  }
}
