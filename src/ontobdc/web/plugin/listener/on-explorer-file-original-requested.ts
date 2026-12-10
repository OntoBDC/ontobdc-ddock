import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import { ExplorerFileOpenMachine } from '@/ontobdc/container/plugin/machine/explorer_file_open/machine';

const FILE_ORIGINAL_REQUESTED = 'presentation.explorer.file.original.requested';
type OriginalRequested = AppEventMap[typeof FILE_ORIGINAL_REQUESTED];

export class OnExplorerFileOriginalRequested {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_explorer_file_original_requested',
    logical_component: 'web',
    description: 'Opens the original of a file that has an alternative opened in its place, when the person asks for it in the menu of the file.',
    arguments: [
      {
        listen: [FILE_ORIGINAL_REQUESTED],
        valued: true,
        parameter: 'item',
        description: 'Path, in the container, of the file whose original is opened.',
        type: 'str',
      },
    ],
  };

  private readonly request: OriginalRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as OriginalRequested | undefined;
  }

  /** Hands the file to the file-open machine, as the activation does, saying that it is the original that is wanted. */
  async run(): Promise<void> {
    if (!this.request?.item) throw new Error('The request to open the original carries no item.');

    await new ExplorerFileOpenMachine({ item: this.request.item, original: true }).execute();
  }
}
