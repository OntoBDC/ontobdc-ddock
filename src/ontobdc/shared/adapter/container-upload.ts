import { confirmDialog } from '@/ontobdc/shared/adapter/confirm-dialog';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { containerOriginOf } from '@/ontobdc/shared/adapter/container-origin';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';

/** What came of writing files into the container: the names written (the ones that replaced a file included), and the names that already existed there and were left as they were. */
export type UploadResult = { files: string[]; skipped: string[] };

/**
 * Writes each picked file into `path` of the container folder, creating the directories of the path that are missing; for a
 * project of the server, sends it to the server, which keeps the files, and the folder of the browser is not touched. The files
 * that already exist there are asked about once, in a dialog that names them: if the person confirms, they are replaced by the
 * picked ones (a project of the server replaces them all at once); if not, they are left as they are and reported as skipped. What is there as a folder is never replaced.
 *
 * Raises:
 *   Error: the container cannot be written, the path is not valid, or a project of the server has no origin to send the files to.
 */
export async function uploadFiles(path: string, picked: File[]): Promise<UploadResult> {
  const container = ContainerRepository.getInstance().get();
  const folder = container?.folder;
  if (!folder) throw new Error('The container cannot be written: it is not open with write access.');
  const segments = path.split('/').filter((segment) => segment !== '');
  if (segments.some((segment) => segment === '.' || segment === '..')) throw new Error(`The path ${path} is not valid.`);

  const files: string[] = [];
  const skipped: string[] = [];
  const taken: File[] = [];
  const pathOf = (file: File): string => [...segments, file.name].join('/');
  let write: (file: File) => Promise<boolean>;
  let replace: (file: File) => Promise<void>;
  if (container.origin === 'remote') {
    // The project is kept by the server, and so are its files: they go there, and the folder of the browser is not touched.
    const origin = containerOriginOf(folder);
    if (!origin) throw new Error(translate('container.noOrigin'));
    write = (file) => origin.upload(pathOf(file), file);
    replace = async (file) => {
      if (!(await origin.upload(pathOf(file), file, { overwrite: true }))) throw new Error(`The server did not replace ${pathOf(file)}.`);
    };
  } else {
    // The directories of the path are made even when every file there is skipped.
    const repository = await ContainerFileRepository.of(folder).directory(segments.join('/'), { create: true });
    write = (file) => repository.write(file.name, file);
    replace = async (file) => {
      await repository.write(file.name, file, { overwrite: true });
    };
  }
  for (const file of picked) {
    if (await write(file)) files.push(file.name);
    else taken.push(file);
  }

  // A name that is taken by a folder is not a file to replace.
  const existing = ContainerFileRepository.of(folder);
  const replaceable: File[] = [];
  for (const file of taken) {
    if (await existing.exists(pathOf(file))) replaceable.push(file);
    else skipped.push(file.name);
  }
  if (replaceable.length === 0) return { files, skipped };

  const confirmed = await confirmDialog({
    title: translate('upload.replace.title'),
    message: translate('upload.replace.message', { path: path || '/', names: replaceable.map((file) => file.name).join(', ') }),
    confirmLabel: translate('upload.replace.confirm'),
    cancelLabel: translate('upload.replace.keep'),
  });
  for (const file of replaceable) {
    if (!confirmed) {
      skipped.push(file.name);
      continue;
    }
    await replace(file);
    files.push(file.name);
  }
  return { files, skipped };
}
