import { translate } from '@/ontobdc/shared/plugin/i18n';
import { runPythonCommand, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { parentDirectoryOf } from '@/ontobdc/shared/adapter/container-source';
import { commandNeedsContainer } from '@/ontobdc/shared/adapter/python-sync';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';
import type { CommandExecutionResult, Json } from '@/ontobdc/shared/domain/model/command-execution';
import type { PythonMount } from '@/ontobdc/shared/domain/model/python-command';
import { CommandExecutionAdapter } from '@/ontobdc/shared/domain/port/command-execution';

const JSON_FLAG = '--json';

/** Where a command that needs no container runs when none is open. */
const NO_CONTAINER_DIRECTORY = '/tmp/no-container';

/** The output of the CLI as JSON when it is, as the text it printed when it is not; empty output is null. */
const jsonOf = (text: string): Json => {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Json;
  } catch {
    return trimmed;
  }
};

/**
 * The mount of the open container: the workspace root when it was opened from it, otherwise the container folder.
 * Either way the command runs in the container folder, as in a terminal, so it is run as it was written.
 */
function mountOf(opened: ContainerOpened | null): PythonMount | undefined {
  if (opened?.root && opened.location) return { path: parentDirectoryOf(opened.location), handle: opened.root, cwd: opened.location };
  if (opened?.folder) return { path: `/storage/${opened.folder.name}`, handle: opened.folder };
  return undefined;
}

/** Runs ontobdc commands in the Python runtime of the browser (Pyodide), in the opened container. */
export class PyodideCommandExecutionAdapter extends CommandExecutionAdapter {
  async execute(requestId: string, command: string, argv: string[], container?: 'none'): Promise<CommandExecutionResult> {
    const opened = ContainerRepository.getInstance().get();
    const mounted = mountOf(opened);
    // With no container open, only a command that needs none (`ontobdc container --list`, `ontobdc --help`) runs, in an empty directory
    // that is gone when it ends. Any other is refused, in the words of the interface: it would fail in there with a code and nothing else.
    if (!mounted && container !== 'none' && commandNeedsContainer(argv)) throw new Error(translate('command.noContainer'));

    await waitForPythonReady();
    const mount = mounted ?? { path: NO_CONTAINER_DIRECTORY };
    const run = await runPythonCommand('run', [...argv, JSON_FLAG], mount, requestId || undefined);
    const stderr = jsonOf(run.stderr);
    return {
      requestId,
      // A run worked when the CLI exited with 0 and wrote nothing to stderr.
      success: run.code === 0 && stderr === null,
      code: run.code,
      stdin: command,
      stdout: jsonOf(run.stdout),
      stderr,
    };
  }
}
