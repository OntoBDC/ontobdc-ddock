import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { requestCommand, failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { uploadFiles } from '@/ontobdc/shared/adapter/container-upload';
import { saveEditing } from '@/ontobdc/shared/adapter/entity-editing';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { pickFiles, takePhoto } from '@/ontobdc/shared/adapter/file-picker';
import { relateFile } from '@/ontobdc/shared/adapter/file-relation';
import { CONTAINER_REFRESH_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const FILES_ADD_REQUESTED = 'presentation.assistant.files.add.requested';
const PHOTO_ADD_REQUESTED = 'presentation.assistant.photo.add.requested';
const SOURCE = 'container_on_assistant_files_add_requested';
/** The files go to the root of the container, as the upload of the explorer does when it is asked for no directory. */
const ROOT = '';

export class OnAssistantFilesAddRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Lets the person pick files, or take a photo, writes them into the container and relates them to the entity of the active tab.',
    arguments: [
      {
        listen: [FILES_ADD_REQUESTED],
        valued: false,
        description: 'The person asked, in the box of the message, to add files to the entity of the active tab.',
        type: 'str',
      },
      {
        listen: [PHOTO_ADD_REQUESTED],
        valued: false,
        description: 'The person asked, in the box of the message, to add a photo to the entity of the active tab.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent) {}

  /**
   * Asks the person for files, or for a photo with the camera, and, with the entity of the active tab as it was when they asked, writes them into the root of
   * the container, refreshes the container so that it knows them, relates each one written to the entity, as the upload and the
   * relation of the explorer do one at a time, and saves the entity once, with all of them. A file that already exists there is left as it is, and is not related: it may be
   * another file. The assistant is writing, and the screen is dark with a spinner, from the moment the files are picked. A failure is published as the explorer
   * publishes it (`upload.failed`, or `relate.failed` with the file), and what is left of the files is not done.
   *
   * Raises:
   *   Error: there is no entity tab active.
   */
  async run(): Promise<void> {
    const owner = activeEntityId();
    if (owner === null) throw new Error('There is no entity open to add the files to.');
    const picked = this.event.type === PHOTO_ADD_REQUESTED ? await takePhoto() : await pickFiles();
    if (picked.length === 0) return;

    const thinking = crypto.randomUUID();
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id: thinking });
    // The screen is dark, with a spinner, from the moment the files are picked until they are sent, the container is read again and they are related.
    const done = showBusy(translate(this.event.type === PHOTO_ADD_REQUESTED ? 'busy.photo' : 'busy.files'));
    try {
      let written: string[];
      try {
        const { files, skipped } = await uploadFiles(ROOT, picked);
        eventBus.publish('presentation.explorer.file.uploaded', SOURCE, { path: ROOT, files, skipped });
        written = files;
      } catch (error) {
        eventBus.publish('presentation.explorer.file.upload.failed', SOURCE, { path: ROOT, message: error instanceof Error ? error.message : String(error) });
        return;
      }
      if (written.length === 0) return;

      let item = written[0];
      try {
        await requestCommand(CONTAINER_REFRESH_COMMAND, SOURCE);
        for (item of written) await relateFile(owner, item);
        saveEditing(owner);
      } catch (error) {
        eventBus.publish('presentation.explorer.file.relate.failed', SOURCE, { item, message: failureMessage(error) });
      }
    } finally {
      done();
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id: thinking });
    }
  }
}
