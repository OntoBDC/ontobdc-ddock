/** Turns texts into vectors of unit length, so that the dot product of two is their cosine. */
export type Embed = (texts: string[]) => Promise<number[][]>;

/** One way a tool is said: a description, a phrasing of it, or a way of asking for it that an ontology has. */
export type RankEntry = { tool: string; text: string };

export type RankedTool = { tool: string; score: number };

/**
 * Ranks tools by how close what a person wrote is to the ways each is said. A tool is as close as the closest of its entries, so a tool
 * with many ways to be said is not nearer for being said more, only for being said in a way that is nearer.
 */
export class ToolRanker {
  private constructor(private readonly entries: RankEntry[], private readonly vectors: number[][]) {}

  /**
   * Raises:
   *   Error: there is nothing to rank by, or the vectors are not one for each entry.
   */
  static async create(entries: RankEntry[], embed: Embed): Promise<ToolRanker> {
    if (entries.length === 0) throw new Error('There is no way a tool is said: there is nothing to rank the tools by.');
    const vectors = await embed(entries.map((entry) => entry.text));
    if (vectors.length !== entries.length) throw new Error(`The embedding gave ${vectors.length} vectors for ${entries.length} texts.`);
    return new ToolRanker(entries, vectors);
  }

  /** The tools, the closest first, each with the closeness of its closest entry. */
  async rank(message: string, embed: Embed): Promise<RankedTool[]> {
    if (!message.trim()) throw new Error('A message with no text cannot be matched with a tool.');
    const [query] = await embed([message]);
    const best = new Map<string, number>();
    this.entries.forEach((entry, index) => {
      const score = this.vectors[index].reduce((sum, value, at) => sum + value * query[at], 0);
      const known = best.get(entry.tool);
      if (known === undefined || score > known) best.set(entry.tool, score);
    });
    return [...best].map(([tool, score]) => ({ tool, score })).sort((left, right) => right.score - left.score);
  }
}

/** Two rankings in one: each tool with the closer of its two scores, the closest first. */
export function mergeRankings(first: RankedTool[], second: RankedTool[]): RankedTool[] {
  const best = new Map<string, number>();
  for (const { tool, score } of [...first, ...second]) {
    const known = best.get(tool);
    if (known === undefined || score > known) best.set(tool, score);
  }
  return [...best].map(([tool, score]) => ({ tool, score })).sort((left, right) => right.score - left.score);
}
