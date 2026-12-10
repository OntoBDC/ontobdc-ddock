import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { profileName } from '@/ontobdc/shared/adapter/session';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

/** Outline icons of the status bar: one thin stroke in the color of the text, as the others of the bar. */
const icon = (paths: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** A head over the shoulders: the account of the person. */
const ACCOUNT_ICON = icon('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5"/>');

/** An arrow leaving a door: log out. */
const LOGOUT_ICON = icon('<path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="M14 8l4 4-4 4M18 12H9"/>');

/**
 * Mounts, in the status bar, who is logged in: their name, a link to their account at the server and a button to log out,
 * all of it hidden while nobody is. It only shows and reports: logging out is asked with `presentation.user.logout.requested`,
 * and what it means is up to the listeners. Returns what removes it.
 */
export function mountUserStatus(host: HTMLElement): () => void {
  let name: string | undefined;
  let loggedIn = false;

  const draw = (): void => {
    host.hidden = !loggedIn;
    if (!loggedIn) {
      host.replaceChildren();
      return;
    }

    const label = document.createElement('span');
    label.className = 'statusbar-user-name';
    if (name) {
      label.textContent = name;
      label.title = translate('statusbar.user.loggedInAs', { name });
    }

    const account = document.createElement('a');
    account.className = 'theme-button statusbar-user-button';
    account.href = Config.url('server.account');
    account.target = '_blank';
    account.rel = 'noopener noreferrer';
    account.title = translate('statusbar.user.account');
    account.setAttribute('aria-label', account.title);
    account.innerHTML = ACCOUNT_ICON;

    const logout = document.createElement('button');
    logout.type = 'button';
    logout.className = 'theme-button statusbar-user-button';
    logout.title = translate('statusbar.user.logout');
    logout.setAttribute('aria-label', logout.title);
    logout.innerHTML = LOGOUT_ICON;
    logout.addEventListener('click', () => eventBus.publish('presentation.user.logout.requested', 'user-status'));

    host.replaceChildren(label, account, logout);
  };

  host.className = 'statusbar-user';
  draw();
  const unsubscribe = [
    eventBus.subscribe('presentation.user.login.succeeded', ({ payload }) => {
      loggedIn = true;
      name = profileName(payload?.profile);
      draw();
    }),
    eventBus.subscribe('presentation.user.logout.succeeded', () => {
      loggedIn = false;
      name = undefined;
      draw();
    }),
  ];
  const removeLocaleListener = onLocaleChange(draw);
  return () => {
    unsubscribe.forEach((dispose) => dispose());
    removeLocaleListener();
    host.replaceChildren();
  };
}
