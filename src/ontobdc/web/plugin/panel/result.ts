import { presentCommandResult, resultHeadingOf } from '@/ontobdc/web/adapter/command-presentation';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { forgetResult, resultOfTab, type TabResult } from '@/ontobdc/shared/adapter/result-store';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

type Answer = Parameters<typeof presentCommandResult>[1];

/** The title of the tab of a result, in the language of the screen: the description of a term says it describes it, any other is headed as its card is. */
export function resultTitle(result: TabResult): string {
  return result.term !== null ? translate('describe.tab', { term: result.term }) : resultHeadingOf(result.commandLine, result.answer as Answer);
}

/** The tab of a result a command answered; its id is `result:<request>`. Closing the tab forgets the result. */
export default function resultPanel(panel: { id: string }): Mountable {
  const result = resultOfTab(panel.id);
  const element = document.createElement('div');
  element.className = 'description-panel';
  element.append(presentCommandResult(result.commandLine, result.answer as Answer, false));
  // The title of the tab is in the language of the screen, and follows it.
  const stopLocale = onLocaleChange(() => {
    eventBus.publish('presentation.main.panel.title.requested', 'result', { container: 'surface', id: panel.id, title: resultTitle(result) });
  });
  return { element, dispose: () => { stopLocale(); forgetResult(panel.id); element.remove(); } };
}
