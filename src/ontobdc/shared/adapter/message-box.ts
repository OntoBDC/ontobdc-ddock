import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { currentCoordinates } from '@/ontobdc/shared/adapter/geolocation';
import { ATTACH_ICON, CAMERA_ICON, LOCATION_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { notify } from '@/ontobdc/shared/adapter/notice';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'message-box';
const MIN_ROWS = 2;
const MAX_ROWS = 5;

/**
 * The box under the assistant, where the person types: Enter, or the button at its right, sends what was typed
 * (Shift+Enter breaks the line). Sending publishes the message, and that is all the box does: whoever acts on a message
 * hears it. A box with nothing typed in it sends nothing. The button above the send one is the + button, which opens a menu of
 * what else can be sent: files, or a photo taken with the camera, for the entity whose tab is open, which are off while no
 * entity tab is, and the coordinates of where the person is, which are written into the box.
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
  box.append(input, actions);

  const label = (): void => {
    input.placeholder = translate('message.placeholder');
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
    if (!text) return;
    eventBus.publish('presentation.assistant.message.sent', SOURCE, { text });
    input.value = '';
    fit();
    input.focus();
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
        fit();
        input.focus();
      },
      (error: unknown) => notify(`${translate('message.attach.location.failed')}${error instanceof Error ? error.message : String(error)}`, 'error'),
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
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    run();
  });
  const stopLocale = onLocaleChange(label);
  label();
  // A line the person is to finish: it goes into the box, with the first value to say selected.
  const stopFill = eventBus.subscribe('presentation.assistant.input.fill.requested', ({ payload }) => {
    if (!payload) return;
    input.value = payload.text;
    fit();
    input.focus();
    const value = /\{[A-Za-z_]+\}/.exec(payload.text);
    if (value) input.setSelectionRange(value.index, value.index + value[0].length);
  });
  return { element: box, dispose: () => { stopLocale(); stopFill(); menu.close(); box.remove(); } };
}
