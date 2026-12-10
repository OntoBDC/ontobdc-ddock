import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { relateFile } from '@/ontobdc/shared/adapter/file-relation';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const RELATE_REQUESTED = 'presentation.explorer.file.relate.requested';
type RelateRequested = AppEventMap[typeof RELATE_REQUESTED];
const SOURCE = 'container_on_explorer_file_relate_requested';

export class OnExplorerFileRelateRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Relates a file of the container to the entity of the active tab, as if the person had added it to the field of documents of the tab.',
    arguments: [
      {
        listen: [RELATE_REQUESTED],
        valued: true,
        parameter: 'item',
        description: 'Path, in the container, of the file to relate.',
        type: 'str',
      },
    ],
  };

  private readonly request: RelateRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as RelateRequested | undefined;
  }

  /**
   * Relates the file to the entity of the active tab (see `relateFile`); nothing is saved. When it cannot, it publishes
   * `presentation.explorer.file.relate.failed`.
   */
  async run(): Promise<void> {
    const item = this.request?.item;
    if (!item) throw new Error('The request to relate a file carries no item.');
    try {
      const owner = activeEntityId();
      if (owner === null) throw new Error(translate('notice.file.relate.no_entity'));
      await relateFile(owner, item);
    } catch (error) {
      eventBus.publish('presentation.explorer.file.relate.failed', SOURCE, { item, message: error instanceof Error ? error.message : String(error) });
    }
  }
}
