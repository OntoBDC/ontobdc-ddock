import { AccessTokenRepository } from '@/ontobdc/shared/adapter/access-token';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { notify } from '@/ontobdc/shared/adapter/notice';
import { Session } from '@/ontobdc/shared/adapter/session';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'session-expiry';

/** How often the cookie of the access token is looked at. */
const CHECK_SECONDS = 5;

/**
 * Tells the application that the person is logged out when the access token of the server is gone from the browser, which is what happens when
 * its time runs out: the browser drops the cookie, and nothing else would say so, so the name of the person stayed in the status bar and the
 * server was still said to be connected. The person is told, and what follows is the same as after logging out. Returns what stops the check.
 */
export function initSessionExpiry(): () => void {
  const tokens = new AccessTokenRepository();
  const session = Session.getInstance();
  const timer = window.setInterval(() => {
    if (!session.isLoggedIn() || tokens.get(Config.url('server.url'))) return;
    notify(translate('login.expired'), 'warning');
    eventBus.publish('presentation.user.logout.succeeded', SOURCE);
  }, CHECK_SECONDS * 1000);
  return () => window.clearInterval(timer);
}
