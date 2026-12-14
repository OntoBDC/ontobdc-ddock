import type {
  PythonCommandRequest,
  PythonCommandResult,
  PythonCommandUtterancesRequest,
  PythonCommandUtterancesResult,
  PythonFeatureMessageRequest,
  PythonFeatureMessageResult,
  PythonPackageVersionsRequest,
  PythonPackageVersionsResult,
} from './python-command';
import type { PythonLoadStage } from './python-state';

/** Internal transport messages. Application modules communicate through events. */
export type PythonWorkerRequest =
  | { type: 'start' }
  | ({ type: 'run' } & PythonCommandRequest)
  | ({ type: 'feature-message' } & PythonFeatureMessageRequest)
  | ({ type: 'command-utterances' } & PythonCommandUtterancesRequest)
  | ({ type: 'package-versions' } & PythonPackageVersionsRequest)
  /** The folder of the container may have changed on disk, by other means than a command: at `paths` (relative to the folder), or anywhere. */
  | { type: 'invalidate'; paths?: string[] };

export type PythonWorkerResponse =
  | { type: 'progress'; stage: PythonLoadStage }
  | { type: 'ready'; ontobdcVersion: string }
  | { type: 'failed'; message: string }
  | ({ type: 'result' } & PythonCommandResult)
  | ({ type: 'feature-message-result' } & PythonFeatureMessageResult)
  | ({ type: 'command-utterances-result' } & PythonCommandUtterancesResult)
  | ({ type: 'package-versions-result' } & PythonPackageVersionsResult)
  | { type: 'command-failed'; requestId: string; message: string };
