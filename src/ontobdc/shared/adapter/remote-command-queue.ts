import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CommandQueueItem, CommandQueueStatus } from '@/ontobdc/shared/domain/model/command-queue';

/** How many commands that are over the list keeps for whoever shows them, as the queue of the runtime does. */
const FINISHED_LIMIT = 50;

/** A command that runs at a server, which the one that asked for it ends. */
export type RemoteCommand = {
  /** Says how it ended: `done`, or `failed` with why. */
  end(status: Extract<CommandQueueStatus, 'done' | 'failed'>, detail?: string): void;
};

/**
 * What the commands that run at a server look like, for the queue to show: the ones running, which may be several at once
 * because they wait for no interpreter, and the ones already over. It tells whoever listens with
 * `presentation.remote.queue.changed`, and answers `presentation.remote.queue.requested`.
 */
export class RemoteCommandQueue {
  private static instance: RemoteCommandQueue | null = null;
  private readonly running = new Map<string, CommandQueueItem>();
  private readonly finished: CommandQueueItem[] = [];

  private constructor() {
    eventBus.subscribe('presentation.remote.queue.requested', () => this.publish());
  }

  static getInstance(): RemoteCommandQueue {
    RemoteCommandQueue.instance ??= new RemoteCommandQueue();
    return RemoteCommandQueue.instance;
  }

  /** The command started to run at the server. */
  begin(requestId: string, label: string): RemoteCommand {
    const item: CommandQueueItem = { requestId, label, status: 'running', startedAt: Date.now() };
    this.running.set(requestId, item);
    this.publish();
    return {
      end: (status, detail) => {
        if (this.running.get(requestId) !== item) throw new Error(`The remote command ${requestId} is not running.`);
        this.running.delete(requestId);
        item.status = status;
        item.detail = detail ?? (status === 'done' ? `${Math.max(0, Math.floor((Date.now() - (item.startedAt ?? Date.now())) / 1000))}s` : undefined);
        this.finished.push(item);
        if (this.finished.length > FINISHED_LIMIT) this.finished.shift();
        this.publish();
      },
    };
  }

  private publish(): void {
    eventBus.publish('presentation.remote.queue.changed', 'remote-command-queue', {
      running: [...this.running.values()].map((item) => ({ ...item })),
      finished: this.finished.map((item) => ({ ...item })),
    });
  }
}
