import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { failureMessage, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { uploadFiles } from '@/ontobdc/shared/adapter/container-upload';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UPLOAD_SELECTED = 'presentation.explorer.file.upload.selected';
type UploadSelected = AppEventMap[typeof UPLOAD_SELECTED];
const SOURCE = 'container_on_explorer_file_upload_selected';

export class OnExplorerFileUploadSelected {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Writes the files the person picked into the container, then refreshes the container.',
    arguments: [
      {
        listen: [UPLOAD_SELECTED],
        valued: true,
        parameter: 'path',
        description: 'Where the files go, in the container: a directory, or an empty text for the root of the container.',
        type: 'str',
      },
    ],
  };

  private readonly request: UploadSelected | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as UploadSelected | undefined;
  }

  /**
   * Writes each picked file into `path` of the container folder, creating the
   * directories of the path that are missing; for a project of the server, sends it to the
   * server, which keeps the files, and the folder of the browser is not touched. The files that already exist there are asked about once:
   * the ones the person confirms are replaced, and the others are left as they are and reported as skipped. When at least
   * one file was written, publishes `presentation.explorer.file.uploaded` and runs
   * `ontobdc container --refresh`, so the container sees the new files, with the screen dark and a spinner until then; a
   * refresh that fails publishes `presentation.container.refresh.failed`. When the
   * container cannot be written or the path is not valid, publishes
   * `presentation.explorer.file.upload.failed` and refreshes nothing.
   */
  async run(): Promise<void> {
    const path = this.request?.path;
    const picked = this.request?.files ?? [];
    if (typeof path !== 'string') throw new Error('The selected files carry no path.');

    if (picked.length === 0) return;

    // The screen is dark, with a spinner, from the moment the files are picked until they are sent and the container is read again.
    const done = showBusy(translate('busy.files'));
    try {
      let written: string[];
      try {
        const { files, skipped } = await uploadFiles(path, picked);
        eventBus.publish('presentation.explorer.file.uploaded', SOURCE, { path, files, skipped });
        written = files;
      } catch (error) {
        eventBus.publish('presentation.explorer.file.upload.failed', SOURCE, { path, message: error instanceof Error ? error.message : String(error) });
        return;
      }
      if (written.length === 0) return;
      try {
        await requestCommand(CONTAINER_REFRESH_COMMAND, SOURCE);
      } catch (error) {
        eventBus.publish('presentation.container.refresh.failed', SOURCE, { message: failureMessage(error) });
      }
    } finally {
      done();
    }
  }
}
