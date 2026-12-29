/** One entry of the mounted folder, by its path relative to the mount. */
export type FolderEntry = {
  kind: 'file' | 'dir';
  mtime: number;
  size: number;
  /** Size and time are what the crate of the container says, not what the disk was asked: the file is not read until a command needs it. */
  stub?: boolean;
};

/** The mounted folder's entries, by path relative to the mount (`a/b.txt`). */
export type FolderListing = Map<string, FolderEntry>;

/**
 * What a command changed in the mounted folder, to apply to the folder on
 * disk in this order: `remove`, `createDirs`, `writeFiles` (removing first
 * lets an entry that turned from a file into a directory, or back, be recreated).
 */
export type SyncPlan = {
  /** Directories the command created, parents first. */
  createDirs: string[];
  /** Files the command created or changed. */
  writeFiles: string[];
  /** Entries the command removed, children first. */
  remove: string[];
};

const depth = (path: string): number => path.split('/').length;

/**
 * Compares the mounted folder as it was when it was mounted with how the
 * command left it. Only what the command did is carried back to disk: what
 * it created or changed, and what it removed among the entries that were
 * there at mount time. Anything that appeared on disk while the command ran
 * (written by the app or by the user) is in neither listing, so it is left
 * alone — unlike Pyodide's `syncfs()`, which mirrors the mount and deletes it.
 */
export function planSync(atMount: FolderListing, afterCommand: FolderListing): SyncPlan {
  const createDirs: string[] = [];
  const writeFiles: string[] = [];
  const remove: string[] = [];

  for (const [path, entry] of afterCommand) {
    const before = atMount.get(path);
    if (entry.kind === 'dir') {
      if (before?.kind !== 'dir') createDirs.push(path);
    } else if (before?.kind !== 'file' || before.mtime !== entry.mtime || before.size !== entry.size) {
      writeFiles.push(path);
    }
  }
  for (const [path, entry] of atMount) {
    if (afterCommand.get(path)?.kind !== entry.kind) remove.push(path);
  }

  createDirs.sort((a, b) => depth(a) - depth(b));
  remove.sort((a, b) => depth(b) - depth(a));
  return { createDirs, writeFiles, remove };
}

/** What differs on disk from how it was last seen, to carry into the copy in this order: `remove`, `createDirs`, `load`. */
export type PullPlan = {
  /** Entries gone from disk (or turned into another kind), children first. */
  remove: string[];
  /** Directories new on disk, parents first. */
  createDirs: string[];
  /** Files new on disk or changed there. */
  load: string[];
};

/**
 * Compares the folder on disk as it was last seen with how it is now. Only what changed on disk is in the
 * plan: what the runtime holds that disk never had is in neither listing, so it is left alone.
 */
export function planPull(seen: FolderListing, found: FolderListing): PullPlan {
  const remove: string[] = [];
  const createDirs: string[] = [];
  const load: string[] = [];

  for (const [path, entry] of seen) {
    if (found.get(path)?.kind !== entry.kind) remove.push(path);
  }
  for (const [path, entry] of found) {
    const before = seen.get(path);
    if (entry.kind === 'dir') {
      if (before?.kind !== 'dir') createDirs.push(path);
    } else if (entry.stub && before?.kind === 'file') {
      // What the crate says is not a reason to read the file again, and says nothing of a change on disk.
      continue;
    } else if (before?.kind !== 'file' || before.stub || before.mtime !== entry.mtime || before.size !== entry.size) {
      load.push(path);
    }
  }

  createDirs.sort((a, b) => depth(a) - depth(b));
  remove.sort((a, b) => depth(b) - depth(a));
  return { remove, createDirs, load };
}

const READ_ONLY_FLAGS = new Set<string>(['--help', '--inspect', '--list', '--tree', '--version', '-h', '-v']);
/** The component that holds the container (`ontobdc container`). */
const CONTAINER_COMPONENTS = new Set<string>(['container']);
const MUTATING_FLAGS = new Set<string>(['--attach', '--create', '--dataset', '--delete', '--move', '--reconcile', '--refresh', '--update']);

/**
 * Read-only commands do not need a filesystem diff or write-back after they run. A command that
 * names an entity is one of them unless it says it writes: `--dataset` makes the dataset of the entity.
 */
export function commandWritesToMount(argv: string[]): boolean {
  if (argv.some((argument) => MUTATING_FLAGS.has(argument))) return true;
  if (CONTAINER_COMPONENTS.has(argv[1]) && argv.includes('--entity')) return false;
  return !argv.some((argument) => READ_ONLY_FLAGS.has(argument));
}

/** The commands that run with no container open: the ones that read nothing of a container. By the component (none for `ontobdc --help`) and the flag that says what they do. */
const WITHOUT_CONTAINER: Array<{ component?: string; flags: string[] }> = [
  { flags: ['--help', '-h', '--version', '-v'] },
  { component: 'container', flags: ['--list', '-l'] },
  { component: 'storage', flags: ['--inspect'] },
  { component: 'job', flags: ['--list', '-l'] },
  { component: 'context', flags: ['--describe', '--entity', '--term'] },
];

/**
 * Whether the command needs a container to run in. Only the ones listed as running with none do not: a command that is
 * not there is told so before it runs, in the words of the interface, and not left to fail by itself in an empty directory.
 * `ontobdc container --entity <type> --list` lists the entities of a container, so it is not `ontobdc container --list`.
 * `ontobdc context --entity` and `ontobdc context --term` read the dictionary of the ontologies, which is not in a container,
 * and they do not take `--container`. `ontobdc context --container` does, and needs one.
 */
export function commandNeedsContainer(argv: string[]): boolean {
  // The dictionary of the ontologies (`context --entity`, `context --term`, `context --describe`) is not in a container, though it may name an entity.
  if (argv[1] === 'context' && (argv.includes('--entity') || argv.includes('--term') || argv.includes('--describe'))) return false;
  if (argv.includes('--entity')) return true;
  return !WITHOUT_CONTAINER.some(({ component, flags }) =>
    (component === undefined ? argv[1]?.startsWith('-') === true : argv[1] === component) && flags.some((flag) => argv.includes(flag)));
}

/**
 * A command that asks to look at the folder again, or moves what is in it, of whatever program the runtime runs: whatever changed on disk, and
 * every file it moves, must be in the copy it works on, which does not hold the files it did not read.
 */
export function commandForcesPull(argv: string[]): boolean {
  return argv.includes('--refresh') || argv.includes('--move');
}
