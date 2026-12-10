import { ontologyMessages } from '@/ontobdc/shared/adapter/assistant-message';
import { dateInWords } from '@/ontobdc/shared/adapter/date-in-words';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { suggestCommands } from '@/ontobdc/shared/adapter/intent-suggestions';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';
import type { Answer, Suggestion } from '@/ontobdc/shared/adapter/intent-suggestions';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const MESSAGE_SENT = 'presentation.assistant.message.sent';
type MessageSent = AppEventMap[typeof MESSAGE_SENT];
const SOURCE = 'web_on_assistant_message_intent_suggested';

/** The welcome of the time of the day, as the server says it: from five to noon is the morning, up to six in the evening the afternoon, and the rest the evening. */
function welcomeEvent(now: Date): string {
  const hour = now.getHours();
  return `presentation.welcome.${hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening'}`;
}

/** Answers a greeting with the welcome of the time of the day, as the ontology says it, and offers what the greeting offers under it. */
async function greet(suggestions: Suggestion[]): Promise<void> {
  const now = new Date();
  const identifier = welcomeEvent(now);
  const messages = await ontologyMessages(SOURCE, identifier, { ...dateInWords(now, getLocale()) });
  if (messages === null || messages.length === 0) throw new Error(`The ontology has no message for ${identifier} in this language.`);
  messages.forEach((message, at) => {
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
      text: message.text,
      options: message.options,
      ...(at === messages.length - 1 ? { suggestions } : {}),
    });
  });
}

/** What each message means, read once: asked first by the fallback after this one, to know whether this one takes the message, and then by this one. */
const answers = new WeakMap<AppEvent, Promise<Answer>>();

function answerOf(event: AppEvent): Promise<Answer> {
  const known = answers.get(event);
  if (known) return known;
  const message = event.payload as MessageSent | undefined;
  if (!message) throw new Error('The message to the assistant carries no text.');
  const answer = suggestCommands(message.text);
  answers.set(event, answer);
  return answer;
}

export class OnAssistantMessageIntentSuggested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Answers a greeting with the welcome of the time of the day and the commands it offers, and suggests, as buttons, the commands any other message may mean, by how close its meaning is to the ways of asking for each command, when no other listener of the messages takes it and it comes close enough to a way of greeting or of asking for a command.',
    // Before the one that says the message was not understood.
    fallback: 1,
    arguments: [
      {
        listen: [MESSAGE_SENT],
        valued: false,
        description: 'The person wrote a message to the assistant.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent) {}

  /**
   * A message with a text that comes as close as the config asks to a way of greeting or of asking for a command; any other is
   * left to the fallback that says it was not understood.
   */
  static async accepts(event: AppEvent): Promise<boolean> {
    const message = event.payload as MessageSent | undefined;
    if (message === undefined || message.text.trim() === '') return false;
    return (await answerOf(event)).understood;
  }

  /** The assistant is writing until the suggestions are in the conversation. */
  async run(): Promise<void> {
    const id = crypto.randomUUID();
    eventBus.publish('presentation.assistant.thinking.started', SOURCE, { id });
    try {
      const answer = await answerOf(this.event);
      if (!answer.understood) return;
      if (answer.greeting) await greet(answer.suggestions);
      // What the message means may need a project, and no suggestion is made while none is open: the buttons are not left out without saying why.
      else if (answer.suggestions.length === 0) eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: translate('assistant.intent.needs_project') });
      else eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: translate('assistant.intent.suggested'), suggestions: answer.suggestions });
    } finally {
      eventBus.publish('presentation.assistant.thinking.finished', SOURCE, { id });
    }
  }
}
