/** The steps of loading the Python runtime, in the order it goes through them: the runtime itself, the packages of Pyodide, the packages of the project. */
export type PythonLoadStage = 'runtime' | 'packages' | 'wheels';

/** What the Python runtime is at: ready, or loading (`stage` says the step it is at), or neither: it did not start, failed or was stopped. */
export type PythonState = { ready: boolean; stage?: PythonLoadStage };
