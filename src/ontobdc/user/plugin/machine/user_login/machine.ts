import source from './standard_user_login.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import type { UserLoginStateEvaluatorPort, UserLoginStateTransitionHandlerPort } from './port';
import { UserLoginProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class UserLoginStateEvaluatorAdapter extends StateEvaluatorAdapter<UserLoginProcessState> implements UserLoginStateEvaluatorPort {}

/** Drives user_login. */
export class UserLoginStateTransitionHandler extends StateTransitionHandlerAdapter<UserLoginProcessState> implements UserLoginStateTransitionHandlerPort {
  static readonly NAME = 'user_login';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.user.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'UserLoginProcessStatePort';
  static readonly FINAL_STATE = UserLoginProcessState.ACCESS_TOKEN_REMEMBERED;

  constructor() {
    super({
      name: UserLoginStateTransitionHandler.NAME,
      capabilityIdPrefix: UserLoginStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: UserLoginStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: UserLoginProcessState,
      capabilities: capabilityImports,
      evaluator: UserLoginStateEvaluatorAdapter,
    }, {});
  }

  execute(): Promise<UserLoginProcessState> {
    // The tab opens before the states: it shows a skeleton until one of them says the login is ready.
    eventBus.publish('presentation.main.panel.open.requested', 'user_login', {
      container: 'surface',
      id: 'login',
      component: 'login',
      title: translate('login.tab'),
    });
    return this.run(() => this.currentState);
  }
}
