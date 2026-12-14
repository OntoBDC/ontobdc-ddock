import type { PythonCommandResult, PythonMount } from '@/ontobdc/shared/domain/model/python-command';

/** A command as it will run: the arguments (the first is the program) and the folder it is mounted on. */
export type RewrittenCommand = {
  argv: string[];
  mount: PythonMount;
  /** What an addon answered the command with itself: the runtime does not run it, and no rewriter after that one sees it. */
  answer?: Omit<PythonCommandResult, 'requestId'>;
};

/** A Python package the runtime holds, by the name it is installed under. */
export type CommandPackage = { name: string; label: string };

/** What an addon's `plugin/command` module exports to change the commands before they run. */
export type CommandRewriter = {
  /** Changes the command, or answers it (`answer`); it may take its time, as an addon may have to ask a server. */
  rewrite(command: RewrittenCommand): RewrittenCommand | Promise<RewrittenCommand>;
  /**
   * Whether the addon runs the command at a server, when it rewrites it. Such a command does not go through the runtime, so
   * it is not in its queue: the queue shows it from this answer, and only for these commands.
   */
  remote?(command: RewrittenCommand): boolean;
  /** The programs the addon runs, besides `ontobdc`, that a person may type too. */
  programs?: string[];
  /** The packages the addon runs on, shown with the others in the about menu. */
  packages?: CommandPackage[];
  /**
   * Whether the programs the addon runs list the kinds of things its commands are asked for by name (`ontobdc context --kind --inspect`: a
   * door, a fire door), which the assistant reads to understand a message that names one. `ontobdc` itself does not list them: an
   * application with no addon that does has no way of asking for a kind.
   */
  kinds?: boolean;
};
