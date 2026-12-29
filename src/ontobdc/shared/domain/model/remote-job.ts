/** The status of the run of a job, by the name the job ontology gives it. */
export type RemoteJobStatus =
  'Pending' | 'Queued' | 'Executing' | 'Held' | 'Suspended' | 'Unknown' | 'Completed' | 'Error' | 'Aborted' | 'Archived';

/** A job of a container of a server, as `ontobdc job --list` tells it. */
export type RemoteJob = {
  id: string;
  title: string | null;
  status: RemoteJobStatus;
  procedure: string | null;
  /** Milliseconds since the epoch; null when the job does not say. */
  createdAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  /** Why its run failed; null when it did not say. */
  error: string | null;
};

/** The jobs of a container: the ones that have not finished and the ones that have. */
export type RemoteJobsSnapshot = {
  active: RemoteJob[];
  finished: RemoteJob[];
};
