import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { containerTree } from '@/ontobdc/shared/adapter/container-tree';
import { entryName } from '@/ontobdc/shared/adapter/container-entries';
import { failureMessage, quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { folderDialog } from '@/ontobdc/shared/adapter/folder-dialog';
import { notify } from '@/ontobdc/shared/adapter/notice';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ExplorerNode } from '@/ontobdc/shared/domain/model/explorer-node';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const MOVE_REQUESTED = 'presentation.explorer.file.move.requested';
type MoveRequested = AppEventMap[typeof MOVE_REQUESTED];
const SOURCE = 'container_on_explorer_file_move_requested';
const ROOT = '.';

/** The paths of the folders of a tree, each before the ones it holds. */
function folderPaths(nodes: ExplorerNode[], parent = ''): string[] {
  return nodes.flatMap((node) => {
    if (node.children === undefined) return [];
    const path = parent ? `${parent}/${node.name}` : node.name;
    return [path, ...folderPaths(node.children, path)];
  });
}

export class OnExplorerFileMoveRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Moves a file or directory of the container into another directory by running `ontobdc container --move`, asking which directory when the request names none, and reads the files again.',
    arguments: [
      {
        listen: [MOVE_REQUESTED],
        valued: true,
        parameter: 'item',
        description: 'Path, in the container, of what is moved.',
        type: 'str',
      },
    ],
  };

  private readonly request: MoveRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as MoveRequested | undefined;
  }

  /**
   * Moves what the request names into its target, or into the directory the person chooses when it has none. Nothing happens
   * when they cancel. The move is the command's: what it refuses (a destination that exists, a directory into itself, anything
   * in a dataset) is told in a notice through `presentation.explorer.file.move.failed`, and nothing changes.
   */
  async run(): Promise<void> {
    const item = this.request?.item;
    if (!item) throw new Error('The request to move carries no path.');

    try {
      const container = ContainerRepository.getInstance().get();
      if (container?.access !== 'readwrite' || !container.folder) throw new Error(translate('explorer.file.readOnly'));

      const target = this.request?.target ?? await this.chooseTarget(item, container.folder);
      if (target === null) return;

      const name = entryName(item);
      const where = target === ROOT ? translate('explorer.move.root') : target;
      notify(translate('explorer.move.running', { name, target: where }), 'info');
      await requestCommand(`ontobdc container --move ${quoted(item)} --to ${quoted(target)}`, SOURCE);
      eventBus.publish('presentation.python.mount.invalidated', SOURCE, { paths: [item, target === ROOT ? name : `${target}/${name}`] });
      eventBus.publish('presentation.main.command.requested', SOURCE, { requestId: crypto.randomUUID(), command: CONTAINER_REFRESH_COMMAND });
      notify(translate('explorer.move.done', { name, target: where }), 'info');
    } catch (error) {
      eventBus.publish('presentation.explorer.file.move.failed', SOURCE, { item, message: failureMessage(error) });
    }
  }

  /**
   * Asks which directory of the container the item goes into. The directories offered are the ones it can go
   * to by its place: not the one it is in, and not itself or what it holds.
   */
  private async chooseTarget(item: string, folder: FileSystemDirectoryHandle): Promise<string | null> {
    const parent = item.split('/').slice(0, -1).join('/') || ROOT;
    const folders = [ROOT, ...folderPaths(await containerTree(folder))]
      .filter((path) => path !== parent && path !== item && !path.startsWith(`${item}/`));
    if (folders.length === 0) throw new Error(translate('explorer.move.noFolders'));
    return folderDialog({
      title: translate('explorer.move.title'),
      label: translate('explorer.move.label'),
      folders,
      rootLabel: translate('explorer.move.root'),
      confirmLabel: translate('explorer.move.confirm'),
      cancelLabel: translate('confirm.cancel'),
    });
  }
}
