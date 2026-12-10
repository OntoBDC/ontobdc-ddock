import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { runFeatureMessageQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import type { PythonFeatureDevice, PythonFeatureEnvironment } from '@/ontobdc/shared/domain/model/python-command';

/** A message of the ontology: its text, and the options it offers. */
export type OntologyMessage = Awaited<ReturnType<typeof runFeatureMessageQuery>>['messages'];

/**
 * The messages the ontology of brasidatacenter has for the event `identifier`, in the layout and the language of the screen,
 * with the placeholders filled by `parameters`; null when it has none for them.
 */
export async function ontologyMessages(source: string, identifier: string, parameters: Record<string, string>): Promise<OntologyMessage> {
  const device: PythonFeatureDevice = isMobile() ? 'Mobile' : 'Desktop';
  const environment: PythonFeatureEnvironment = 'Browser';

  await waitForPythonReady();
  const { messages } = await runFeatureMessageQuery(source, identifier, device, environment, getLocale(), parameters);
  return messages;
}

/**
 * Says in the assistant what the ontology of brasidatacenter says for the event `identifier`, in the layout and the
 * language of the screen, with the placeholders filled by `parameters`. A `failed` reply is drawn as an error.
 */
export async function sayFromOntology(source: string, identifier: string, parameters: Record<string, string>, failed = false): Promise<void> {
  const messages = await ontologyMessages(source, identifier, parameters);
  if (messages === null) return;

  for (const message of messages) eventBus.publish('presentation.assistant.reply.requested', source, { text: message.text, options: message.options, failed });
}
