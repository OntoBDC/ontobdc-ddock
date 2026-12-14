import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { PythonLoadStage, PythonState } from '@/ontobdc/shared/domain/model/python-state';
import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/** The message that says what the runtime is doing at a step of its loading. */
export function pythonStageKey(stage: PythonLoadStage): MessageKey {
  return `python.stage.${stage}`;
}

/**
 * Tells what the Python runtime is at, now and at every change: ready, loading at one of its steps, or neither. A panel
 * mounted while the runtime loads is told the step it is at, as one that was there from the start. Returns how to stop.
 */
export function watchPython(source: string, onChange: (state: PythonState) => void): () => void {
  const unsubscribe = [
    eventBus.subscribe('presentation.python.state.reported', ({ payload }) => {
      if (payload) onChange(payload);
    }),
    eventBus.subscribe('presentation.python.loading', () => onChange({ ready: false, stage: 'runtime' })),
    eventBus.subscribe('presentation.python.progress', ({ payload }) => {
      if (payload) onChange({ ready: false, stage: payload.stage });
    }),
    eventBus.subscribe('presentation.python.ready', () => onChange({ ready: true })),
    eventBus.subscribe('presentation.python.failed', () => onChange({ ready: false })),
    eventBus.subscribe('presentation.python.disconnected', () => onChange({ ready: false })),
  ];
  eventBus.publish('presentation.python.state.requested', source);
  return () => unsubscribe.forEach((stop) => stop());
}
