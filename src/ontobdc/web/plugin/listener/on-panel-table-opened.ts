import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { SetUpGroupTableStateTransitionHandler } from '@/ontobdc/web/plugin/machine/set_up_group_table/machine';

const TABLE_OPENED = 'presentation.main.panel.table.opened';

export class OnPanelTableOpened {
  static readonly METADATA: ListenerMetadata = {
    id: 'web_on_panel_table_opened',
    logical_component: 'web',
    description: 'Starts the setup of the table of a group after its tab is mounted, and says the tab is ready when it is over.',
    arguments: [{
      listen: [TABLE_OPENED], valued: true, parameter: 'group',
      description: 'Path of the dataset, in the container, whose table was mounted.', type: 'str',
    }, {
      listen: [TABLE_OPENED], valued: true, parameter: 'panelId',
      description: 'DOM id of the mounted table panel.', type: 'str',
    }],
  };

  constructor(private readonly event: AppEvent<AppEventMap[typeof TABLE_OPENED]>) {}

  async run(): Promise<void> {
    const request = this.event.payload;
    if (!request?.group || !request.panelId) throw new Error('The opened table panel carries no group or panel id.');
    try {
      await new SetUpGroupTableStateTransitionHandler({ id: request.group, panelId: request.panelId }).execute();
    } finally {
      // Whatever came of the setup, the tab is no longer waiting for it: a failure is told by the error, not by a spinner that never ends.
      const panel = document.getElementById(request.panelId);
      if (panel) {
        panel.dataset.setup = 'done';
        if (panel.dataset.state === 'loading') panel.dataset.state = 'ready';
      }
    }
  }
}
