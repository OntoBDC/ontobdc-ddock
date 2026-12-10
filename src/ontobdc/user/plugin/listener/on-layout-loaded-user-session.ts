import { AccessTokenRepository } from '@/ontobdc/shared/adapter/access-token';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { readProfile } from '@/ontobdc/shared/adapter/profile';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const LAYOUT_LOADED = 'presentation.main.layout.loaded';
const SOURCE = 'user_on_layout_loaded_session';

export class OnLayoutLoadedUserSession {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'user',
    description: 'Tells the application who is logged in when the page is loaded again with the access token of the server still valid.',
    arguments: [
      {
        listen: [LAYOUT_LOADED],
        valued: false,
        description: 'The layout was mounted; this event carries no data.',
        type: 'str',
      },
    ],
  };

  /**
   * The access token is kept in a cookie, so a reload still has it: the person is logged in, and the application
   * learns who they are the way it does after a login. Without a token nobody is logged in and nothing happens; a
   * token the server does not accept is an error.
   */
  async run(): Promise<void> {
    const token = new AccessTokenRepository().get(Config.url('server.url'));
    if (!token) return;
    // The token type is not kept with the token, and the server gives `Bearer` ones.
    const profile = await readProfile(token);
    eventBus.publish('presentation.user.login.succeeded', SOURCE, { profile, session: {} });
  }
}
