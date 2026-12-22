import type { ParsedToolCall } from '@/ontobdc/tool/domain/model/tool';

const OPEN = '<tool_call>';
const CLOSE = '</tool_call>';

/** What a model wrote: the words for the person, the calls it asked for, and what was wrong with the ones it wrote badly. */
export type ParsedModelText = { text: string; calls: ParsedToolCall[]; problems: string[] };

/**
 * The calls inside what a model wrote: each is a JSON object `{"name": ..., "arguments": {...}}` between `<tool_call>` and `</tool_call>`,
 * which is how the chat templates of the Qwen and Hermes models have a model write it. A call that is not JSON, has no name, has no
 * arguments or has them as anything but an object is not a call: it is a problem, said as a sentence the model can read and fix, and
 * nothing is thrown, so a model that errs is told so and asked again, and never ends the turn with an exception.
 */
export function parseModelText(raw: string): ParsedModelText {
  const calls: ParsedToolCall[] = [];
  const problems: string[] = [];
  let text = '';
  let at = 0;
  for (;;) {
    const open = raw.indexOf(OPEN, at);
    if (open === -1) {
      text += raw.slice(at);
      break;
    }
    text += raw.slice(at, open);
    const close = raw.indexOf(CLOSE, open + OPEN.length);
    if (close === -1) {
      problems.push(`A tool call was not closed with ${CLOSE}: write it whole, as ${OPEN}{"name": ..., "arguments": {...}}${CLOSE}.`);
      break;
    }
    const parsed = parseCall(raw.slice(open + OPEN.length, close));
    if (typeof parsed === 'string') problems.push(parsed);
    else calls.push(parsed);
    at = close + CLOSE.length;
  }
  return { text: text.trim(), calls, problems };
}

function parseCall(body: string): ParsedToolCall | string {
  let value: unknown;
  try {
    value = JSON.parse(body.trim());
  } catch (error) {
    return `A tool call is not valid JSON (${error instanceof Error ? error.message : String(error)}): write {"name": ..., "arguments": {...}}.`;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'A tool call has to be a JSON object: {"name": ..., "arguments": {...}}.';
  const { name, arguments: args } = value as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim() === '') return 'A tool call has no name: write {"name": ..., "arguments": {...}}.';
  if (args === undefined) return `The call of ${name} has no arguments: give "arguments": {} when the tool takes none.`;
  // Some models write the arguments as text that holds the object.
  let object: unknown = args;
  if (typeof args === 'string') {
    try {
      object = JSON.parse(args);
    } catch {
      return `The arguments of ${name} are text that is not JSON: give an object.`;
    }
  }
  if (typeof object !== 'object' || object === null || Array.isArray(object)) return `The arguments of ${name} have to be a JSON object.`;
  return { name: name.trim(), arguments: JSON.stringify(object) };
}
