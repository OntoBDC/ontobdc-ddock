import { translate } from '@/ontobdc/shared/plugin/i18n';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { containerOriginOf } from '@/ontobdc/shared/adapter/container-origin';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';

/** What came of writing files into the container: the names written, and the names that already existed there and were left as they were. */
export type UploadResult = { files: string[]; skipped: string[] };

/**
 * Writes each picked file into `path` of the container folder, creating the directories of the path that are missing; for a
 * project of the server, sends it to the server, which keeps the files, and the folder of the browser is not touched. A file that
 * already exists there is left as it is and reported as skipped; nothing is overwritten.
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
  if (container.origin === 'remote') {
    // The project is kept by the server, and so are its files: they go there, and the folder of the browser is not touched.
    const origin = containerOriginOf(folder);
    if (!origin) throw new Error(translate('container.noOrigin'));
    for (const file of picked) {
      if (await origin.upload([...segments, file.name].join('/'), file)) files.push(file.name);
      else skipped.push(file.name);
    }
  } else {
    // The directories of the path are made even when every file there is skipped.
    const repository = await ContainerFileRepository.of(folder).directory(segments.join('/'), { create: true });
    for (const file of picked) {
      if (await repository.write(file.name, file)) files.push(file.name);
      else skipped.push(file.name);
    }
  }
  return { files, skipped };
}
