import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventType } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

/**
 * A registrable listener: a class with a static METADATA. Each time one of the
 * events in METADATA's `listen` is published, it is built with that event and
 * its `run` is called.
 */
export type ListenerClass = {
  METADATA: ListenerMetadata;
  /** Whether the listener takes the event; what a fallback listener asks of the ones of a lower tier to know that none did. */
  accepts?(event: AppEvent): boolean | Promise<boolean>;
  new (event: AppEvent): { run(): void | Promise<void> };
};

type ListenerModule = Record<string, unknown>;
type ListenerImports = Record<string, () => Promise<ListenerModule>>;

/** Discover every <module>/plugin/listener file, and every addon's, without executing it yet. */
const listenerImports = import.meta.glob<ListenerModule>([
  '../../*/plugin/listener/*.ts',
  '!../../*/plugin/listener/*.d.ts',
  '@/addon/*/ddock/plugin/listener/*.ts',
  '!@/addon/*/ddock/plugin/listener/*.d.ts',
]);

const isRegistrable = (value: unknown): value is ListenerClass => {
  if (typeof value !== 'function') return false;
  const metadata: unknown = (value as unknown as { METADATA?: unknown }).METADATA;
  return typeof metadata === 'object' && metadata !== null
    && Array.isArray((metadata as { arguments?: unknown }).arguments);
};

/** A failing listener never stops the application: log it and publish the exception. */
const reportException = (message: string, error?: unknown): void => {
  console.error(message, ...(error === undefined ? [] : [error]));
  const reason = error instanceof Error ? error.message : error === undefined ? '' : String(error);
  eventBus.publish('presentation.exception.listener.raised', 'listener-loader', { message: reason ? `${message} ${reason}` : message });
};

/**
 * Scans the listener folders of all modules, picks the exported classes that
 * carry a METADATA, and subscribes each one to the events its `listen` names.
 * Files are read in ascending path order, independent of filesystem order.
 * A file that cannot be loaded, or a class without run(), is reported as an
 * exception and skipped; the others are still registered.
 */
export class ListenerLoader {
  constructor(private readonly imports: ListenerImports = listenerImports) {}

  /** Registers every listener found; the result unsubscribes them all. */
  async load(): Promise<() => void> {
    const listeners: ListenerClass[] = [];

    // Every file is requested at once, so the load takes one round trip instead of one per file; they are still registered in path order.
    const filePaths = Object.keys(this.imports).sort();
    const loaded = await Promise.allSettled(filePaths.map((filePath) => this.imports[filePath]()));

    for (const [index, filePath] of filePaths.entries()) {
      const result = loaded[index];
      if (result.status === 'rejected') {
        reportException(`Listener file ${filePath} could not be loaded.`, result.reason);
        continue;
      }
      const listenerModule = result.value;

      for (const exported of Object.values(listenerModule)) {
        if (!isRegistrable(exported)) continue;
        if (typeof exported.prototype.run !== 'function') {
          reportException(`Listener ${exported.METADATA.id} in ${filePath} must implement run().`);
          continue;
        }
        const fallback = exported.METADATA.fallback;
        if (fallback !== undefined && !(Number.isInteger(fallback) && fallback >= 1)) {
          reportException(`Listener ${exported.METADATA.id} in ${filePath} has the fallback tier ${String(fallback)}, which must be a whole number from 1.`);
          continue;
        }
        listeners.push(exported);
      }
    }

    const unsubscribe = listeners.flatMap((listener) => this.register(listener, listeners));
    return () => unsubscribe.forEach((dispose) => dispose());
  }

  private register(listener: ListenerClass, all: ListenerClass[]): Array<() => void> {
    return [...listenedEvents(listener)].map((name) =>
      // METADATA names are strings; the bus accepts a name that is not in the catalog.
      eventBus.subscribe(name as AppEventType, (event) => {
        Promise.resolve()
          .then(async () => {
            if (await this.lowerTierAccepts(listener, name, event, all)) return;
            // A fallback that says what it accepts runs only for what it accepts: what it does not take is left to the tier after it.
            if (listener.METADATA.fallback !== undefined && listener.accepts !== undefined && !(await listener.accepts(event))) return;
            return new listener(event).run();
          })
          .catch((error: unknown) => {
            reportException(`Listener ${listener.METADATA.id} failed on ${name}.`, error);
            // Who is waiting on the event can tell the person: the assistant says it could not answer a message.
            eventBus.publish('presentation.listener.failed', 'listener-loader', {
              listener: listener.METADATA.id,
              event: name,
              message: error instanceof Error ? error.message : String(error),
            });
          });
      }),
    );
  }

  /**
   * Whether some listener of the event of a lower tier than the fallback takes it, asking the tiers in order and stopping at the
   * first that does: what a tier asks is not asked when a tier before it has already taken the event. A listener that is not a fallback is tier 0.
   *
   * Raises:
   *   Error: a listener of a lower tier does not say what it accepts, so it is not known whether the fallback is to answer.
   */
  private async lowerTierAccepts(listener: ListenerClass, name: string, event: AppEvent, all: ListenerClass[]): Promise<boolean> {
    const tier = listener.METADATA.fallback ?? 0;
    for (let lower = 0; lower < tier; lower += 1) {
      const peers = all.filter((other) => (other.METADATA.fallback ?? 0) === lower && listenedEvents(other).has(name));
      const silent = peers.find((other) => typeof other.accepts !== 'function');
      if (silent) throw new Error(`The listener ${silent.METADATA.id} listens to ${name} and does not say what it accepts, with a static accepts(event).`);
      const answers = await Promise.all(peers.map((other) => other.accepts!(event)));
      if (answers.some(Boolean)) return true;
    }
    return false;
  }
}

const listenedEvents = (listener: ListenerClass): Set<string> =>
  new Set(listener.METADATA.arguments.flatMap((argument) => argument.listen));
