import { eventBus } from '@/ontobdc/shared/adapter/event-bus';

/**
 * Tells when the assistant is working on a message of the person: from the first `presentation.assistant.thinking.started` to
 * the last `presentation.assistant.thinking.finished` of the ones that started. What was started is counted by its id, and a
 * `finished` of an id that did not start is nothing. `onChange` hears each time the assistant begins to work and each time it
 * stops. Returns how to stop listening.
 */
export function watchAssistantWork(onChange: (working: boolean) => void): () => void {
  const working = new Map<string, number>();
  const tell = (before: boolean): void => {
    if (before !== working.size > 0) onChange(working.size > 0);
  };
  const unsubscribe = [
    eventBus.subscribe('presentation.assistant.thinking.started', ({ payload }) => {
      if (!payload) return;
      const before = working.size > 0;
      working.set(payload.id, (working.get(payload.id) ?? 0) + 1);
      tell(before);
    }),
    eventBus.subscribe('presentation.assistant.thinking.finished', ({ payload }) => {
      const count = payload ? working.get(payload.id) : undefined;
      if (!payload || count === undefined) return;
      const before = working.size > 0;
      if (count > 1) working.set(payload.id, count - 1);
      else working.delete(payload.id);
      tell(before);
    }),
  ];
  return () => unsubscribe.forEach((stop) => stop());
}
