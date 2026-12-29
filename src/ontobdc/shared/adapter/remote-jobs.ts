import { Config } from '@/ontobdc/shared/adapter/config';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { RemoteContainerRepository } from '@/ontobdc/shared/adapter/remote-container-repository';
import type { RemoteJob, RemoteJobStatus, RemoteJobsSnapshot } from '@/ontobdc/shared/domain/model/remote-job';

/** The folder the dDock keeps what a container of the server brings, which is named after its GlobalId. */
const REMOTE_FOLDER = /^remote-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

const STATUSES: ReadonlySet<string> = new Set<RemoteJobStatus>(
  ['Pending', 'Queued', 'Executing', 'Held', 'Suspended', 'Unknown', 'Completed', 'Error', 'Aborted', 'Archived'],
);

/** Whether the open container is one of a server: what the jobs tab is shown for. */
export const isRemoteContainerOpen = (): boolean => ContainerRepository.getInstance().get()?.origin === 'remote';

/**
 * The GlobalId the server knows the open container by; null when the open container is not of a server, or none is open.
 *
 * Raises:
 *   Error: the container is of a server and its folder does not name it.
 */
export function openRemoteContainerId(): string | null {
  const container = ContainerRepository.getInstance().get();
  if (container?.origin !== 'remote') return null;
  const id = REMOTE_FOLDER.exec(container.folder?.name ?? '')?.[1];
  if (!id) throw new Error(`The folder of the container "${container.name}" does not name a container of the server.`);
  return id;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string | null => value === null || typeof value === 'string';

function timeOf(value: unknown): number | null {
  if (value === null) return null;
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) throw new Error(`The server answered a job with a time that is not one: ${JSON.stringify(value)}.`);
  return time;
}

function jobOf(value: unknown): RemoteJob {
  if (!isRecord(value)
    || typeof value.id !== 'string' || !isText(value.title) || !isText(value.procedure) || !isText(value.error)
    || typeof value.status !== 'string' || !STATUSES.has(value.status)) {
    throw new Error(`The server answered a job without its id, title, procedure, error and a known status: ${JSON.stringify(value)}.`);
  }
  return {
    id: value.id,
    title: value.title,
    status: value.status as RemoteJobStatus,
    procedure: value.procedure,
    createdAt: timeOf(value.creation_time),
    startedAt: timeOf(value.start_time),
    endedAt: timeOf(value.end_time),
    error: value.error,
  };
}

/** Asks the server (`GET /jobs/<GlobalId>`) for the jobs of the container. */
export async function findRemoteJobs(containerId: string): Promise<RemoteJobsSnapshot> {
  const url = new URL(Config.url('server.url'));
  url.pathname = `/jobs/${containerId}`;
  const answer = await new RemoteContainerRepository().find(url);
  if (!isRecord(answer) || !Array.isArray(answer.active) || !Array.isArray(answer.finished)) {
    throw new Error(`The server did not answer ${url.pathname} with the active and the finished jobs.`);
  }
  return { active: answer.active.map(jobOf), finished: answer.finished.map(jobOf) };
}
