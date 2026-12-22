import { ToolRanker, type Embed, type RankEntry, type RankedTool } from '@/ontobdc/tool/adapter/tool-ranker';
import type { ToolFunction } from '@/ontobdc/tool/domain/model/tool';

/** The rankers made, by what they rank: a catalog or a set of utterances is embedded once, and not for each message. */
const rankers = new WeakMap<object, Promise<ToolRanker>>();

/** The ranker of the entries of `key`, made once. A ranker that failed to be made is not kept. */
export function rankerFor(key: object, entries: () => RankEntry[], embed: Embed): Promise<ToolRanker> {
  const kept = rankers.get(key);
  if (kept) return kept;
  const made = ToolRanker.create(entries(), embed);
  rankers.set(key, made);
  made.catch(() => { if (rankers.get(key) === made) rankers.delete(key); });
  return made;
}

/** The tools the model is told of: the nearest ones, as many as it is told of. */
export function offeredBy(scores: RankedTool[], tools: ToolFunction[], offered: number): ToolFunction[] {
  return scores.slice(0, offered).map(({ tool }) => {
    const found = tools.find((candidate) => candidate.name === tool);
    if (!found) throw new Error(`The ranking has a tool the catalog has not: ${tool}.`);
    return found;
  });
}
