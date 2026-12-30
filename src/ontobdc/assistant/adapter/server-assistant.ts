import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { RemoteContainerRepository } from '@/ontobdc/shared/adapter/remote-container-repository';
import { openRemoteContainerId } from '@/ontobdc/shared/adapter/remote-jobs';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The URL of the assistant of the server for the project: `/assistant/<project>`. */
function assistantUrl(project: string): URL {
  const url = new URL(Config.url('server.url'));
  url.pathname = `/assistant/${project}`;
  return url;
}

/**
 * Asks the assistant of the server about a message, in the open project of the server, and says what the server answers.
 * With no project of the server open, it says that a project of the server has to be opened first.
 */
export async function askServerAssistant(source: string, text: string, language: string): Promise<void> {
  const project = openRemoteContainerId();
  if (!project) {
    eventBus.publish('presentation.assistant.reply.requested', source, {
      text: translate('assistant.server.needs_project'),
      failed: true,
    });
    return;
  }
  try {
    const answer = await new RemoteContainerRepository().assistant(assistantUrl(project), text, language);
    const device = isMobile() ? 'mobile' : 'desktop';
    const said = answer.messages.filter((message) => message.devices.includes(device));
    if (said.length === 0) {
      eventBus.publish('presentation.assistant.reply.requested', source, {
        text: translate('assistant.phrase.unmatched.remote.empty'),
        failed: true,
      });
      return;
    }
    for (const message of said) {
      eventBus.publish('presentation.assistant.reply.requested', source, {
        text: message.text,
        failed: message.failed,
        ...(message.suggestions ? { suggestions: message.suggestions } : {}),
      });
    }
  } catch (error) {
    eventBus.publish('presentation.assistant.reply.requested', source, {
      text: translate('assistant.phrase.unmatched.remote.failed', { message: reasonOf(error) }),
      failed: true,
    });
  }
}
