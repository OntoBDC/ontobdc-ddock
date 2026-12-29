import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { LOGIN_ICON, RELATE_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import type { FeatureMessageOption } from '@/ontobdc/shared/domain/model/python-command';

const SOURCE = 'assistant_message_option';

/** The icons the ontology can name, by their identifier. */
const ICONS: Record<string, string> = {
  'log-in': LOGIN_ICON,
  link: RELATE_ICON,
};

/**
 * The icon the ontology names.
 *
 * Raises:
 *   Error: the identifier is of no icon.
 */
export function optionIcon(identifier: string): string {
  const icon = ICONS[identifier];
  if (icon === undefined) throw new Error(`There is no icon "${identifier}": the ones there are: ${Object.keys(ICONS).join(', ')}.`);
  return icon;
}

/**
 * Whether the option can be chosen now: it starts as the ontology says, and then the event that occurred last, among the
 * ones that enable it and the ones that disable it, decides.
 */
export function isOptionEnabled(option: FeatureMessageOption): boolean {
  let enabled = option.initiallyEnabled;
  let latest = 0;
  for (const [events, enabling] of [[option.enabledAfter, true], [option.disabledAfter, false]] as const) {
    for (const event of events) {
      const at = eventBus.lastOccurrence(event);
      if (at !== undefined && at > latest) {
        latest = at;
        enabled = enabling;
      }
    }
  }
  return enabled;
}

/**
 * The buttons of the options of a message. They are drawn as the ontology describes them and nothing here knows what any
 * of them does: choosing one publishes its event. Each one follows the events that enable and disable it while it is shown.
 * `fail` is told what went wrong when an option is chosen.
 */
export function renderOptions(options: FeatureMessageOption[], fail: (message: string) => void): { element: HTMLElement; dispose: () => void } {
  const element = document.createElement('div');
  element.className = 'assistant-options';
  const stops: Array<() => void> = [];

  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'assistant-option';
    const icon = document.createElement('span');
    icon.className = 'assistant-option-icon';
    icon.innerHTML = optionIcon(option.icon);
    const label = document.createElement('span');
    label.textContent = option.label;
    button.append(icon, label);

    const update = (): void => {
      button.disabled = !isOptionEnabled(option);
    };
    update();
    for (const event of [...option.enabledAfter, ...option.disabledAfter]) stops.push(eventBus.watch(event, update));
    button.addEventListener('click', () => {
      try {
        eventBus.publishNamed(option.event, SOURCE);
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    });
    element.append(button);
  }

  return { element, dispose: () => stops.forEach((stop) => stop()) };
}
