import type { PDFDocumentProxy } from 'pdfjs-dist';
import { translate } from '@/ontobdc/shared/plugin/i18n';

/** The page that is drawn before the others, so that the tab has something to show when it stops loading. */
const FIRST_PAGE = 1;

/** Resolves with the width of the element once it has one: a tab that is not on screen yet has none. */
function widthOf(element: HTMLElement): Promise<number> {
  return new Promise((resolve) => {
    if (element.clientWidth > 0) return resolve(element.clientWidth);
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === 0) return;
      observer.disconnect();
      resolve(element.clientWidth);
    });
    observer.observe(element);
  });
}

/** A PDF opened with pdf.js, whose pages are read and drawn; the caller destroys it when it is done with it. */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

/**
 * Draws the pages of a PDF one under the other, each as wide as the element, for a screen where the viewer of the browser
 * does not fit: pdf.js reads the file and draws a page when it comes into view. Returns how to release what it holds.
 */
export async function renderPdfPages(file: File, element: HTMLElement): Promise<() => void> {
  const pdf = await openPdf(file);

  const pages = document.createElement('div');
  pages.className = 'pdf-pages';
  element.appendChild(pages);
  const width = await widthOf(pages);
  const ratio = window.devicePixelRatio || 1;

  const draw = async (canvas: HTMLCanvasElement, number: number): Promise<void> => {
    try {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (width / base.width) * ratio });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The browser gave no canvas to draw the page on.');
      await page.render({ canvasContext: context, viewport }).promise;
    } catch (error) {
      const failure = document.createElement('p');
      failure.className = 'file-status';
      failure.setAttribute('role', 'alert');
      failure.textContent = translate('file.loadFailed', { message: error instanceof Error ? error.message : String(error) });
      canvas.replaceWith(failure);
    }
  };

  const canvases: HTMLCanvasElement[] = [];
  for (let number = FIRST_PAGE; number <= pdf.numPages; number += 1) {
    const canvas = document.createElement('canvas');
    canvas.dataset.page = String(number);
    canvases.push(canvas);
    pages.appendChild(canvas);
  }

  const drawn = new Set<HTMLCanvasElement>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const canvas = entry.target as HTMLCanvasElement;
      if (!entry.isIntersecting || drawn.has(canvas)) continue;
      drawn.add(canvas);
      void draw(canvas, Number(canvas.dataset.page));
    }
  }, { root: element, rootMargin: '600px 0px' });
  drawn.add(canvases[0]);
  await draw(canvases[0], FIRST_PAGE);
  canvases.forEach((canvas) => observer.observe(canvas));

  return () => {
    observer.disconnect();
    void pdf.destroy();
  };
}
