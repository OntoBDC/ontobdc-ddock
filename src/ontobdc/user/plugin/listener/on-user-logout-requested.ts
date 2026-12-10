import { AccessTokenRepository } from '@/ontobdc/shared/adapter/access-token';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const LOGOUT_REQUESTED = 'presentation.user.logout.requested';
const SOURCE = 'user_on_logout_requested';

export class OnUserLogoutRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'user',
    description: 'Logs the person out when they ask to: the access token of the server is forgotten.',
    arguments: [
      {
        listen: [LOGOUT_REQUESTED],
        valued: false,
        description: 'The person asked to log out.',
        type: 'str',
      },
    ],
  };

  /**
   * Forgets the access token the browser keeps for the server, and says the person is logged out. The token is not
   * revoked at the server: it expires by itself, and nothing here can use it any more.
   */
  run(): void {
    new AccessTokenRepository().forget(Config.url('server.url'));
    eventBus.publish('presentation.user.logout.succeeded', SOURCE);
  }
}
