import { containerKindForms } from '@/ontobdc/shared/adapter/container-kind';

/**
 * What a container is called is not the same in every application: the ontology writes {kind}, {the_kind}, {of_the_kind}… and the
 * application puts in the form the brand gives it, with the article.
 */
export function containerWordWritten(language: string): (text: string) => string {
  const forms = containerKindForms(language);
  return (text) => text.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const form = forms[name];
    if (form === undefined) throw new Error(`The usage ontology writes {${name}}, which is not a form of the word for a container: ${text}`);
    return form;
  });
}
