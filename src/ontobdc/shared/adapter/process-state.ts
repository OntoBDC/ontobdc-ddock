import type { ProcessStatePort } from '@/ontobdc/shared/domain/model/worker';

/** What the states of every machine share: their value and the label and description the statechart gives them. */
export abstract class ProcessStateAdapter implements ProcessStatePort {
  private labels: Record<string, string> = {};
  private descriptions: Record<string, string> = {};

  protected constructor(readonly value: string) {}

  get name(): string {
    return this.value.replace(/^__|__$/g, '');
  }

  bindPresentationMetadata(label: Record<string, string>, description: Record<string, string>): void {
    this.labels = label;
    this.descriptions = description;
  }

  label(language: string): string {
    const label = this.labels[language];
    if (!label) throw new Error(`The state ${this.name} has no label in ${language}.`);
    return label;
  }

  description(language: string): string {
    const description = this.descriptions[language];
    if (!description) throw new Error(`The state ${this.name} has no description in ${language}.`);
    return description;
  }

  /** The state of the list with the name, as the statechart writes it or as the constant of the port does. */
  protected static named<State extends ProcessStateAdapter>(states: State[], name: string): State {
    const found = states.find((state) => state.name === name.toLowerCase());
    if (!found) throw new Error(`Unknown state: ${name}`);
    return found;
  }
}
