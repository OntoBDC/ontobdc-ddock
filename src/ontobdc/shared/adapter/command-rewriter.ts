import { Config } from '@/ontobdc/shared/adapter/config';
import type { CommandPackage, CommandRewriter, RewrittenCommand } from '@/ontobdc/shared/domain/model/command-rewriter';

/** The command rewriters of the addons. */
const modules = import.meta.glob<CommandRewriter>('@/addon/*/ddock/plugin/command/*.ts', { eager: true });

/** The rewriters of the addons named by `override.command`, in that order. */
function rewriters(): CommandRewriter[] {
  return Config.commandAddons().flatMap((addon) =>
    Object.entries(modules)
      .filter(([path]) => path.includes(`/addon/${addon}/ddock/plugin/command/`))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, module]) => module),
  );
}

/** The flags that ask a container (or a project) to be refreshed, checked or attached (the attach refreshes it), and the components they are of. */
const CONFIG_FLAGS = ['--refresh', '--health', '--attach'];
const CONFIG_COMPONENTS = ['container', 'project'];

/**
 * The command, given the config of the application when it refreshes, checks or attaches a container: its constraint is what
 * the refresh replicates into the container, and what the check compares the container with. A command that was given
 * a `--config` already keeps it.
 */
function withConfig(command: RewrittenCommand): RewrittenCommand {
  const { argv } = command;
  if (!CONFIG_COMPONENTS.includes(argv[1] ?? '') || !CONFIG_FLAGS.some((flag) => argv.includes(flag)) || argv.includes('--config')) return command;
  return { ...command, argv: [...argv, '--config', Config.containerBody()] };
}

/**
 * The command after every rewriter of the config changed it, and given the config of the application; the same command
 * when neither applies. A command an addon answered is left as it answered it: no other rewriter follows. `onRemote` is told,
 * before the first addon that runs the command at a server takes it, the command as it is then: that is the command the queue
 * shows, which is not the one that was asked for when an addon before it moved the command. The config is given to the command
 * after that, and before that addon takes it, so that the server gets it as well: a container of the server is refreshed with
 * the constraint and the machine packages of the application, as a container of this computer is.
 */
export async function rewriteCommand(command: RewrittenCommand, onRemote: (current: RewrittenCommand) => void): Promise<RewrittenCommand> {
  let current = command;
  let told = false;
  for (const rewriter of rewriters()) {
    if (!told && rewriter.remote?.(current) === true) {
      onRemote(current);
      told = true;
      current = withConfig(current);
    }
    current = await rewriter.rewrite(current);
    if (current.answer) return current;
  }
  return withConfig(current);
}

/** The programs a command may start with: `ontobdc`, and the ones the rewriters run. */
export function commandPrograms(): string[] {
  return ['ontobdc', ...rewriters().flatMap((rewriter) => rewriter.programs ?? [])];
}

/** The packages the rewriters run on, besides the ones of the core. */
export function commandPackages(): CommandPackage[] {
  return rewriters().flatMap((rewriter) => rewriter.packages ?? []);
}

/** Whether the commands of the application list the kinds of things (`ontobdc context --kind --inspect`): a rewriter says its program does. */
export function commandKinds(): boolean {
  return rewriters().some((rewriter) => rewriter.kinds === true);
}
