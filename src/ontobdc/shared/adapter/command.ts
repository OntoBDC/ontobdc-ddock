import { containerKindForms } from '@/ontobdc/shared/adapter/container-kind';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { rewriteCommand } from '@/ontobdc/shared/adapter/command-rewriter';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import { RemoteCommandQueue, type RemoteCommand } from '@/ontobdc/shared/adapter/remote-command-queue';
import type {
  PythonCommandResult,
  PythonCommandUtterancesResult,
  PythonFeatureDevice,
  PythonFeatureEnvironment,
  PythonFeatureMessageResult,
  PythonMount,
  PythonPackageVersionsResult,
} from '@/ontobdc/shared/domain/model/python-command';

/**
 * Run one CLI command in the runtime and wait for its correlated reply. The queue knows the command
 * by `requestId`, which is the one of the request that asked for it when there is one. The addons named
 * by `override.command` may rewrite the command here, the one place every command passes through, or answer it
 * themselves, in which case the runtime does not run it.
 */
export async function runPythonCommand(source: string, argv: string[], mount: PythonMount, requestId: string = crypto.randomUUID()): Promise<PythonCommandResult> {
  // A command an addon runs at a server never reaches the queue of the runtime: the queue shows it from here, and only it,
  // under the command the addon takes (the one the addons before it left), since that is the one that runs.
  const queued: { remote?: RemoteCommand } = {};
  let command;
  try {
    command = await rewriteCommand({ argv, mount }, (current) => {
      queued.remote = RemoteCommandQueue.getInstance().begin(requestId, current.argv.join(' '));
    });
  } catch (error) {
    queued.remote?.end('failed', error instanceof Error ? error.message : String(error));
    throw error;
  }
  const remote = queued.remote;
  if (command.answer) {
    if (remote) {
      if (command.answer.code === 0) remote.end('done');
      else remote.end('failed', `Exit code ${command.answer.code}`);
    }
    return { requestId, ...command.answer };
  }
  if (remote) {
    remote.end('failed', 'No addon ran the command at the server.');
    throw new Error(`The command ${argv.join(' ')} is for the server, and no addon ran it there.`);
  }
  // Where the commands run at the server there is no Python in the browser to take it: a command that is not of a project of the server has nowhere to run.
  if (Runtime.isServer()) {
    throw new Error(`The command ${argv.join(' ')} has nowhere to run: this application runs its commands at the server, in a project of it, and none is open.`);
  }
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeCompleted();
      unsubscribeFailed();
    };
    const unsubscribeCompleted = eventBus.subscribe('presentation.python.command.completed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      resolve(event.payload);
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.python.command.failed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      reject(new Error(event.payload.message));
    });
    eventBus.publish('presentation.python.command.requested', source, { requestId, argv: command.argv, mount: command.mount });
  });
}

/** Look up a feature's first message and wait for its correlated reply. */
export function runFeatureMessageQuery(
  source: string,
  identifier: string,
  device: PythonFeatureDevice,
  environment: PythonFeatureEnvironment,
  language: string,
  parameters?: Record<string, string>,
): Promise<PythonFeatureMessageResult> {
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeCompleted();
      unsubscribeFailed();
    };
    const unsubscribeCompleted = eventBus.subscribe('presentation.brasidatacenter.message.completed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      resolve(event.payload);
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.brasidatacenter.message.failed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      reject(new Error(event.payload.message));
    });
    // What the application calls a container, with its articles, is the brand's, so every message may write it.
    eventBus.publish('presentation.brasidatacenter.message.requested', source, {
      requestId, identifier, device, environment, language, parameters: { ...containerKindForms(language), ...parameters },
    });
  });
}

/** Look up the ways of asking for the commands, in the usage ontology, and wait for its correlated reply. */
export function runCommandUtterancesQuery(source: string, language: string): Promise<PythonCommandUtterancesResult> {
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeCompleted();
      unsubscribeFailed();
    };
    const unsubscribeCompleted = eventBus.subscribe('presentation.brasidatacenter.utterances.completed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      resolve(event.payload);
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.brasidatacenter.utterances.failed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      reject(new Error(event.payload.message));
    });
    eventBus.publish('presentation.brasidatacenter.utterances.requested', source, { requestId, language });
  });
}

/** Resolves once the Python runtime is ready; rejects if it fails to start. */
export function waitForPythonReady(): Promise<void> {
  let currentlyReady = false;
  const unsubscribeReported = eventBus.subscribe('presentation.python.state.reported', ({ payload }) => {
    currentlyReady = Boolean(payload?.ready);
  });
  eventBus.publish('presentation.python.state.requested', 'wait-for-python-ready');
  unsubscribeReported();
  if (currentlyReady) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeReady();
      unsubscribeFailed();
    };
    const unsubscribeReady = eventBus.subscribe('presentation.python.ready', () => {
      stop();
      resolve();
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.python.failed', ({ payload }) => {
      stop();
      reject(new Error(payload?.message ?? 'The Python runtime failed to start.'));
    });
  });
}

/** Ask the runtime which versions of the packages are installed in it, and wait for its correlated reply. */
export function runPackageVersionsQuery(source: string, packages: string[]): Promise<PythonPackageVersionsResult> {
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeCompleted();
      unsubscribeFailed();
    };
    const unsubscribeCompleted = eventBus.subscribe('presentation.python.packages.completed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      resolve(event.payload);
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.python.packages.failed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      reject(new Error(event.payload.message));
    });
    eventBus.publish('presentation.python.packages.requested', source, { requestId, packages });
  });
}

/** Ask the runtime for the ontology index, or to run SPARQL, and wait for the JSON it answers. */
export function runGraphQuery(source: string, mount: PythonMount, operation: 'index' | 'sparql', sparql?: string): Promise<unknown> {
  const requestId = crypto.randomUUID();
  return waitForPythonReady().then(() => new Promise((resolve, reject) => {
    const stop = (): void => {
      unsubscribeCompleted();
      unsubscribeFailed();
    };
    const unsubscribeCompleted = eventBus.subscribe('presentation.python.graph.completed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      try {
        resolve(JSON.parse(event.payload.json) as unknown);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
    const unsubscribeFailed = eventBus.subscribe('presentation.python.graph.failed', (event) => {
      if (event.payload?.requestId !== requestId) return;
      stop();
      reject(new Error(event.payload.message));
    });
    eventBus.publish('presentation.python.graph.requested', source, { requestId, mount, operation, ...(sparql ? { sparql } : {}) });
  }));
}
