import { runPythonCommand, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { parseCliResponse, unwrapCliText } from '@/ontobdc/shared/adapter/container-format';
import { ROOT_PATH } from '@/ontobdc/shared/adapter/storage-root';

const SOURCE = 'command-catalog';
const CATALOG_ARGV: string[] = ['ontobdc', '--json'];

/** One argument of a command, as the help of the CLI describes it: the flags that spell it, and what it takes. */
export type CatalogArgument = {
  accepts: string[];
  valued: boolean;
  optional: boolean;
  description: string;
  parameter: string | null;
  type: string | null;
};

/** One command of the CLI, as the help of the CLI describes it. */
export type CatalogEntry = {
  program: string;
  module: string;
  id: string;
  description: string;
  arguments: CatalogArgument[];
};

let loading: Promise<CatalogEntry[]> | null = null;

/**
 * The commands the CLI runs, with their arguments, as its own help answers them: what the completion of a message offers.
 * It is asked of the runtime once; a request that fails is not kept, so the next one asks again.
 */
export function loadCommandCatalog(): Promise<CatalogEntry[]> {
  if (loading) return loading;
  const request = readCatalog();
  loading = request;
  request.catch(() => { if (loading === request) loading = null; });
  return request;
}

async function readCatalog(): Promise<CatalogEntry[]> {
  await waitForPythonReady();
  const result = await runPythonCommand(SOURCE, CATALOG_ARGV, { path: ROOT_PATH });
  const content = parseCliResponse<{ Commands?: unknown; error?: string }>(result.stdout)?.content;
  if (result.code !== 0 || content?.error) {
    throw new Error(`The CLI could not list its commands: ${content?.error ? unwrapCliText(content.error) : result.stderr}`);
  }
  if (!Array.isArray(content?.Commands)) throw new Error('The help of the CLI did not answer with the catalog of its commands.');
  return (content.Commands as CatalogEntry[]).map((entry) => ({
    ...entry,
    description: unwrapCliText(entry.description),
    arguments: entry.arguments.map((argument) => ({
      ...argument,
      description: unwrapCliText(argument.description),
    })),
  }));
}
