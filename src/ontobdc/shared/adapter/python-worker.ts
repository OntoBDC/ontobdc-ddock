/// <reference lib="webworker" />
import type { PyodideAPI } from 'pyodide';
import { MountSession, type RuntimeFs } from './python-mount';
import { commandForcesPull, commandWritesToMount } from './python-sync';
import { TOOL_OPERATIONS, type PythonCommandUtterancesResult } from '@/ontobdc/shared/domain/model/python-command';
import { GRAPH_QUERY_PYTHON } from '@/ontobdc/shared/adapter/graph-query-python';
import type { PythonWorkerRequest, PythonWorkerResponse } from '@/ontobdc/shared/domain/model/python-message';
import type { PythonLoadStage } from '@/ontobdc/shared/domain/model/python-state';

const pythonBase = new URL(`${import.meta.env.BASE_URL}python/`, self.location.origin).href;
let runtime: Promise<PyodideAPI> | null = null;
let queue: Promise<void> = Promise.resolve();

async function readFileList(file: string): Promise<string[]> {
  const url = `${pythonBase}${file}`;
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Unable to load ${file}: HTTP ${response.status}`);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Unable to load ${url}: expected JSON, received ${response.headers.get('content-type') ?? 'no content type'}. Restart the server after regenerating the Python runtime.`);
  }
  const files: unknown = await response.json();
  if (!Array.isArray(files) || !files.every((entry) => typeof entry === 'string')) {
    throw new Error(`${file} must contain a list of strings.`);
  }
  return files;
}

/** Where what the runtime reads of the addons is written: a folder for each addon, named as the addon is. */
const ADDONS_DIRECTORY = '/addons';
/** The file an addon that has Python code has, and the one an addon that has ways of asking for its commands has. */
const ADDON_CODE = 'ontobdc/__init__.py';
const ADDON_USAGE = 'ontology/usage/interpretation.ttl';
/** The folder of the ways of asking of each addon that has them. */
let addonUsageFolders: string[] = [];

/**
 * Writes the Python code of the addons and the ways of asking for their commands (`python/addons.json` lists their files) in the
 * runtime. It tells OntoBDC where the code is, through the environment variable it reads the addons from, so that a command that
 * runs a capability of an addon finds it, and keeps where the ways of asking are, for the assistant.
 */
async function installAddons(python: PyodideAPI): Promise<void> {
  const response = await fetch(`${pythonBase}addons.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Unable to load addons.json: HTTP ${response.status}`);
  const addons: unknown = await response.json();
  if (typeof addons !== 'object' || addons === null || Array.isArray(addons)) throw new Error('addons.json must map each addon to the list of its files.');
  const folders: string[] = [];
  const usageFolders: string[] = [];
  const reads: Array<Promise<void>> = [];
  for (const [name, files] of Object.entries(addons)) {
    if (!Array.isArray(files) || !files.every((file) => typeof file === 'string')) throw new Error(`addons.json: the files of ${name} must be a list of strings.`);
    // The files of an addon are many and small: they are asked for together, not one after the other.
    for (const file of files as string[]) {
      reads.push(fetch(`${pythonBase}addons/${name}/${file}`, { cache: 'no-store' }).then(async (source) => {
        if (!source.ok) throw new Error(`Unable to load the file ${file} of the addon ${name}: HTTP ${source.status}`);
        const path = `${ADDONS_DIRECTORY}/${name}/${file}`;
        python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
        python.FS.writeFile(path, new Uint8Array(await source.arrayBuffer()));
      }));
    }
    if (files.includes(ADDON_CODE)) folders.push(`${ADDONS_DIRECTORY}/${name}`);
    if (files.includes(ADDON_USAGE)) usageFolders.push(`${ADDONS_DIRECTORY}/${name}/ontology/usage`);
  }
  await Promise.all(reads);
  addonUsageFolders = usageFolders;
  if (folders.length === 0) return;
  python.globals.set('ADDON_FOLDERS', folders.join(':'));
  try {
    await python.runPythonAsync("import os\nos.environ['ONTOBDC_ADDON_PATH'] = ADDON_FOLDERS");
  } finally {
    python.globals.delete('ADDON_FOLDERS');
  }
}

/** Load only the vendored runtime and packages, without blocking the UI thread. */
async function startPython(): Promise<PyodideAPI> {
  const progress = (stage: PythonLoadStage): void => self.postMessage({ type: 'progress', stage } satisfies PythonWorkerResponse);
  progress('runtime');
  const { loadPyodide } = await import(/* @vite-ignore */ `${pythonBase}pyodide/pyodide.mjs`) as typeof import('pyodide');
  const python = await loadPyodide({ indexURL: `${pythonBase}pyodide/` });
  progress('packages');
  await python.loadPackage(await readFileList('packages.json'));

  progress('wheels');
  const wheelUrls = (await readFileList('wheels.json')).map((file) => `${pythonBase}wheels/${file}`);
  const wheels = python.toPy(wheelUrls);
  try {
    python.globals.set('WHEELS', wheels);
    await python.runPythonAsync('import micropip\nawait micropip.install(WHEELS, deps=False)');
  } finally {
    python.globals.delete('WHEELS');
    wheels.destroy();
  }

  await installAddons(python);

  const ontobdcVersion: unknown = await python.runPythonAsync('from importlib.metadata import version\nversion("ontobdc")');
  if (typeof ontobdcVersion !== 'string' || !ontobdcVersion.trim()) {
    throw new Error('The installed OntoBDC package has no version metadata.');
  }
  const message: PythonWorkerResponse = { type: 'ready', ontobdcVersion };
  self.postMessage(message);
  return python;
}

/** Capture each command separately, restoring interpreter state even on failure. */
const RUN_CLI = `
import os, sys, json, io, contextlib
previous_cwd, previous_argv = os.getcwd(), sys.argv
output, errors = io.StringIO(), io.StringIO()
exit_code = 0
try:
    os.chdir(CWD)
    sys.argv = list(ARGV)
    # The program is OntoBDC, or the Python package of an addon that runs its own: the CLI of a package is its \`cli\` module.
    program = sys.argv[0]
    if program == 'ontobdc':
        from ontobdc.cli import main
    else:
        if not program.isidentifier():
            raise ValueError(f'{program!r} is not the name of a program the runtime runs.')
        import importlib
        main = importlib.import_module(f'{program}.cli').main
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(errors):
        try:
            main()
        except SystemExit as result:
            exit_code = result.code if isinstance(result.code, int) else (0 if result.code is None else 1)
finally:
    os.chdir(previous_cwd)
    sys.argv = previous_argv
json.dumps({"code": exit_code, "stdout": output.getvalue(), "stderr": errors.getvalue()})
`;

/**
 * The commands that load most of what a command needs (the command modules, the graph library, the ontologies), run once
 * where nothing is kept, so that the first command of the person does not pay for loading them.
 */
const WARMUP_COMMANDS: string[][] = [
  ['ontobdc', 'container', '--list', '--json'],
  ['ontobdc', 'annotate', '--list', '--json'],
];
const WARMUP_DIRECTORY = '/tmp/warmup';

/** Runs the warm-up commands after the runtime starts, ahead of any command asked. What they answer is of no use, and what goes wrong in them is not told. */
async function warmUp(python: PyodideAPI): Promise<void> {
  python.FS.mkdirTree(WARMUP_DIRECTORY);
  try {
    for (const argv of WARMUP_COMMANDS) {
      const args = python.toPy(argv);
      python.globals.set('CWD', WARMUP_DIRECTORY);
      python.globals.set('ARGV', args);
      try {
        await python.runPythonAsync(RUN_CLI);
      } catch {
        // Nothing to warm in what failed.
      } finally {
        args.destroy();
        python.globals.delete('CWD');
        python.globals.delete('ARGV');
      }
    }
  } finally {
    await discardDirectory(python, WARMUP_DIRECTORY);
  }
}

/**
 * The file system of the runtime as the mount session works on it, with the files whose content stays on disk: the
 * file is made in the runtime with its size and time, and the runtime asks for what it reads (`read`), a piece at a time.
 * What the runtime tries to write to such a file is refused.
 */
function runtimeFs(python: PyodideAPI): RuntimeFs {
  const fs = python.FS as unknown as RuntimeFs & {
    lookupPath(path: string): { node: { usedBytes: number; timestamp: number; stream_ops: Record<string, unknown> } };
    ErrnoError: new (errno: number) => Error;
  };
  return {
    readdir: (path) => fs.readdir(path),
    stat: (path) => fs.stat(path),
    isDir: (mode) => fs.isDir(mode),
    mkdirTree: (path) => fs.mkdirTree(path),
    readFile: (path) => fs.readFile(path),
    writeFile: (path, data) => fs.writeFile(path, data),
    unlink: (path) => fs.unlink(path),
    rmdir: (path) => fs.rmdir(path),
    utime: (path, atime, mtime) => fs.utime(path, atime, mtime),
    lazyFile: (path, size, mtime, read) => {
      // An empty file of the runtime, whose size is told and whose bytes come from disk.
      fs.writeFile(path, new Uint8Array(0));
      const { node } = fs.lookupPath(path);
      node.usedBytes = size;
      node.timestamp = mtime;
      const refused = (): never => { throw new fs.ErrnoError(13); };
      node.stream_ops = {
        ...node.stream_ops,
        read: (_stream: unknown, buffer: Uint8Array, offset: number, length: number, position: number): number => {
          if (position >= size) return 0;
          let bytes: Uint8Array;
          try {
            bytes = read(position, Math.min(length, size - position));
          } catch {
            throw new fs.ErrnoError(5);
          }
          buffer.set(bytes, offset);
          return bytes.length;
        },
        write: refused,
        allocate: refused,
        mmap: refused,
      };
    },
  };
}

/**
 * The folder of the container, kept in the runtime from one command to the next: it is read from disk
 * once, and then only what differs is carried in or out (see `MountSession`). One at a time; a command
 * for another folder replaces it.
 */
let session: MountSession | null = null;

/** Takes the folder out of the runtime, and empties the place it was in. */
async function endSession(python: PyodideAPI): Promise<void> {
  if (!session) return;
  const path = session.path;
  session = null;
  await discardDirectory(python, path);
}

async function run(request: Extract<PythonWorkerRequest, { type: 'run' }>): Promise<void> {
  const { requestId, argv, mount } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    const python = await runtime;
    if (!mount.path.startsWith('/') || mount.path === '/' || mount.path.split('/').some((part) => part === '..' || part === '.')) {
      throw new Error('The container mount must be an absolute directory path.');
    }
    const cwd = mount.cwd ?? mount.path;
    // A command runs in the mount, in a directory above it (it sees more of the root), or in one inside it (a container of the root).
    const above = mount.path.startsWith(`${cwd}/`);
    const inside = cwd.startsWith(`${mount.path}/`);
    if (cwd !== mount.path && (cwd === '/' || !cwd.startsWith('/') || cwd.split('/').some((part) => part === '..' || part === '.') || !(above || inside))) {
      throw new Error('The working directory must be the container mount, a directory above it, or one inside it.');
    }
    // The session is kept only for the same folder at the same place: any other command ends it first.
    if (session && !(mount.handle && await session.isFor(mount.path, mount.handle))) await endSession(python);
    if (above && virtualOwner !== mount.path) {
      // A working directory above the mount belongs to the container mounted in it: another one never inherits it.
      await discardDirectory(python, cwd);
      virtualOwner = mount.path;
    }
    const writesToMount = commandWritesToMount(argv);
    const args = python.toPy(argv);
    let result: { code: number; stdout: string; stderr: string };
    try {
      if (mount.handle) {
        if (!session) {
          python.FS.mkdirTree(mount.path);
          if ((python.FS.readdir(mount.path) as string[]).some((name) => name !== '.' && name !== '..')) {
            throw new Error('The registered container location conflicts with the runtime filesystem.');
          }
          session = new MountSession(mount.path, mount.handle, runtimeFs(python));
        }
        await session.refresh(commandForcesPull(argv));
        if (mount.cwdFiles?.length) {
          python.FS.mkdirTree(cwd);
          for (const file of mount.cwdFiles) {
            if (file.path.startsWith('/') || file.path.split('/').includes('..')) throw new Error('Invalid metadata path.');
            const path = `${cwd}/${file.path}`;
            python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
            python.FS.writeFile(path, new Uint8Array(file.data));
          }
        }
      } else {
        python.FS.mkdirTree(mount.path);
        for (const file of mount.files ?? []) {
          if (file.path.startsWith('/') || file.path.split('/').includes('..')) throw new Error('Invalid metadata path.');
          const path = `${mount.path}/${file.path}`;
          python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
          python.FS.writeFile(path, new Uint8Array(file.data));
        }
      }
      python.globals.set('CWD', cwd);
      python.globals.set('ARGV', args);
      result = JSON.parse(String(await python.runPythonAsync(RUN_CLI))) as {
        code: number; stdout: string; stderr: string;
      };
      if (writesToMount && session) await session.writeBack();
    } catch (error) {
      // What the runtime holds may no longer agree with the disk: the next command reads it again.
      await endSession(python);
      throw error;
    } finally {
      args.destroy();
      // They are not there when the command did not get to run: the error that stopped it must not be hidden by this.
      for (const name of ['CWD', 'ARGV']) if (python.globals.has(name)) python.globals.delete(name);
      if (!mount.handle) {
        // Discard copied metadata so another container never inherits stale files.
        await discardDirectory(python, mount.path);
      }
    }
    const message: PythonWorkerResponse = { type: 'result', requestId, ...result };
    self.postMessage(message);
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

/** A message as `first_message` of brasidatacenter gives it. */
type FeatureMessageAnswer = {
  text: string;
  options: {
    label: string;
    icon: string;
    event: string;
    initially_enabled: boolean;
    enabled_after: string[];
    disabled_after: string[];
  }[];
};

/** Looks up the feature ontology directly: no container mount, no CWD/argv. */
const RUN_FEATURE_MESSAGE = `
import json
from brasidatacenter.tool.adapter.feature_message import first_message
json.dumps({"messages": first_message(IDENTIFIER, DEVICE, ENVIRONMENT, LANGUAGE, PARAMETERS)})
`;

async function runFeatureMessage(request: Extract<PythonWorkerRequest, { type: 'feature-message' }>): Promise<void> {
  const { requestId, identifier, device, environment, language, parameters } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    const python = await runtime;
    python.globals.set('IDENTIFIER', identifier);
    python.globals.set('DEVICE', device);
    python.globals.set('ENVIRONMENT', environment);
    python.globals.set('LANGUAGE', language);
    const pyParameters = python.toPy(parameters ?? {});
    python.globals.set('PARAMETERS', pyParameters);
    try {
      const result = JSON.parse(String(await python.runPythonAsync(RUN_FEATURE_MESSAGE))) as { messages: FeatureMessageAnswer[] | null };
      const messages = result.messages?.map((answer) => ({
        text: answer.text,
        options: answer.options.map((option) => ({
          label: option.label,
          icon: option.icon,
          event: option.event,
          initiallyEnabled: option.initially_enabled,
          enabledAfter: option.enabled_after,
          disabledAfter: option.disabled_after,
        })),
      })) ?? null;
      const message: PythonWorkerResponse = { type: 'feature-message-result', requestId, messages };
      self.postMessage(message);
    } finally {
      python.globals.delete('IDENTIFIER');
      python.globals.delete('DEVICE');
      python.globals.delete('ENVIRONMENT');
      python.globals.delete('LANGUAGE');
      python.globals.delete('PARAMETERS');
      pyParameters.destroy();
    }
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

/** Looks up the usage ontology, and the one of each addon that has it, directly: no container mount, no CWD/argv. */
const RUN_COMMAND_UTTERANCES = `
import json
from pathlib import Path
from brasidatacenter.tool.adapter.interpretation_usage import addon_interpretation_utterances, greeting_utterances, interpretation_utterances
json.dumps({"utterances": [
    {"interpretation": item["interpretation"], "label": item["label"], "commandId": item["command_id"], "commandLine": item["command_line"], "parameters": item["parameters"], "utterance": item["utterance"]}
    for item in [
        *interpretation_utterances(LANGUAGE),
        *(item for folder in json.loads(ADDON_USAGE_FOLDERS) for item in addon_interpretation_utterances(LANGUAGE, Path(folder))),
    ]
], "greetings": greeting_utterances(LANGUAGE)})
`;

async function runCommandUtterances(request: Extract<PythonWorkerRequest, { type: 'command-utterances' }>): Promise<void> {
  const { requestId, language } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    const python = await runtime;
    python.globals.set('LANGUAGE', language);
    python.globals.set('ADDON_USAGE_FOLDERS', JSON.stringify(addonUsageFolders));
    try {
      const { utterances, greetings } = JSON.parse(String(await python.runPythonAsync(RUN_COMMAND_UTTERANCES))) as Pick<PythonCommandUtterancesResult, 'utterances' | 'greetings'>;
      const message: PythonWorkerResponse = { type: 'command-utterances-result', requestId, utterances, greetings };
      self.postMessage(message);
    } finally {
      python.globals.delete('LANGUAGE');
      python.globals.delete('ADDON_USAGE_FOLDERS');
    }
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

/**
 * The functions of `infobim.toolbox` the page may ask for. Each is pure Python: it reads the commands of InfoBIM or checks a call, and runs none.
 * The function is the name of a function of the module, and the arguments are set as globals, so nothing the page sends is ever run as code.
 */
const RUN_TOOL = `
import importlib
getattr(importlib.import_module('infobim.toolbox'), TOOL_OPERATION)(*TOOL_ARGUMENTS)
`;

async function runTool(request: Extract<PythonWorkerRequest, { type: 'tool' }>): Promise<void> {
  const { requestId, operation, arguments: toolArguments } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    if (!(TOOL_OPERATIONS as readonly string[]).includes(operation)) throw new Error(`${operation} is not a function of the tools the page may call.`);
    const python = await runtime;
    const args = python.toPy(toolArguments);
    python.globals.set('TOOL_OPERATION', operation);
    python.globals.set('TOOL_ARGUMENTS', args);
    try {
      const json = String(await python.runPythonAsync(RUN_TOOL));
      const message: PythonWorkerResponse = { type: 'tool-result', requestId, json };
      self.postMessage(message);
    } finally {
      args.destroy();
      for (const name of ['TOOL_OPERATION', 'TOOL_ARGUMENTS']) if (python.globals.has(name)) python.globals.delete(name);
    }
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

/** What the installer of the runtime (micropip, the `pip` of Pyodide) holds, for the packages asked about. */
const RUN_PACKAGE_VERSIONS = `
import json
import micropip
installed = micropip.list()
json.dumps({name: (installed[name].version if name in installed else None) for name in PACKAGES})
`;

/** Mounts the container if needed, then builds the ontology index or runs a SPARQL SELECT. */
async function runGraphQuery(request: Extract<PythonWorkerRequest, { type: 'graph-query' }>): Promise<void> {
  const { requestId, mount, operation, sparql } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    const python = await runtime;
    if (!mount.path.startsWith('/') || mount.path === '/' || mount.path.split('/').some((part) => part === '..' || part === '.')) {
      throw new Error('The container mount must be an absolute directory path.');
    }
    const cwd = mount.cwd ?? mount.path;
    if (session && !(mount.handle && await session.isFor(mount.path, mount.handle))) await endSession(python);
    if (mount.handle) {
      if (!session) {
        python.FS.mkdirTree(mount.path);
        if ((python.FS.readdir(mount.path) as string[]).some((name) => name !== '.' && name !== '..')) {
          throw new Error('The registered container location conflicts with the runtime filesystem.');
        }
        session = new MountSession(mount.path, mount.handle, runtimeFs(python));
      }
      // A graph query reads the Turtle of the container, including files the crate only describes.
      // A metadata-only refresh leaves those files as stubs, and reading a stub fails.
      await session.refresh(true);
    } else {
      python.FS.mkdirTree(mount.path);
      for (const file of mount.files ?? []) {
        if (file.path.startsWith('/') || file.path.split('/').includes('..')) throw new Error('Invalid metadata path.');
        const path = `${mount.path}/${file.path}`;
        python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
        python.FS.writeFile(path, new Uint8Array(file.data));
      }
    }
    python.globals.set('CONTAINER_PATH', cwd);
    python.globals.set('OPERATION_NAME', operation);
    python.globals.set('SPARQL_TEXT', sparql ?? '');
    try {
      const json = String(await python.runPythonAsync(GRAPH_QUERY_PYTHON));
      const message: PythonWorkerResponse = { type: 'graph-query-result', requestId, json };
      self.postMessage(message);
    } finally {
      for (const name of ['CONTAINER_PATH', 'OPERATION_NAME', 'SPARQL_TEXT']) if (python.globals.has(name)) python.globals.delete(name);
    }
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

async function runPackageVersions(request: Extract<PythonWorkerRequest, { type: 'package-versions' }>): Promise<void> {
  const { requestId, packages } = request;
  try {
    if (!runtime) throw new Error('Python has not been started by the layout.');
    const python = await runtime;
    const names = python.toPy(packages);
    python.globals.set('PACKAGES', names);
    try {
      const versions = JSON.parse(String(await python.runPythonAsync(RUN_PACKAGE_VERSIONS))) as Record<string, string | null>;
      const message: PythonWorkerResponse = { type: 'package-versions-result', requestId, versions };
      self.postMessage(message);
    } finally {
      python.globals.delete('PACKAGES');
      names.destroy();
    }
  } catch (error) {
    const message: PythonWorkerResponse = {
      type: 'command-failed', requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(message);
  }
}

/** The mount whose container owns the working directory above it, if a command used one. */
let virtualOwner: string | null = null;

/** Empties a directory of the runtime, and leaves it there. */
async function discardDirectory(py: PyodideAPI, path: string): Promise<void> {
  py.globals.set('DISCARD_PATH', path);
  try {
    await py.runPythonAsync('import shutil\nshutil.rmtree(DISCARD_PATH, ignore_errors=True)');
  } finally {
    py.globals.delete('DISCARD_PATH');
  }
}

self.onmessage = ({ data }: MessageEvent<PythonWorkerRequest>) => {
  if (data.type === 'start' && !runtime) {
    runtime = startPython();
    // Commands asked meanwhile wait their turn behind it.
    queue = queue.then(async () => {
      try {
        await warmUp(await runtime!);
      } catch {
        // The runtime failed to start: the commands say so.
      }
    });
    void runtime.catch((error: unknown) => {
      const message: PythonWorkerResponse = {
        type: 'failed', message: error instanceof Error ? error.message : String(error),
      };
      self.postMessage(message);
    });
  } else if (data.type === 'run') {
    // cwd, argv and mounts are shared by the interpreter: serialize commands.
    queue = queue.then(() => run(data));
  } else if (data.type === 'feature-message') {
    // Shares the same single interpreter, so it is serialized too.
    queue = queue.then(() => runFeatureMessage(data));
  } else if (data.type === 'command-utterances') {
    queue = queue.then(() => runCommandUtterances(data));
  } else if (data.type === 'tool') {
    queue = queue.then(() => runTool(data));
  } else if (data.type === 'package-versions') {
    queue = queue.then(() => runPackageVersions(data));
  } else if (data.type === 'graph-query') {
    queue = queue.then(() => runGraphQuery(data));
  } else if (data.type === 'invalidate') {
    // In line with the commands, so what it says holds from the next command on and not before.
    queue = queue.then(() => session?.invalidate(data.paths));
  }
};
