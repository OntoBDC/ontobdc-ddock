import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { isHomeTabOpen } from '@/ontobdc/shared/adapter/home-tab';
import { actionMention, registerMessageAction } from '@/ontobdc/shared/adapter/message-text';
import { Session } from '@/ontobdc/shared/adapter/session';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { LoginCancelledError } from '@/ontobdc/shared/domain/exception/login-cancelled';
import { UserLoginStateTransitionHandler } from '@/ontobdc/user/plugin/machine/user_login/machine';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const LOGIN_REQUESTED = 'presentation.user.login.requested';
const SOURCE = 'user_on_login_requested';
/** The link of the welcome that opens the list of the workspaces of the server, on a phone. */
const CONNECT_ACTION = 'connect_to_server';

registerMessageAction(CONNECT_ACTION, () => eventBus.publish('presentation.container.remote.picker.requested', SOURCE));

export class OnUserLoginRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'user',
    description: 'Logs the person in when they ask to: the assistant greets them and the Home tab takes the place of the one of the login. Says when the login did not finish.',
    arguments: [
      {
        listen: [LOGIN_REQUESTED],
        valued: false,
        description: 'The person asked to log in.',
        type: 'str',
      },
    ],
  };

  /** Hands the request to the machine of the login of the person. */
  async run(): Promise<void> {
    // The session hears who logged in from the event of the login, so it has to exist before it.
    const session = Session.getInstance();
    try {
      await new UserLoginStateTransitionHandler().execute();
      this.welcome(session.userName());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // The tab of the login tells the person; only what went wrong is also raised as an exception.
      eventBus.publish('presentation.user.login.failed', SOURCE, { message, cancelled: error instanceof LoginCancelledError });
      if (!(error instanceof LoginCancelledError)) eventBus.publish('presentation.exception.listener.raised', SOURCE, { message });
    }
  }

  /**
   * The assistant greets the person and says what to do next, the Home tab is shown, when there is one, and the tab of the login closes.
   * A phone has no Home tab, and so no button to connect: the message itself has the link that does it.
   */
  private welcome(name: string | undefined): void {
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: translate('login.greeting', { name: name ?? translate('login.guest') }) });
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: isMobile()
      ? translate('login.welcome.mobile', { connect: actionMention(CONNECT_ACTION, 'server', translate('home.connectTo')) })
      : translate('login.welcome') });
    if (isHomeTabOpen()) {
      eventBus.publish('presentation.main.panel.open.requested', SOURCE, { container: 'surface', id: 'home', component: 'home', title: translate('home.tab') });
    }
    eventBus.publish('presentation.main.panel.close.requested', SOURCE, { container: 'surface', id: 'login' });
  }
}
