import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { RemoteContainerRepository } from '@/ontobdc/shared/adapter/remote-container-repository';

const SOURCE = 'server-runtime';

/** The assistant of the browser matches a message with the ways of asking for the commands; at the server, the server understands it. */
const UTTERANCES_NOT_READ = 'The ways of asking for the commands are not read in the browser when the application runs at the server: the server understands the messages.';

/** The URL of a route of the server that is not of a project: `/messages`, `/versions`. */
function routeUrl(route: string): URL {
  const url = new URL(Config.url('server.url'));
  url.pathname = `/${route}`;
  return url;
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The runtime of an application whose commands run at the server (`override.runtime` is `server`). The server is the runtime, so it
 * is ready as soon as the page is, and what the Python of the browser answers of itself (the messages of the ontology, the versions
 * of the packages) is asked of the server, with the same events. The commands are not answered here: the addon that runs them at
 * the server answers them, and `runPythonCommand` says so when none did.
 */
export function initServerRuntime(): () => void {
  const repository = new RemoteContainerRepository();
  const unsubscribe = [
    eventBus.subscribe('presentation.python.state.requested', () => {
      eventBus.publish('presentation.python.state.reported', SOURCE, { ready: true });
    }),
    eventBus.subscribe('presentation.main.layout.loaded', () => {
      eventBus.publish('presentation.python.ready', SOURCE, {});
    }),
    eventBus.subscribe('presentation.brasidatacenter.message.requested', ({ payload }) => {
      if (!payload) return;
      const { requestId, identifier, device, environment, language, parameters } = payload;
      repository.featureMessages(routeUrl('messages'), { identifier, device, environment, language, parameters: parameters ?? {} }).then(
        (messages) => eventBus.publish('presentation.brasidatacenter.message.completed', SOURCE, { requestId, messages }),
        (error: unknown) => eventBus.publish('presentation.brasidatacenter.message.failed', SOURCE, { requestId, message: reasonOf(error) }),
      );
    }),
    eventBus.subscribe('presentation.brasidatacenter.utterances.requested', ({ payload }) => {
      if (!payload) return;
      eventBus.publish('presentation.brasidatacenter.utterances.failed', SOURCE, { requestId: payload.requestId, message: UTTERANCES_NOT_READ });
    }),
    eventBus.subscribe('presentation.python.packages.requested', ({ payload }) => {
      if (!payload) return;
      const { requestId, packages } = payload;
      const url = routeUrl('versions');
      packages.forEach((name) => url.searchParams.append('package', name));
      repository.packageVersions(url).then(
        (versions) => eventBus.publish('presentation.python.packages.completed', SOURCE, { requestId, versions }),
        (error: unknown) => eventBus.publish('presentation.python.packages.failed', SOURCE, { requestId, message: reasonOf(error) }),
      );
    }),
  ];

  return () => {
    unsubscribe.forEach((dispose) => dispose());
    eventBus.publish('presentation.python.disconnected', SOURCE);
  };
}
