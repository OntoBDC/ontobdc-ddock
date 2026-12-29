import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { RemoteContainerRepository } from '@/ontobdc/shared/adapter/remote-container-repository';
import { isRemoteContainerOpen, openRemoteContainerId } from '@/ontobdc/shared/adapter/remote-jobs';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const UNMATCHED = 'presentation.assistant.phrase.unmatched';
const SOURCE = 'assistant_on_phrase_unmatched_remote';

type UnmatchedPhrase = AppEventMap[typeof UNMATCHED];

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The URL of the assistant of the server for the project: `/assistant/<project>`. */
function assistantUrl(project: string): URL {
  const url = new URL(Config.url('server.url'));
  url.pathname = `/assistant/${project}`;
  return url;
}

export class OnAssistantPhraseUnmatchedRemote {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'assistant',
    description: 'Gives the server a prompt that no catalog command and no usage-ontology phrase matched, when the open container is of the server, and says what the server answers.',
    arguments: [
      {
        listen: [UNMATCHED],
        valued: true,
        parameter: 'text',
        description: 'What the person wrote.',
        type: 'str',
      },
    ],
  };

  private readonly message: UnmatchedPhrase | undefined;

  constructor(private readonly event: AppEvent) {
    this.message = event.payload as UnmatchedPhrase | undefined;
  }

  /**
   * Only a container of the server: the local five-options machine does not run then. The loader still calls `run` of a
   * tier-0 listener when `accepts` is false, so `run` checks it too.
   */
  static accepts(_event: AppEvent): boolean {
    return isRemoteContainerOpen();
  }

  async run(): Promise<void> {
    if (!OnAssistantPhraseUnmatchedRemote.accepts(this.event)) return;
    if (!this.message?.text) throw new Error('The unmatched phrase carries no text.');
    if (!this.message.language?.trim()) throw new Error('The unmatched phrase carries no language.');
    const project = openRemoteContainerId();
    if (!project) throw new Error('The open container is not of the server.');
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.activity.started', SOURCE, { label: translate('assistant.phrase.unmatched.remote') });
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      const answer = await new RemoteContainerRepository().assistant(assistantUrl(project), this.message.text, this.message.language);
      const device = isMobile() ? 'mobile' : 'desktop';
      const said = answer.messages.filter((message) => message.devices.includes(device));
      if (said.length === 0) {
        eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
          text: translate('assistant.phrase.unmatched.remote.empty'),
          failed: true,
        });
        return;
      }
      for (const message of said) {
        eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
          text: message.text,
          failed: message.failed,
          ...(message.suggestions ? { suggestions: message.suggestions } : {}),
        });
      }
    } catch (error) {
      eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
        text: translate('assistant.phrase.unmatched.remote.failed', { message: reasonOf(error) }),
        failed: true,
      });
    } finally {
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id });
      eventBus.publish('presentation.assistant.activity.finished', SOURCE);
    }
  }
}
