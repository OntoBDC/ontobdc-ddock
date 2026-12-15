import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { notify } from '@/ontobdc/shared/adapter/notice';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const FILE_MISSING = 'presentation.explorer.file.missing';
type FileMissing = AppEventMap[typeof FILE_MISSING];

export class OnExplorerFileMissing {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_explorer_file_missing',
    logical_component: 'web',
    description: 'Warns the person that the file they activated is not in the folder of the container.',
    arguments: [
      {
        listen: [FILE_MISSING],
        valued: true,
        parameter: 'item',
        description: 'Path of the file that is not in the folder.',
        type: 'str',
      },
    ],
  };

  private readonly request: FileMissing | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as FileMissing | undefined;
  }

  /** Shows a warning with the name of the file and its path, which tells apart the files that share a name; nothing is opened. */
  run(): void {
    if (!this.request?.item) throw new Error('The missing file carries no path.');

    const path = this.request.item;
    notify(translate('notice.file.missing', { name: path.split('/').pop() || path, path }), 'warning');
  }
}
