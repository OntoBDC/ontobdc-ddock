import { runToolQuery } from '@/ontobdc/shared/adapter/command';
import { PyodideCommandExecutionAdapter } from '@/ontobdc/shared/adapter/pyodide-command-execution';
import type { CommandExecutionResult, Json } from '@/ontobdc/shared/domain/model/command-execution';
import type { PythonToolOperation } from '@/ontobdc/shared/domain/model/python-command';
import type { Confirm, ParsedToolCall, ToolAnswer, ToolCallRecord, ToolFunction } from '@/ontobdc/tool/domain/model/tool';

const SOURCE = 'tool_executor';

/** Calls a function of the tools in the runtime and gives the JSON text it answered. */
export type ToolQuery = (operation: PythonToolOperation, args: (string | number)[]) => Promise<string>;

/** Runs the command a tool is, in the runtime of the browser and in the project that is open, and gives what it answered. */
export type CommandRunner = (argv: string[]) => Promise<CommandExecutionResult>;

const defaultQuery: ToolQuery = (operation, args) => runToolQuery(SOURCE, operation, args);

const defaultRunner: CommandRunner = (argv) => new PyodideCommandExecutionAdapter().execute(crypto.randomUUID(), argv.join(' '), argv);

/** What the runtime printed, as the text `finish_call` reads: JSON text, or the text it was. */
const textOf = (value: Json): string => (value === null ? '' : typeof value === 'string' ? value : JSON.stringify(value));

/** The answer a tool gives when the call did not run, in the same shape as every other. */
const refused = (error: string, hint: string): ToolAnswer => ({ ok: false, data: null, error, hint });

/**
 * Makes the calls a model asks for. The check of a call is the runtime's (`prepare_call` of `infobim.toolbox`): nothing runs before a
 * call is checked there. What changes the project is asked of the person first, when a `confirm` is given; what the person refuses is told
 * to the model as the answer of the tool, so it does not try again. The command runs where every command of the page runs, in the
 * project that is open, and what it answers goes back to `finish_call`, which cuts it to what a small model can read.
 */
export class ToolExecutor {
  constructor(
    private readonly query: ToolQuery = defaultQuery,
    private readonly run: CommandRunner = defaultRunner,
  ) {}

  /** Makes a call of one of the tools the model was told of; a call of any other is refused as the answer of the tool. */
  async call(call: ParsedToolCall, offered: ToolFunction[], confirm?: Confirm): Promise<ToolCallRecord> {
    if (!offered.some((tool) => tool.name === call.name)) {
      return this.record(call, null, refused(`${call.name} is not one of the tools you were given.`, `Call one of: ${offered.map((tool) => tool.name).join(', ')}.`));
    }

    const prepared = JSON.parse(await this.query('prepare_call', [call.name, call.arguments])) as
      { ok: true; argv: string[]; mutates: boolean } | { ok: false; error: string; hint: string | null };
    if (!prepared.ok) return this.record(call, null, { ok: false, data: null, error: prepared.error, hint: prepared.hint });

    if (prepared.mutates && confirm) {
      const allowed = await confirm({ name: call.name, arguments: JSON.parse(call.arguments) as Record<string, unknown>, argv: prepared.argv });
      if (!allowed) {
        return this.record(call, true, refused('The person did not allow this call.', 'Do not call it again. Tell the person it was not done.'));
      }
    }

    const result = await this.run(prepared.argv);
    if (result.code === null) return this.record(call, prepared.mutates, refused(`The command of ${call.name} did not finish.`, 'Tell the person it did not finish, or call another tool.'));
    const answer = JSON.parse(await this.query('finish_call', [call.name, result.code, textOf(result.stdout), textOf(result.stderr)])) as ToolAnswer;
    return this.record(call, prepared.mutates, answer);
  }

  private record(call: ParsedToolCall, mutates: boolean | null, answer: ToolAnswer): ToolCallRecord {
    return { name: call.name, arguments: call.arguments, mutates, answer };
  }
}
