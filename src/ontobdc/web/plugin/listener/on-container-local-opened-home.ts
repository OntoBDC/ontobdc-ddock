import { dateInWords } from '@/ontobdc/shared/adapter/date-in-words';
import { ontologyMessages } from '@/ontobdc/shared/adapter/assistant-message';
import { containerTitle } from '@/ontobdc/shared/adapter/container-title';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { isHomeTabOpen } from '@/ontobdc/shared/adapter/home-tab';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const LOCAL_OPENED = 'presentation.container.local.opened';
const UPDATED = 'presentation.container.updated';
const TODAY = 'presentation.home.today';
const CONTAINER = 'presentation.home.container';
const SOURCE = 'web_on_container_local_opened_home';

export class OnContainerLocalOpenedHome {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Makes the Home tab say what day it is, written out, and which container is open with its description, when a local project is opened, and again when what it says of itself (its title, its description) was updated.',
    arguments: [
      {
        listen: [LOCAL_OPENED, UPDATED],
        valued: false,
        description: 'A local project was opened, or the open project was updated.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent<ContainerOpened>) {}

  /**
   * Asks the ontology for the message of today, with the weekday, the day, the month and the year of the date of now, and then for
   * the one of the container, with what it is called, its title and its description when it has one, all in the language of the
   * screen, and hands their texts to the Home tab in that order. Nothing is asked when the tab is not open: a phone has none,
   * and on the desktop the person may have closed it.
   *
   * The messages about a project of the server are not the application's to say: the server says them, so an update of one says nothing.
   *
   * Raises:
   *   Error: the event carries no container, or its inspection carries no title.
   */
  async run(): Promise<void> {
    if (!isHomeTabOpen()) return;
    const container = this.event.payload;
    if (!container) throw new Error(`The ${this.event.type} event carries no container.`);
    if (container.origin !== 'local') return;
    const language = getLocale();

    await this.say(TODAY, { ...dateInWords(new Date(), language) });

    const description = container.inspect.content.description?.trim();
    await this.say(CONTAINER, {
      name: containerTitle(container),
      ...(description ? { description } : {}),
    });
  }

  /** What the ontology says for the event, one text after the other, in the Home tab. */
  private async say(identifier: string, parameters: Record<string, string>): Promise<void> {
    const messages = await ontologyMessages(SOURCE, identifier, parameters);
    if (messages === null) return;

    for (const message of messages) eventBus.publish('presentation.home.message.requested', SOURCE, { text: message.text });
  }
}
