import { watchAssistantWork } from '@/ontobdc/shared/adapter/assistant-work';
import { sayFromOntology } from '@/ontobdc/shared/adapter/assistant-message';
import { currentCoordinates } from '@/ontobdc/shared/adapter/geolocation';
import { loadCommandCatalog, type CatalogEntry } from '@/ontobdc/shared/adapter/command-catalog';
import { applyCompletion, completionPrefix, completionsAfter, type Completion } from '@/ontobdc/shared/adapter/message-completion';
import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { ATTACH_ICON, CAMERA_ICON, LOCATION_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import { Session } from '@/ontobdc/shared/adapter/session';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'message-box';
const MIN_ROWS = 2;
const MAX_ROWS = 5;

/**
 * The box at the foot of the assistant on a phone, where the person types: Enter, or the button at its right, sends
 * what was typed (Shift+Enter breaks the line). The text is shown in the conversation as the person's, and that is all
 * the box does: whoever acts on a message hears it, a command is run by the listener that recognizes it. A box with nothing typed in it sends nothing. The
 * Typing `/` (first in the message, or after the words of a command) opens a list of what can come next, from the commands the CLI
 * describes: the modules, then the flags; choosing one writes it into the box. The
 * button is at the foot of a column of two places: the one above it is the + button, which opens a menu of what else can be
 * sent: files, or a photo taken with the camera, for the entity whose tab is open, which are off while no entity tab is, and the
 * coordinates of where the person is, which are written into the box.
 * While the assistant is working on a message the button is off and nothing is sent, but the box can still be written in.
 * When the commands run at the server (`override.runtime` is `server`) the server is the one that understands the messages, and it does
 * so in a project: the whole box is off, and says so, until the person logs in and opens a project; logging out turns it off again.
 */
export function createMessageBox(): { element: HTMLElement; dispose: () => void } {
  const box = document.createElement('div');
  box.className = 'message-box';

  const input = document.createElement('textarea');
  input.className = 'message-input';
  input.rows = MIN_ROWS;
  input.spellcheck = false;

  const send = document.createElement('button');
  send.type = 'button';
  send.className = 'message-send';
  send.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const attach = document.createElement('button');
  attach.type = 'button';
  attach.className = 'message-attach';
  attach.setAttribute('aria-haspopup', 'menu');
  attach.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const menu = createMoreMenu();
  const actions = document.createElement('div');
  actions.className = 'message-actions';
  actions.append(attach, send);
  const options = document.createElement('ul');
  options.className = 'message-completion';
  options.setAttribute('role', 'listbox');
  options.hidden = true;
  box.append(options, input, actions);

  // At the server a message is understood by the server, in a project, and only for a person who logged in: until then the box is off,
  // and says why. The repository hears the container events first, so it is up to date when the box asks it.
  const repository = ContainerRepository.getInstance();
  const lockedBy = (): 'message.login.required' | 'message.project.required' | null => {
    if (!Runtime.isServer()) return null;
    if (!Session.getInstance().isLoggedIn()) return 'message.login.required';
    return repository.get() === null ? 'message.project.required' : null;
  };
  const isLocked = (): boolean => lockedBy() !== null;
  let working = false;
  const refresh = (): void => {
    const locked = isLocked();
    input.disabled = locked;
    attach.disabled = locked;
    send.disabled = locked || working;
    box.setAttribute('aria-busy', String(working));
    if (locked) closeOptions();
    label();
  };
  const label = (): void => {
    input.placeholder = translate(lockedBy() ?? 'message.placeholder');
    input.setAttribute('aria-label', input.placeholder);
    send.title = translate('message.send');
    send.setAttribute('aria-label', send.title);
    attach.title = translate('message.attach');
    attach.setAttribute('aria-label', attach.title);
  };
  // The box grows with what is typed, up to a few rows.
  const fit = (): void => {
    input.rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, input.value.split('\n').length));
  };
  const run = (): void => {
    const text = input.value.trim();
    if (!text || send.disabled || isLocked()) return;
    eventBus.publish('presentation.assistant.message.sent', SOURCE, { text });
    input.value = '';
    closeOptions();
    fit();
    input.focus();
  };
  // The options of the completion: which one is asked for is told by the text before the slash, and a newer ask replaces an older one.
  let asked = 0;
  const closeOptions = (): void => {
    asked += 1;
    options.hidden = true;
    options.replaceChildren();
  };
  const note = (text: string): void => {
    const item = document.createElement('li');
    item.className = 'message-completion-note';
    item.textContent = text;
    options.replaceChildren(item);
    options.hidden = false;
  };
  // The coordinates of the person go into the text where the cursor is, after a space when it follows a word: the usual use is
  // to write the name of a field and ask for them, so the value is the next thing written.
  const insertCoordinates = (): void => {
    currentCoordinates().then(
      (coordinates) => {
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        const before = input.value.slice(0, start);
        const spaced = before === '' || /\s$/.test(before) ? coordinates : ` ${coordinates}`;
        input.setRangeText(spaced, start, end, 'end');
        closeOptions();
        fit();
        input.focus();
      },
      (error: unknown) => sayFromOntology(SOURCE, 'presentation.assistant.location.failed', { reason: error instanceof Error ? error.message : String(error) }, true),
    );
  };
  const choose = (prefix: string, completion: Completion): void => {
    input.value = applyCompletion(prefix, completion);
    closeOptions();
    fit();
    input.focus();
  };
  const show = (prefix: string, catalog: CatalogEntry[]): void => {
    const completions = completionsAfter(prefix, catalog);
    if (completions.length === 0) return note(translate('message.completion.empty'));
    options.replaceChildren(...completions.map((completion) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'message-completion-option';
      button.setAttribute('role', 'option');
      const name = document.createElement('strong');
      name.textContent = completion.label;
      const detail = document.createElement('span');
      detail.textContent = completion.detail;
      button.append(name, detail);
      // The box keeps the focus, so the keyboard stays up on a phone.
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => choose(prefix, completion));
      item.append(button);
      return item;
    }));
    options.hidden = false;
    options.scrollTop = 0;
  };
  const offerOptions = (): void => {
    closeOptions();
    const prefix = input.selectionStart === input.value.length ? completionPrefix(input.value) : null;
    if (prefix === null) return;
    const mine = asked;
    note(translate('message.completion.loading'));
    loadCommandCatalog().then(
      (catalog) => { if (mine === asked) show(prefix, catalog); },
      (error: unknown) => { if (mine === asked) note(`${translate('message.completion.failed')}${error instanceof Error ? error.message : String(error)}`); },
    );
  };
  // What the menu offers is decided when it opens: files need the entity of an open tab to be added to.
  attach.addEventListener('click', () => {
    if (menu.isOpen()) return menu.close();
    const noEntity = activeEntityId() === null;
    const reason = noEntity ? translate('message.attach.files.noEntity') : undefined;
    menu.show(attach, [
      {
        id: 'files',
        label: translate('message.attach.files'),
        icon: ATTACH_ICON,
        disabled: noEntity,
        disabledReason: reason,
        run: () => eventBus.publish('presentation.assistant.files.add.requested', SOURCE),
      },
      {
        id: 'camera',
        label: translate('message.attach.camera'),
        icon: CAMERA_ICON,
        disabled: noEntity,
        disabledReason: reason,
        run: () => eventBus.publish('presentation.assistant.photo.add.requested', SOURCE),
      },
      {
        id: 'location',
        label: translate('message.attach.location'),
        icon: LOCATION_ICON,
        run: insertCoordinates,
      },
    ], { above: true });
  });
  send.addEventListener('click', run);
  input.addEventListener('input', () => { fit(); offerOptions(); });
  input.addEventListener('blur', closeOptions);
  input.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeOptions(); });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    run();
  });
  const stopLocale = onLocaleChange(label);
  const stopSession = [
    eventBus.subscribe('presentation.user.login.succeeded', refresh),
    eventBus.subscribe('presentation.user.logout.succeeded', refresh),
    eventBus.subscribe('presentation.container.local.opened', refresh),
    eventBus.subscribe('presentation.container.remote.opened', refresh),
    eventBus.subscribe('presentation.container.state.reported', refresh),
    eventBus.subscribe('presentation.container.updated', refresh),
  ];
  const stopWork = watchAssistantWork((isWorking) => {
    working = isWorking;
    refresh();
  });
  refresh();
  // A line the person is to finish: it goes into the box, with the first value to say selected.
  const stopFill = eventBus.subscribe('presentation.assistant.input.fill.requested', ({ payload }) => {
    if (!payload) return;
    input.value = payload.text;
    closeOptions();
    fit();
    input.focus();
    const value = /\{[A-Za-z_]+\}/.exec(payload.text);
    if (value) input.setSelectionRange(value.index, value.index + value[0].length);
  });
  return { element: box, dispose: () => { stopLocale(); stopWork(); stopSession.forEach((stop) => stop()); stopFill(); menu.close(); box.remove(); } };
}
