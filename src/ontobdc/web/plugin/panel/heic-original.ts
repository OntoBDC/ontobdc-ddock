import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';
import { convertHeicToPng } from '@/ontobdc/shared/adapter/heic-convert';

/**
 * Content of the tab of the original of a HEIC/HEIF file, read-only; the Dockview panel id is `heic-original:<path>`. It is the
 * file itself, converted to a PNG in the browser (heic-to, in a Web Worker), and not the copy the container has to open in its place,
 * which the tab `heic` shows. Closing the tab publishes `presentation.main.heic_original.closed` with the path.
 */
export default makeFilePanel({
  prefix: 'heic-original',
  className: 'image-panel',
  closedEvent: 'presentation.main.heic_original.closed',
  render: async (file, element) => {
    const objectUrl = URL.createObjectURL(await convertHeicToPng(file));
    const picture = document.createElement('img');
    picture.alt = file.name;
    picture.src = objectUrl;
    element.appendChild(picture);
    return () => URL.revokeObjectURL(objectUrl);
  },
});
