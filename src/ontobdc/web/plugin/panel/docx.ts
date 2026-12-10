import { renderAsync } from 'docx-preview';
import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';

/**
 * Content of a Word (.docx) tab, read-only; the Dockview panel id is
 * `docx:<path>`. The document is drawn page by page with its own styles,
 * which stay inside the tab, and are scaled down to fit it when it is narrower than the sheet. Closing the tab publishes
 * `presentation.main.docx.closed` with the path.
 */
export default makeFilePanel({
  prefix: 'docx',
  className: 'docx-panel',
  closedEvent: 'presentation.main.docx.closed',
  render: async (file, element) => {
    // Images as data URLs, so there are no object URLs to release when the tab closes.
    await renderAsync(file, element, element, { useBase64URL: true });

    // The pages have the width of the sheet: when the tab is narrower, as on a phone, they are scaled down to fit it, and
    // scaled again when the tab changes its width.
    const wrapper = element.querySelector<HTMLElement>('.docx-wrapper');
    if (!wrapper) throw new Error('The document was drawn with no pages.');
    const fit = (): void => {
      wrapper.style.zoom = '1';
      const page = wrapper.querySelector<HTMLElement>('section.docx');
      if (!page || element.clientWidth === 0) return;
      wrapper.style.zoom = String(Math.min(1, element.clientWidth / page.offsetWidth));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  },
});
