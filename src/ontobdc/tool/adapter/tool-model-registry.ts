import type { ToolModel } from '@/ontobdc/tool/adapter/tool-model';

let registered: ToolModel | null = null;

/**
 * The language model the application answers with. Whoever loads one (the application, an addon) registers it; nothing here picks a
 * model: which one runs, and from where it is served, is the application's decision.
 */
export const ToolModels = {
  register(model: ToolModel): void {
    registered = model;
  },

  /**
   * Raises:
   *   Error: no model was registered.
   */
  current(): ToolModel {
    if (registered === null) throw new Error('No language model is registered for the tools: the application has to register one (ToolModels.register).');
    return registered;
  },

  /** Forgets the model; for whoever replaces it. */
  clear(): void {
    registered = null;
  },
};
