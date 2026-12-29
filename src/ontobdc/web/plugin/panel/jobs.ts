import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { findRemoteJobs, isRemoteContainerOpen, openRemoteContainerId } from '@/ontobdc/shared/adapter/remote-jobs';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { RemoteJob, RemoteJobStatus, RemoteJobsSnapshot } from '@/ontobdc/shared/domain/model/remote-job';
import { getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

/** How a status is called, and which of the looks of a row of the queue it has. */
const STATUSES: Record<RemoteJobStatus, { label: MessageKey; look: 'queued' | 'running' | 'done' | 'failed' }> = {
  Pending: { label: 'jobs.status.pending', look: 'queued' },
  Queued: { label: 'jobs.status.queued', look: 'queued' },
  Executing: { label: 'jobs.status.executing', look: 'running' },
  Held: { label: 'jobs.status.held', look: 'queued' },
  Suspended: { label: 'jobs.status.suspended', look: 'queued' },
  Unknown: { label: 'jobs.status.unknown', look: 'queued' },
  Completed: { label: 'jobs.status.completed', look: 'done' },
  Error: { label: 'jobs.status.error', look: 'failed' },
  Aborted: { label: 'jobs.status.aborted', look: 'failed' },
  Archived: { label: 'jobs.status.archived', look: 'done' },
};
/** How long after an answer the server is asked again, with a job running and with none. */
const BUSY_DELAY = 5_000;
const IDLE_DELAY = 15_000;

// The plugin keeps listening after Dockview disposes the mounted panel.
let reopenScheduled = false;
let pluginDisposed = false;
const unsubscribeReopening = eventBus.subscribe('presentation.main.panel.closed', ({ payload }) => {
  if (payload?.id !== 'jobs' || reopenScheduled) return;
  reopenScheduled = true;
  // Reopen after Dockview finishes removing the old tab, only for a container of a server: with any other, it is closed for good.
  queueMicrotask(() => {
    reopenScheduled = false;
    if (pluginDisposed || !isRemoteContainerOpen()) return;
    eventBus.publish('presentation.main.panel.open.requested', 'jobs', {
      container: 'bottom',
      id: 'jobs',
      component: 'jobs',
      title: translate('jobs.tab'),
    });
  });
});

if (import.meta.hot) import.meta.hot.dispose(() => {
  pluginDisposed = true;
  unsubscribeReopening();
});

/**
 * The jobs tab: the jobs of the open container (`ontobdc job`), the ones that have not finished and the ones that have. It asks the
 * server again and again, more often while one runs, and only while the tab is on the screen.
 */
export default function makeJobs(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content command-queue-panel';
  const output = document.createElement('div');
  output.className = 'command-queue-output';
  root.appendChild(output);

  let containerId: string | null = null;
  let snapshot: RemoteJobsSnapshot | null = null;
  let failure = '';
  let asking = false;
  let askAt = 0;
  let disposed = false;

  const render = (): void => {
    output.replaceChildren();
    if (failure) {
      output.appendChild(line('command-queue-row failed', failure));
      return;
    }
    if (!snapshot) return;
    if (snapshot.active.length === 0 && snapshot.finished.length === 0) {
      output.appendChild(line('command-queue-empty', translate('jobs.empty')));
      return;
    }
    const sections: Array<[MessageKey, RemoteJob[]]> = [['jobs.active', snapshot.active], ['jobs.finished', snapshot.finished]];
    for (const [title, jobs] of sections) {
      if (jobs.length === 0) continue;
      output.appendChild(line('command-queue-section', translate(title)));
      for (const job of jobs) output.appendChild(jobRow(job));
    }
  };

  const fail = (error: unknown): void => {
    snapshot = null;
    failure = error instanceof Error ? error.message : String(error);
  };

  const ask = async (id: string): Promise<void> => {
    asking = true;
    try {
      const answer = await findRemoteJobs(id);
      // The container may have changed while the server answered.
      if (disposed || id !== containerId) return;
      snapshot = answer;
      failure = '';
    } catch (error) {
      if (disposed || id !== containerId) return;
      fail(error);
    } finally {
      asking = false;
    }
    askAt = Date.now() + (snapshot?.active.length ? BUSY_DELAY : IDLE_DELAY);
    render();
  };

  const tick = (): void => {
    // Dockview takes the element of a tab that is behind another off the page.
    if (document.hidden || !root.isConnected || !root.checkVisibility()) return;
    if (snapshot?.active.length) render();
    if (containerId && !asking && Date.now() >= askAt) void ask(containerId);
  };

  /** Starts over when another container is opened. */
  const follow = (): void => {
    let next: string | null;
    try {
      next = openRemoteContainerId();
    } catch (error) {
      containerId = null;
      fail(error);
      render();
      return;
    }
    if (next === containerId) return;
    containerId = next;
    snapshot = null;
    failure = '';
    askAt = 0;
    render();
    tick();
  };

  const unsubscribe = [
    eventBus.subscribe('presentation.container.local.opened', follow),
    eventBus.subscribe('presentation.container.remote.opened', follow),
    eventBus.subscribe('presentation.container.state.reported', follow),
    eventBus.subscribe('presentation.container.updated', follow),
    onLocaleChange(render),
  ];
  const intervalId: number = window.setInterval(tick, 1000);
  follow();

  return {
    element: root,
    mounted: tick,
    dispose: () => {
      disposed = true;
      unsubscribe.forEach((stop) => stop());
      window.clearInterval(intervalId);
      root.remove();
    },
  };
}

function line(className: string, text: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  return element;
}

/** When the job started, or was created if it has not, and how long it took, or has been running. */
function jobDetail(job: RemoteJob): string {
  const since = job.startedAt ?? job.createdAt;
  if (since === null) return '';
  const started = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'short', timeStyle: 'medium' }).format(since);
  const end = job.status === 'Executing' ? Date.now() : job.endedAt;
  return job.startedAt === null || end === null ? started : `${started} · ${Math.max(0, Math.floor((end - job.startedAt) / 1000))}s`;
}

function jobRow(job: RemoteJob): HTMLElement {
  const status = STATUSES[job.status];
  const row = line(`command-queue-row ${status.look}`, '');
  const label = job.title ?? job.procedure ?? job.id;
  const labelElement = line('queue-label', label);
  labelElement.title = job.procedure ?? label;
  row.append(line('queue-status', translate(status.label)), labelElement, line('queue-detail', jobDetail(job)));
  if (job.error) row.appendChild(line('queue-error', job.error));
  return row;
}
