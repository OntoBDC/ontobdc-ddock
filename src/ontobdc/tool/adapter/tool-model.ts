import type { ChatMessage, ModelTool } from '@/ontobdc/tool/domain/model/tool';

/** The language model that answers, or asks for a tool: it is told the conversation and the tools, and gives back what it wrote. */
export interface ToolModel {
  generate(messages: ChatMessage[], tools: ModelTool[]): Promise<string>;
}

/** What `@huggingface/transformers` gives for the task `text-generation`, as far as this uses it. */
export type TextGenerator = {
  tokenizer: { apply_chat_template(messages: ChatMessage[], options: { tools: ModelTool[]; add_generation_prompt: boolean; tokenize: false }): string };
  (prompt: string, options: { max_new_tokens: number; do_sample: false; return_full_text: false }): Promise<{ generated_text: string }[]>;
};

/**
 * A model that runs with `@huggingface/transformers`. The prompt is made by the chat template of the model itself, which knows how that model
 * is told of its tools: nothing here writes `<tools>` by hand.
 */
export class TransformersToolModel implements ToolModel {
  constructor(private readonly generator: TextGenerator, private readonly maxNewTokens: number) {}

  async generate(messages: ChatMessage[], tools: ModelTool[]): Promise<string> {
    const prompt = this.generator.tokenizer.apply_chat_template(messages, { tools, add_generation_prompt: true, tokenize: false });
    const output = await this.generator(prompt, { max_new_tokens: this.maxNewTokens, do_sample: false, return_full_text: false });
    const text = output[0]?.generated_text;
    if (typeof text !== 'string') throw new Error('The language model answered nothing.');
    return text;
  }
}

/**
 * The generator of a model of the library, loaded once the application asks. The model has to be where the library is told to look for
 * models (`models/` of the application, as the embedding model is): nothing is asked of Hugging Face.
 */
export async function createTransformersGenerator(model: string, dtype: 'q4' | 'q8' | 'fp16'): Promise<TextGenerator> {
  const { pipeline } = await import('@huggingface/transformers');
  return (await pipeline('text-generation', model, { dtype })) as unknown as TextGenerator;
}
