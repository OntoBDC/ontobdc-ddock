import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { UserLoginProcessStatePort } from './port';

/** The states of the login of the person. Only states worth going on from. */
export class UserLoginProcessState extends ProcessStateAdapter implements UserLoginProcessStatePort {
  static readonly UNDEFINED = new UserLoginProcessState('__undefined__');
  static readonly SERVER_URL_IDENTIFIED = new UserLoginProcessState('__server_url_identified__');
  static readonly ACCESS_TOKEN_RECEIVED = new UserLoginProcessState('__access_token_received__');
  static readonly USER_PROFILE_RECEIVED = new UserLoginProcessState('__user_profile_received__');
  static readonly ACCESS_TOKEN_REMEMBERED = new UserLoginProcessState('__access_token_remembered__');

  static getState(state: string): UserLoginProcessState {
    return ProcessStateAdapter.named([
      UserLoginProcessState.UNDEFINED,
      UserLoginProcessState.SERVER_URL_IDENTIFIED,
      UserLoginProcessState.ACCESS_TOKEN_RECEIVED,
      UserLoginProcessState.USER_PROFILE_RECEIVED,
      UserLoginProcessState.ACCESS_TOKEN_REMEMBERED,
    ], state);
  }
}
