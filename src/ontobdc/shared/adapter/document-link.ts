import { documentPath, documentTitle } from '@/ontobdc/shared/adapter/document-iri';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';

const SOURCE = 'document_link';

/**
 * The link to a document of the container: it shows the name of the file and, when it is clicked, asks for the
 * file to be opened the way the explorer does when the file is activated in its tree, in a tab of the application.
 * The IRI is the tooltip. An IRI that names no document of the container has no link.
 */
export function documentLink(iri: string): HTMLAnchorElement | undefined {
  const path = documentPath(iri);
  if (path === undefined) return undefined;

  const link = document.createElement('a');
  link.className = 'entity-document-link';
  link.href = '#';
  link.textContent = documentTitle(iri) ?? path;
  link.title = iri;
  link.addEventListener('click', (event) => {
    event.preventDefault();
    eventBus.publish('presentation.explorer.file.activated', SOURCE, { item: path });
  });
  return link;
}
