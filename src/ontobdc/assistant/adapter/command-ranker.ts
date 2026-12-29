import { embed } from '@/ontobdc/assistant/adapter/intent-matcher';
import type { CommandCandidate, CommandMatch } from '@/ontobdc/assistant/domain/model/intent-turn';

/** Turns texts into vectors of unit length, so that the dot product of two is their cosine. */
export type Embed = (texts: string[]) => Promise<number[][]>;

/**
 * Ranks catalog commands by how close the prompt is to each description. Vectors are normalised,
 * so the dot product is the cosine.
 */
export class CommandRanker {
  private constructor(
    private readonly commands: CommandCandidate[],
    private readonly vectors: number[][],
  ) {}

  static async create(commands: CommandCandidate[], embedTexts: Embed = embed): Promise<CommandRanker> {
    if (commands.length === 0) throw new Error('The catalog of commands is empty: there is nothing to rank the prompt against.');
    const vectors = await embedTexts(commands.map((item) => item.description));
    if (vectors.length !== commands.length) throw new Error(`The embedding gave ${vectors.length} vectors for ${commands.length} descriptions.`);
    return new CommandRanker(commands, vectors);
  }

  /** The commands, the closest first. */
  async rank(text: string, embedTexts: Embed = embed): Promise<CommandMatch[]> {
    if (!text.trim()) throw new Error('A message with no text cannot be matched with a command.');
    const [query] = await embedTexts([text]);
    return this.commands
      .map((item, index) => ({
        ...item,
        score: this.vectors[index].reduce((sum, value, at) => sum + value * query[at], 0),
      }))
      .sort((left, right) => right.score - left.score);
  }
}
