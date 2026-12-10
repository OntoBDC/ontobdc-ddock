import { containerDocuments } from '@/ontobdc/shared/adapter/container-documents';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { startEditing } from '@/ontobdc/shared/adapter/entity-editing';
import { documentFieldsOf, findListEditor } from '@/ontobdc/shared/adapter/list-editors';
import { translate } from '@/ontobdc/shared/plugin/i18n';

/**
 * Relates a file of the container to the entity `owner`, as if the person had added it to the field of documents of its tab: it
 * puts the tab in editing if it is not, and the field of documents of the entity takes the document of the file in, so the edit
 * has it when this returns. Nothing is saved; the person saves the tab.
 *
 * Raises:
 *   Error: the entity has no field of documents, the container is not open with write access or the file is not a document
 *     of the container; the message of the first says it in the language of the person.
 */
export async function relateFile(owner: string, item: string): Promise<void> {
  if (documentFieldsOf(owner).length === 0) await startEditing(owner);
  const [field] = documentFieldsOf(owner);
  if (!field) throw new Error(translate('notice.file.relate.no_documents'));

  const folder = ContainerRepository.getInstance().get()?.folder;
  if (!folder) throw new Error('The container is not open with write access.');
  const document = (await containerDocuments(folder)).find(({ path }) => path === item);
  if (!document) throw new Error(`${item} is not a document of the container.`);
  const editor = findListEditor(owner, field);
  if (!editor) throw new Error(`The field ${field} of ${owner} has no list editor.`);
  editor.add(document.iri);
}
