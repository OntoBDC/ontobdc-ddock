import { alternativeFiles } from '@/ontobdc/shared/adapter/alternative-files';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';
import { convertHeicToPng } from '@/ontobdc/shared/adapter/heic-convert';

/**
 * Content of a HEIC/HEIF tab, read-only; the Dockview panel id is `heic:<path>`.
 * Browsers other than Safari cannot show HEIC, so the PNG the container has in its dataset of alternative files is shown, or, when it has
 * none, the photo is converted to a PNG (heic-to, in a Web Worker, loaded the first time one opens) and shown as
 * an image; the file in the container is not changed. Only the first image of
 * the file is shown. Closing the tab publishes `presentation.main.heic.closed`
 * with the path.
 */
export default makeFilePanel({
  prefix: 'heic',
  className: 'image-panel',
  closedEvent: 'presentation.main.heic.closed',
  render: async (file, element, item) => {
    // The copy the container has to open in its place is an image the browser shows; the conversion is for a HEIC that has none.
    const folder = ContainerRepository.getInstance().get()?.folder;
    const copy = folder ? (await alternativeFiles(folder)).view(item) : undefined;
    const image = copy !== undefined && folder ? await ContainerFileRepository.of(folder).file(copy) : await convertHeicToPng(file);
    const objectUrl = URL.createObjectURL(image);
    const picture = document.createElement('img');
    picture.alt = file.name;
    picture.src = objectUrl;
    element.appendChild(picture);
    return () => URL.revokeObjectURL(objectUrl);
  },
});
