import { runToolQuery } from '@/ontobdc/shared/adapter/command';
import type { ToolFunction } from '@/ontobdc/tool/domain/model/tool';

/**
 * The tools as `infobim.toolbox` tells them, in a language.
 *
 * Raises:
 *   Error: the answer is not a list of tools.
 */
export function parseCatalog(json: string): ToolFunction[] {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || value.length === 0) throw new Error('The runtime gave no tools.');
  for (const tool of value as Partial<ToolFunction>[]) {
    if (typeof tool?.name !== 'string' || typeof tool.description !== 'string' || !Array.isArray(tool.phrasings) || typeof tool.mutates !== 'boolean'
      || !Array.isArray(tool.interpretations) || typeof tool.parameters?.properties !== 'object') {
      throw new Error(`The runtime gave a tool that is not one: ${JSON.stringify(tool)}.`);
    }
  }
  return value as ToolFunction[];
}

/** Asks the runtime for the tools in a language. */
export async function loadToolCatalog(source: string, language: string): Promise<ToolFunction[]> {
  return parseCatalog(await runToolQuery(source, 'tool_catalog', [language]));
}
