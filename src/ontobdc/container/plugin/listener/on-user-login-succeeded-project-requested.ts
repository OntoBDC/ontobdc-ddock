import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const LOGIN_SUCCEEDED = 'presentation.user.login.succeeded';
const SOURCE = 'container_on_login_succeeded_project_requested';

/** The query parameter of the address that names the project of the server to open. */
export const PROJECT_PARAMETER = 'project';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The address asks for its project once per page load: a later login, after a logout, does not open it again. */
let requested = false;

export class OnUserLoginSucceededProjectRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: `Opens the project that the address names in "?${PROJECT_PARAMETER}=" when the person logs in, in a system that runs at the server.`,
    arguments: [
      {
        listen: [LOGIN_SUCCEEDED],
        valued: false,
        description: 'Somebody logged in, now or by the access token that the page still had.',
        type: 'str',
      },
    ],
  };

  constructor(_event: AppEvent) {}

  /**
   * Asks to connect to the project the address names, by its GlobalId, as if the person had chosen it from the list of the server.
   *
   * Raises:
   *   Error: the parameter is not a GlobalId (a UUID).
   */
  run(): void {
    if (!Runtime.isServer() || requested) return;
    const project = new URLSearchParams(window.location.search).get(PROJECT_PARAMETER);
    if (project === null) return;
    requested = true;
    if (!UUID.test(project)) throw new Error(`The address names "${project}" at "?${PROJECT_PARAMETER}=", which is not the GlobalId of a project.`);
    eventBus.publish('presentation.container.connect.requested', SOURCE, { container: `urn:uuid:${project.toLowerCase()}` });
  }
}
