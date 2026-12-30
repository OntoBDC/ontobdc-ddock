import { helpOf, problemsOf } from '@/ontobdc/shared/adapter/command-help';
import { createsEntity } from '@/ontobdc/shared/adapter/command-creates-entity';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { keepListing, listingOf } from '@/ontobdc/shared/adapter/listing-store';
import { keepResult, resultOf, type TabResult } from '@/ontobdc/shared/adapter/result-store';
import { watchAssistantWork } from '@/ontobdc/shared/adapter/assistant-work';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';
import { SUGGEST_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { renderOptions } from '@/ontobdc/shared/adapter/message-options';
import { messageNodes } from '@/ontobdc/shared/adapter/message-text';
import { presentCommandResult, presentCreatedEntity } from '@/ontobdc/web/adapter/command-presentation';
import { renderPlainMessage } from '@/ontobdc/web/adapter/terminal-message';
import { resultTitle } from '@/ontobdc/web/plugin/panel/result';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { CommandQueueItem } from '@/ontobdc/shared/domain/model/command-queue';
import type { CommandExecutionResult, Json } from '@/ontobdc/shared/domain/model/command-execution';

// The plugin keeps listening after Dockview disposes the mounted panel: a closed Assistant tab is opened again.
let reopenScheduled = false;
const unsubscribeReopening = eventBus.subscribe('presentation.main.panel.closed', ({ payload }) => {
  if (payload?.id !== 'assistant' || reopenScheduled) return;
  reopenScheduled = true;
  // Reopen after Dockview finishes removing the old tab.
  queueMicrotask(() => {
    reopenScheduled = false;
    eventBus.publish('presentation.main.panel.open.requested', 'assistant', {
      container: 'assistant',
      id: 'assistant',
      component: 'assistant',
      title: translate('assistant.tab'),
    });
  });
});

if (import.meta.hot) import.meta.hot.dispose(unsubscribeReopening);

/** The events a message of the person goes through until it is answered. */
const MESSAGE_EVENTS: string[] = ['presentation.assistant.message.sent', 'presentation.assistant.message.natural_language'];

const isRecord = (value: Json): value is { [key: string]: Json } =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** A line of what goes on: what it is, and when it started. */
type ActivityLine = Pick<CommandQueueItem, 'label' | 'startedAt'>;

/** Content host for the Assistant tab, discovered by the panel plugin loader: the conversation with the assistant. */
export default function makeAssistant(): Mountable {
  ContainerRepository.getInstance();
  const element = document.createElement('div');
  element.className = 'panel-content assistant-panel';

  const chat = document.createElement('div');
  chat.className = 'assistant-chat';
  element.appendChild(chat);

  // On a phone the welcome waits for the Python runtime: a spinner fills the empty conversation until that welcome, or any assistant message, appears.
  const welcomeLoading = document.createElement('div');
  welcomeLoading.className = 'assistant-welcome-loading';
  welcomeLoading.hidden = true;
  welcomeLoading.setAttribute('role', 'status');
  welcomeLoading.setAttribute('aria-live', 'polite');
  const welcomeSpinner = document.createElement('span');
  welcomeSpinner.className = 'home-spinner';
  welcomeSpinner.setAttribute('aria-hidden', 'true');
  const welcomeLoadingLabel = document.createElement('span');
  welcomeLoadingLabel.className = 'assistant-welcome-loading-label';
  welcomeLoading.append(welcomeSpinner, welcomeLoadingLabel);
  chat.appendChild(welcomeLoading);
  const hideWelcomeLoading = (): void => {
    welcomeLoading.hidden = true;
  };
  const showWelcomeLoading = (): void => {
    if (!isMobile()) return;
    welcomeLoadingLabel.textContent = translate('assistant.welcome.loading');
    welcomeLoading.hidden = false;
    chat.appendChild(welcomeLoading);
    showEnd();
  };
  const unsubscribeWelcomeLoadingStarted = eventBus.subscribe('presentation.assistant.welcome.loading.started', () => {
    showWelcomeLoading();
  });
  const unsubscribeWelcomeLoadingFinished = eventBus.subscribe('presentation.assistant.welcome.loading.finished', () => {
    hideWelcomeLoading();
  });

  const showEnd = (): void => {
    requestAnimationFrame(() => {
      element.scrollTop = element.scrollHeight;
    });
  };

  // The three dots of the assistant writing, kept at the end of the conversation while a command of the person runs.
  const typing = document.createElement('div');
  typing.className = 'assistant-bubble assistant-typing';
  typing.setAttribute('role', 'status');
  typing.setAttribute('aria-label', translate('assistant.typing'));
  typing.append(...[0, 1, 2].map(() => document.createElement('span')));
  const append = (node: Node): void => {
    hideWelcomeLoading();
    chat.appendChild(node);
    if (typing.isConnected) chat.appendChild(typing);
    showEnd();
  };
  const stopWatching = watchAssistantWork((working) => {
    if (working) chat.appendChild(typing);
    else typing.remove();
    showEnd();
  });

  const say = (text: string, failed: boolean): void => {
    if (!text) return;
    const bubble = document.createElement('p');
    bubble.className = 'assistant-bubble assistant-result';
    if (failed) bubble.dataset.failed = 'true';
    bubble.textContent = text;
    append(bubble);
  };

  /** Opens the tab of a result; answers the title of the tab. */
  const openResult = (tabResult: TabResult): string => {
    const id = `result:${crypto.randomUUID()}`;
    const title = resultTitle(tabResult);
    keepResult(id, tabResult);
    eventBus.publish('presentation.main.panel.open.requested', 'assistant', { container: 'surface', id, component: 'result', title });
    return title;
  };

  /** The answer of a command: a tab when it is large or a listing, otherwise a card or the text the command wrote. */
  const sayResult = (commandLine: string, result: CommandExecutionResult, failed: boolean): void => {
    const stdout = result.stdout;
    const listing = result.success ? listingOf(stdout) : null;
    const tabResult = result.success ? resultOf(commandLine, stdout) : null;
    if (tabResult) {
      const title = openResult(tabResult);
      const help = helpOf(stdout);
      say(help ? translate('help.opened', { command: help.command }) : translate('result.opened', { title }), false);
    } else if (listing) {
      const id = `listing:${crypto.randomUUID()}`;
      const entities = listing.datasets.reduce((total, dataset) => total + dataset.entities.length, 0);
      keepListing(id, listing);
      eventBus.publish('presentation.main.panel.open.requested', 'assistant', { container: 'surface', id, component: 'listing', title: translate('listing.tab.loading') });
      say(translate('listing.opened', { count: entities }), false);
    } else if (stdout !== null && isRecord(stdout)) {
      append(presentCommandResult(commandLine, stdout, failed));
    } else {
      say(renderPlainMessage(stdout, failed), failed);
    }
    say(renderPlainMessage(result.stderr, true), true);
  };

  // What the person wrote is a plain text, drawn at the right.
  const unsubscribeMessage = eventBus.subscribe('presentation.assistant.message.sent', ({ payload }) => {
    if (!payload) return;
    hideWelcomeLoading();
    const bubble = document.createElement('p');
    bubble.className = 'assistant-bubble';
    bubble.textContent = payload.text;
    bubble.dataset.from = 'user';
    append(bubble);
    // What the assistant had started is over with the next message.
    started = [];
    activitySource = undefined;
    render();
  });
  // A message whose turn failed is told so: the assistant never just stays silent about it.
  const unsubscribeFailure = eventBus.subscribe('presentation.listener.failed', ({ payload }) => {
    if (!payload || !MESSAGE_EVENTS.includes(payload.event)) return;
    const bubble = document.createElement('p');
    bubble.className = 'assistant-bubble assistant-result';
    bubble.dataset.failed = 'true';
    bubble.textContent = translate('assistant.failed');
    append(bubble);
  });
  // The answer of a command the person wrote, or the help of that command when it failed.
  // A command refused for its arguments is told in a few words: what is wrong with it, and that its options are in the tab of the help.
  const sayRefused = (problems: string[], command: string, help: TabResult): void => {
    openResult(help);
    say([...problems, translate('help.opened', { command })].join('\n'), true);
  };
  const unsubscribeCommand = eventBus.subscribe('presentation.assistant.command.shown', ({ payload }) => {
    if (!payload) return;
    // An entity the command created is shown as the card of its listing once it is read back, not as what the command answered.
    if (!payload.failed && createsEntity(payload.command)) return;
    if (payload.failed && payload.help) {
      const problems = problemsOf(payload.result.stdout);
      const help = payload.help.success ? helpOf(payload.help.stdout) : null;
      const helpTab = help ? resultOf(payload.help.stdin || payload.command, payload.help.stdout) : null;
      if (problems.length > 0 && help && helpTab) {
        sayRefused(problems, help.command, helpTab);
        say(renderPlainMessage(payload.result.stderr, true), true);
        return;
      }
      sayResult(payload.command, payload.result, true);
      sayResult(payload.help.stdin || payload.command, payload.help, payload.help.success !== true);
      return;
    }
    sayResult(payload.command, payload.result, payload.failed);
  });
  const unsubscribeCreated = eventBus.subscribe('presentation.assistant.entity.created', ({ payload }) => {
    if (!payload) return;
    try {
      append(presentCreatedEntity(payload.entity, payload.listing, getLocale()));
    } catch (error) {
      say(error instanceof Error ? error.message : String(error), true);
    }
  });
  const unsubscribeCreatedFailed = eventBus.subscribe('presentation.assistant.entity.failed', ({ payload }) => {
    if (payload) say(payload.message, true);
  });
  const optionStops: Array<() => void> = [];
  // What the assistant says: the text, the actions it offers as buttons, and the commands a prompt may mean.
  const unsubscribeReply = eventBus.subscribe('presentation.assistant.reply.requested', (event) => {
    const payload = event.payload;
    if (!payload) return;
    hideWelcomeLoading();
    const bubble = document.createElement('p');
    bubble.className = payload.failed ? 'assistant-bubble assistant-result' : 'assistant-bubble';
    if (payload.failed) bubble.dataset.failed = 'true';
    if (event.source === 'assistant_mobile_welcome') bubble.dataset.welcome = 'true';
    bubble.replaceChildren(...messageNodes(payload.text));
    append(bubble);
    if (payload.audit) {
      const details = document.createElement('details');
      details.className = 'assistant-audit';
      const summary = document.createElement('summary');
      summary.textContent = payload.auditLabel ?? payload.audit;
      const pre = document.createElement('pre');
      pre.textContent = payload.audit;
      details.append(summary, pre);
      append(details);
    }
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
  });
  const showOpenWelcome = (): void => {
    const opened = ContainerRepository.getInstance().get();
    if (!opened) return;
    const name = opened.inspect.content.title?.trim() || opened.name.trim();
    if (!name) throw new Error('The open container has no name for the welcome.');
    const bubble = chat.querySelector<HTMLElement>('.assistant-bubble[data-welcome="true"]');
    if (!bubble) return;
    bubble.replaceChildren(...messageNodes(translate('assistant.welcome.open', { name })));
    const options = bubble.nextElementSibling;
    if (options?.classList.contains('assistant-options')) options.remove();
  };
  const unsubscribeWelcomeOpened = [
    eventBus.subscribe('presentation.container.local.opened', showOpenWelcome),
    eventBus.subscribe('presentation.container.remote.opened', showOpenWelcome),
  ];

  // What goes on is shown below the conversation, a line for each thing, with the seconds it has taken so far.
  const activity = document.createElement('div');
  activity.className = 'assistant-activity';
  activity.setAttribute('aria-live', 'polite');
  element.appendChild(activity);
  let started: ActivityLine[] = [];
  let activitySource: string | undefined;
  let local: ActivityLine[] = [];
  let remote: ActivityLine[] = [];
  const lines = (): ActivityLine[] => [...started, ...local, ...remote];
  const seconds = (line: ActivityLine): string =>
    typeof line.startedAt === 'number' ? `${Math.max(0, Math.floor((Date.now() - line.startedAt) / 1000))}s` : '';
  const tick = (): void => {
    const shown = lines();
    activity.querySelectorAll<HTMLElement>('.assistant-activity-time').forEach((time, at) => {
      time.textContent = seconds(shown[at]);
    });
  };
  const render = (): void => {
    activity.replaceChildren(...lines().map((line) => {
      const row = document.createElement('div');
      row.className = 'assistant-activity-row';
      const label = document.createElement('span');
      label.className = 'assistant-activity-label';
      label.textContent = line.label;
      const time = document.createElement('span');
      time.className = 'assistant-activity-time';
      time.textContent = seconds(line);
      row.append(label, time);
      return row;
    }));
    showEnd();
  };
  const intervalId = window.setInterval(tick, 1000);
  const unsubscribeActivity = eventBus.subscribe('presentation.assistant.activity.started', (event) => {
    if (!event.payload) return;
    started = [{ label: event.payload.label, startedAt: Date.now() }];
    activitySource = event.source;
    render();
  });
  const unsubscribeActivityFinished = eventBus.subscribe('presentation.assistant.activity.finished', (event) => {
    // A later activity, started by someone else, stays: only the one that started this line may take it away.
    if (event.source !== activitySource) return;
    started = [];
    activitySource = undefined;
    render();
  });

  // On a phone the queue is not on screen: each command that runs has its line here.
  const unsubscribeQueue: Array<() => void> = [];
  if (isMobile()) {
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
    eventBus.publish('presentation.python.queue.requested', 'assistant');
    eventBus.publish('presentation.remote.queue.requested', 'assistant');
  }

  return {
    element,
    dispose: () => {
      unsubscribeWelcomeLoadingStarted();
      unsubscribeWelcomeLoadingFinished();
      unsubscribeMessage();
      unsubscribeFailure();
      window.clearInterval(intervalId);
      unsubscribeActivity();
      unsubscribeActivityFinished();
      unsubscribeReply();
      unsubscribeWelcomeOpened.forEach((stop) => stop());
      unsubscribeCommand();
      unsubscribeCreated();
      unsubscribeCreatedFailed();
      stopWatching();
      optionStops.forEach((stop) => stop());
      unsubscribeQueue.forEach((stop) => stop());
      element.remove();
    },
  };
}
