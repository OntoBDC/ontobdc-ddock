/** A directory mounted at its registered location in the worker filesystem. */
export type PythonMount = {
  path: string;
  /**
   * The directory the command runs in, when it is not `path`: a directory above it that exists
   * only in the runtime. What the command writes there is not on disk; what it writes in `path` is.
   */
  cwd?: string;
  handle?: FileSystemDirectoryHandle;
  /** Read-only fallback: metadata copied into memory under `path`, never written back. */
  files?: { path: string; data: ArrayBuffer }[];
  /** Read-only fallback: metadata copied into memory under `cwd`, never written back. */
  cwdFiles?: { path: string; data: ArrayBuffer }[];
};

export type PythonCommandRequest = {
  requestId: string;
  argv: string[];
  mount: PythonMount;
};

export type PythonCommandResult = {
  requestId: string;
  code: number;
  stdout: string;
  stderr: string;
};

/** A presentation device/environment pair, as the feature ontology names them. */
export type PythonFeatureDevice = 'Desktop' | 'Mobile';
export type PythonFeatureEnvironment = 'Browser' | 'NativeApp';

/**
 * Asks the ontology for the first message of the conversation `identifier`
 * triggers, for the given device, runtime environment and language. Needs
 * no container mount: it reads only brasidatacenter's own feature ontology.
 */
export type PythonFeatureMessageRequest = {
  requestId: string;
  identifier: string;
  device: PythonFeatureDevice;
  environment: PythonFeatureEnvironment;
  language: string;
  /** Placeholder values to fill the message template with (e.g. container name). */
  parameters?: Record<string, string>;
};

/**
 * Asks the usage ontology for the ways of asking for each interpretation of the commands of the CLI in `language`. Needs no container mount: it
 * reads only brasidatacenter's own usage ontology.
 */
export type PythonCommandUtterancesRequest = {
  requestId: string;
  language: string;
};

export type PythonCommandUtterancesResult = {
  requestId: string;
  utterances: { interpretation: string; label: string; commandId: string; commandLine: string; parameters: Record<string, string>; utterance: string }[];
  /** The ways of greeting, and the interpretations each offers in return, by their names. */
  greetings: { greeting: string; offers: string[]; utterance: string }[];
};

/** The functions of the tools of InfoBIM that the page may call in the runtime (`infobim.toolbox`): nothing else is run on a request. */
export const TOOL_OPERATIONS = ['tool_catalog', 'prepare_call', 'finish_call'] as const;
export type PythonToolOperation = (typeof TOOL_OPERATIONS)[number];

/** Asks `infobim.toolbox` for a function: it needs no container mount, it only reads the commands and checks a call. */
export type PythonToolRequest = {
  requestId: string;
  operation: PythonToolOperation;
  /** What the function is called with. */
  arguments: (string | number)[];
};

/** What the function answered: JSON text. */
export type PythonToolResult = { requestId: string; json: string };

/** An action a message offers, shown as a button: what the ontology says of it, and nothing the code decides. */
export type FeatureMessageOption = {
  label: string;
  /** The identifier of the icon. */
  icon: string;
  /** The identifier of the event published when the option is chosen. */
  event: string;
  initiallyEnabled: boolean;
  /** The identifiers of the events that enable it, and of the ones that disable it: the one that occurred last decides. */
  enabledAfter: string[];
  disabledAfter: string[];
};

export type FeatureMessage = {
  text: string;
  options: FeatureMessageOption[];
};

export type PythonFeatureMessageResult = {
  requestId: string;
  /** The messages of the conversation, in order; `null` when the event, or this device/environment/language, has none. */
  messages: FeatureMessage[] | null;
};

/**
 * Asks the runtime which version of each package is installed in it. Needs no
 * container mount: it asks the installer of the runtime (micropip) what it holds.
 */
export type PythonPackageVersionsRequest = {
  requestId: string;
  /** Names of the packages, as they are installed (`ontobdc`). */
  packages: string[];
};

export type PythonPackageVersionsResult = {
  requestId: string;
  /** The installed version of each package asked for; `null` for one that is not installed. */
  versions: Record<string, string | null>;
};

/** Asks the runtime for the ontology index of the open container, or to run a SPARQL SELECT against it. */
export type PythonGraphQueryRequest = {
  requestId: string;
  mount: PythonMount;
  operation: 'index' | 'sparql';
  sparql?: string;
};

/** What the graph query answered: JSON text of the index or of the rows. */
export type PythonGraphQueryResult = {
  requestId: string;
  json: string;
};
