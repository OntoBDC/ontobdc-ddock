import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';
import { renderPdfPages } from '@/ontobdc/shared/adapter/pdf-pages';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';

/**
 * Content of a PDF tab; the Dockview panel id is `pdf:<path>`. The browser's
 * own PDF viewer shows the file, but on a phone, where it does not fit, pdf.js draws the pages. Closing the tab publishes
 * `presentation.main.pdf.closed` with the path.
 */
export default makeFilePanel({
  prefix: 'pdf',
  className: 'pdf-panel',
  closedEvent: 'presentation.main.pdf.closed',
  render: (file, element) => {
    // On a phone the viewer of the browser opens at its own size and fails inside the tab: the pages are drawn here.
    if (isMobile()) return renderPdfPages(file, element);
    const objectUrl = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
    const frame = document.createElement('iframe');
    frame.title = file.name;
    frame.src = objectUrl;
    element.appendChild(frame);
    return () => URL.revokeObjectURL(objectUrl);
  },
});
