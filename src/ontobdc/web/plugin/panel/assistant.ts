import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';
import { presentCommandResult, presentCreatedEntity } from '@/ontobdc/web/adapter/command-presentation';
import { renderPlainMessage } from '@/ontobdc/web/adapter/terminal-message';
import { createsEntity, MESSAGE_COMMAND_SOURCE } from '@/ontobdc/shared/adapter/message-command';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { pythonStageKey, watchPython } from '@/ontobdc/shared/adapter/python-state';
import { keepResult, resultOf } from '@/ontobdc/shared/adapter/result-store';
import { resultTitle } from '@/ontobdc/web/plugin/panel/result';
import { keepListing, listingOf } from '@/ontobdc/shared/adapter/listing-store';
import { watchAssistantWork } from '@/ontobdc/shared/adapter/assistant-work';
import { renderOptions } from '@/ontobdc/shared/adapter/message-options';
import { SUGGEST_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { messageNodes } from '@/ontobdc/shared/adapter/message-text';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { CommandQueueItem } from '@/ontobdc/shared/domain/model/command-queue';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import type { PythonLoadStage } from '@/ontobdc/shared/domain/model/python-state';

// The plugin keeps listening after Dockview disposes the mounted panel.
let reopenScheduled = false;
let pluginDisposed = false;
const unsubscribeReopening = eventBus.subscribe('presentation.main.panel.closed', ({ payload }) => {
  if (payload?.id !== 'assistant' || reopenScheduled) return;
  reopenScheduled = true;
  // Reopen after Dockview finishes removing the old tab, regardless of container state.
  queueMicrotask(() => {
    reopenScheduled = false;
    if (pluginDisposed) return;
    eventBus.publish('presentation.main.panel.open.requested', 'assistant', {
      container: 'assistant',
      id: 'assistant',
      component: 'assistant',
      title: translate('assistant.tab'),
    });
  });
});

if (import.meta.hot) import.meta.hot.dispose(() => {
  pluginDisposed = true;
  unsubscribeReopening();
});

/** Content host for the Assistant tab, discovered by the panel plugin loader. */
export default function makeAssistant(): Mountable {
  const element = document.createElement('div');
  element.className = 'panel-content assistant-panel';

  const chat = document.createElement('div');
  chat.className = 'assistant-chat';
  element.appendChild(chat);

  // The newest message is the one in view: after the browser lays it out, the panel goes to its end.
  const showEnd = (): void => {
    requestAnimationFrame(() => {
      element.scrollTop = element.scrollHeight;
    });
  };

  // The three dots of the assistant writing, kept at the end of the conversation while someone works on a message of the person.
  const typing = document.createElement('div');
  typing.className = 'assistant-bubble assistant-typing';
  typing.setAttribute('role', 'status');
  typing.setAttribute('aria-label', translate('assistant.typing'));
  typing.append(...[0, 1, 2].map(() => document.createElement('span')));
  const append = (node: Node): void => {
    chat.appendChild(node);
    if (typing.isConnected) chat.appendChild(typing);
  };
  const stopWatching = watchAssistantWork((working) => {
    if (working) chat.appendChild(typing);
    else typing.remove();
    showEnd();
  });

  // What went wrong is said in the conversation, as a line of text.
  const say = (text: string, failed: boolean): void => {
    if (!text) return;
    const bubble = document.createElement('p');
    bubble.className = 'assistant-bubble assistant-result';
    if (failed) bubble.dataset.failed = 'true';
    bubble.textContent = text;
    append(bubble);
    showEnd();
  };
  const optionStops: Array<() => void> = [];

  // A message whose answer failed is told so, once, whichever of the listeners that answer it failed: the assistant never just stops writing.
  let failureTold = true;
  const unsubscribeFailure = eventBus.subscribe('presentation.listener.failed', ({ payload }) => {
    if (!payload || payload.event !== 'presentation.assistant.message.sent' || failureTold) return;
    failureTold = true;
    say(translate('assistant.failed'), true);
  });
  // What the person wrote is a plain text, drawn at the right.
  const unsubscribeMessage = eventBus.subscribe('presentation.assistant.message.sent', ({ payload }) => {
    if (!payload) return;
    failureTold = false;
    const bubble = document.createElement('p');
    bubble.className = 'assistant-bubble';
    bubble.textContent = payload.text;
    bubble.dataset.from = 'user';
    append(bubble);
    showEnd();
  });
  // What the assistant says: a text with the strong parts, and the actions it offers as buttons.
  const unsubscribeReply = eventBus.subscribe('presentation.assistant.reply.requested', ({ payload }) => {
    if (!payload) return;
    const bubble = document.createElement('p');
    bubble.className = payload.failed ? 'assistant-bubble assistant-result' : 'assistant-bubble';
    if (payload.failed) bubble.dataset.failed = 'true';
    bubble.replaceChildren(...messageNodes(payload.text));
    append(bubble);
    if (payload.options?.length) {
      const options = renderOptions(payload.options, (message) => say(message, true));
      optionStops.push(options.dispose);
      append(options.element);
    }
    if (payload.suggestions?.length) {
      const suggestions = document.createElement('div');
      suggestions.className = 'assistant-options';
      for (const suggestion of payload.suggestions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'assistant-option';
        const icon = document.createElement('span');
        icon.className = 'assistant-option-icon';
        icon.innerHTML = SUGGEST_ICON;
        const label = document.createElement('span');
        label.textContent = suggestion.label;
        button.append(icon, label);
        button.title = 'commandLine' in suggestion ? suggestion.commandLine : suggestion.label;
        button.addEventListener('click', () => {
          if ('open' in suggestion) eventBus.publish('presentation.database.item.opened', 'assistant', suggestion.open);
          else eventBus.publish('presentation.assistant.suggestion.chosen', 'assistant', { commandLine: suggestion.commandLine });
        });
        suggestions.append(button);
      }
      append(suggestions);
    }
    showEnd();
  });

  // On a phone the Home is not on screen: the runtime that is still loading is told here, with the same spinner, and what it is doing.
  if (isMobile()) {
    const python = document.createElement('div');
    python.className = 'assistant-python';
    python.setAttribute('role', 'status');
    const spinner = document.createElement('span');
    spinner.className = 'home-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    const describe = (stage?: PythonLoadStage): void => {
      const key = stage ? pythonStageKey(stage) : 'home.loading.python';
      label.dataset.i18n = key;
      label.textContent = translate(key);
    };
    describe();
    python.append(spinner, label);
    element.appendChild(python);
    optionStops.push(watchPython('assistant', ({ ready, stage }) => {
      describe(stage);
      python.hidden = ready;
      showEnd();
    }));
  }

  // On a phone the queue is not on screen: what runs is shown below the conversation, a line for each command that
  // runs, from when it starts to when it is over.
  const unsubscribeQueue: Array<() => void> = [];
  if (isMobile()) {
    const activity = document.createElement('div');
    activity.className = 'assistant-activity';
    activity.setAttribute('aria-live', 'polite');
    element.appendChild(activity);
    let local: CommandQueueItem[] = [];
    let remote: CommandQueueItem[] = [];
    const seconds = (item: CommandQueueItem): string =>
      typeof item.startedAt === 'number' ? `${Math.max(0, Math.floor((Date.now() - item.startedAt) / 1000))}s` : '';
    // The seconds of each line, at its right, as the queue tab shows them.
    const tick = (): void => {
      const items = [...local, ...remote];
      activity.querySelectorAll<HTMLElement>('.assistant-activity-time').forEach((time, at) => {
        time.textContent = seconds(items[at]);
      });
    };
    const render = (): void => {
      activity.replaceChildren(...[...local, ...remote].map((item) => {
        const line = document.createElement('div');
        line.className = 'assistant-activity-row';
        const label = document.createElement('span');
        label.className = 'assistant-activity-label';
        label.textContent = item.label;
        const time = document.createElement('span');
        time.className = 'assistant-activity-time';
        time.textContent = seconds(item);
        line.append(label, time);
        return line;
      }));
      showEnd();
    };
    const intervalId = window.setInterval(tick, 1000);
    unsubscribeQueue.push(() => window.clearInterval(intervalId));
    unsubscribeQueue.push(
      eventBus.subscribe('presentation.python.queue.changed', ({ payload }) => {
        if (!payload) return;
        local = payload.running ? [payload.running] : [];
        render();
      }),
      eventBus.subscribe('presentation.remote.queue.changed', ({ payload }) => {
        if (!payload) return;
        remote = payload.running;
        render();
      }),
    );
    // The panel may be mounted after the queue already holds something.
    eventBus.publish('presentation.python.queue.requested', 'assistant');
    eventBus.publish('presentation.remote.queue.requested', 'assistant');
  }

  // The answer of a command the person wrote in a message is shown in the conversation: a card for what it returned, and what it wrote as an error as lines of text.
  const asked = new Map<string, string>();
  const sayResult = (result: CommandExecutionResult, commandLine: string): void => {
    const stdout = result.stdout;
    const listing = result.success ? listingOf(stdout) : null;
    const tabResult = result.success ? resultOf(commandLine, stdout) : null;
    if (tabResult) {
      // A description of a term, and any answer that is large, is read in a tab of the main frame, as a listing is; the conversation says where it is.
      const id = `result:${crypto.randomUUID()}`;
      const title = resultTitle(tabResult);
      keepResult(id, tabResult);
      eventBus.publish('presentation.main.panel.open.requested', 'assistant', { container: 'surface', id, component: 'result', title });
      say(translate('result.opened', { title }), false);
    } else if (listing) {
      // A listing is read in a tab of the main frame, where it has the room; the conversation says where it is.
      const id = `listing:${crypto.randomUUID()}`;
      const entities = listing.datasets.reduce((total, dataset) => total + dataset.entities.length, 0);
      keepListing(id, listing);
      eventBus.publish('presentation.main.panel.open.requested', 'assistant', { container: 'surface', id, component: 'listing', title: translate('listing.tab.loading') });
      say(translate('listing.opened', { count: entities }), false);
    } else if (stdout !== null && typeof stdout === 'object' && !Array.isArray(stdout)) {
      append(presentCommandResult(commandLine, stdout, !result.success));
      showEnd();
    } else {
      say(renderPlainMessage(stdout, !result.success), !result.success);
    }
    say(renderPlainMessage(result.stderr, true), true);
  };
  unsubscribeQueue.push(
    eventBus.subscribe('presentation.main.command.requested', (event) => {
      if (event.source === MESSAGE_COMMAND_SOURCE && event.payload) asked.set(event.payload.requestId, event.payload.command);
    }),
    eventBus.subscribe('presentation.main.code.success', ({ payload }) => {
      const commandLine = payload ? asked.get(payload.requestId) : undefined;
      if (!payload || commandLine === undefined) return;
      asked.delete(payload.requestId);
      // An entity the command created is shown as the card of its listing once it is read back with its facade, not as what the command answered.
      if (!createsEntity(commandLine)) sayResult(payload.result, commandLine);
    }),
    eventBus.subscribe('presentation.assistant.entity.created', ({ payload }) => {
      if (!payload) return;
      try {
        append(presentCreatedEntity(payload.entity, payload.listing, getLocale()));
        showEnd();
      } catch (error) {
        say(error instanceof Error ? error.message : String(error), true);
      }
    }),
    eventBus.subscribe('presentation.assistant.entity.failed', ({ payload }) => {
      if (payload) say(payload.message, true);
    }),
    eventBus.subscribe('presentation.main.code.failure', ({ payload }) => {
      const commandLine = payload ? asked.get(payload.requestId) : undefined;
      if (!payload || commandLine === undefined) return;
      asked.delete(payload.requestId);
      // What the command wrote tells what went wrong; the line of the failure is for the one that gave nothing to show.
      if (payload.result) sayResult(payload.result, commandLine);
      else say(translate('terminal.failure', { message: payload.message }), true);
    }),
    eventBus.subscribe('presentation.main.command.invalid', ({ payload }) => {
      if (!payload || !asked.delete(payload.requestId)) return;
      say(translate('terminal.invalid', { reason: payload.reason }), true);
    }),
  );

  return {
    element,
    dispose: () => {
      unsubscribeMessage();
      unsubscribeFailure();
      unsubscribeReply();
      stopWatching();
      optionStops.forEach((stop) => stop());
      unsubscribeQueue.forEach((stop) => stop());
      element.remove();
    },
  };
}
