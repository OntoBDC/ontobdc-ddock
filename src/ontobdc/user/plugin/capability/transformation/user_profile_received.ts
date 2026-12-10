import { LoginToken } from '@/ontobdc/shared/adapter/login-token';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { readProfile } from '@/ontobdc/shared/adapter/profile';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'user_profile_received';

/** Reads the profile of the person from the server, and tells the application the login succeeded. */
export class UserProfileReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.user.plugin.capability.transformation.target.user_profile_received',
    description: 'Call /profile with the access token and publish presentation.user.login.succeeded with the session.',
  };

  /** Nothing tells beforehand that this state already holds. */
  async isSatisfied(): Promise<boolean> {
    return false;
  }

  async execute(context: CapabilityContext): Promise<void> {
    const token = new LoginToken(context).read();
    if (!token?.accessToken) throw new Error('There is no access token to read the profile with.');

    const profile = await readProfile(token.accessToken, token.tokenType);

    // The access token is not in the event: the debug panel shows the payloads of the events.
    eventBus.publish('presentation.user.login.succeeded', SOURCE, {
      profile,
      session: { tokenType: token.tokenType, expiresIn: token.expiresIn, scope: token.scope },
    });
  }
}
