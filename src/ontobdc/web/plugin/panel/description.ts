import { presentCommandResult } from '@/ontobdc/web/adapter/command-presentation';
import { descriptionOfTab, forgetDescription } from '@/ontobdc/shared/adapter/description-store';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

/** The tab of the description of a term a command answered; its id is `description:<request>`. Closing the tab forgets the description. */
export default function descriptionPanel(panel: { id: string }): Mountable {
  const description = descriptionOfTab(panel.id);
  const element = document.createElement('div');
  element.className = 'description-panel';
  element.append(presentCommandResult(description.commandLine, description.answer as Parameters<typeof presentCommandResult>[1], false));
  // The title of the tab is in the language of the screen, and follows it.
  const stopLocale = onLocaleChange(() => {
    eventBus.publish('presentation.main.panel.title.requested', 'description', { container: 'surface', id: panel.id, title: translate('describe.tab', { term: description.term }) });
  });
  return { element, dispose: () => { stopLocale(); forgetDescription(panel.id); element.remove(); } };
}
