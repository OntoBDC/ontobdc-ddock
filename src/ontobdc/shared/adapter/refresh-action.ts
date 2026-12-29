import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { REFRESH_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import type { MenuAction } from '@/ontobdc/shared/adapter/more-menu';
import { translate } from '@/ontobdc/shared/plugin/i18n';

/**
 * The Refresh of the ⋯ menu of a group: refreshes the container, which reads its files and its entities again. The refresh
 * writes in the container, so it is disabled for one opened only to read.
 */
export function refreshAction(source: string): MenuAction {
  return {
    id: 'refresh',
    label: translate('explorer.menu.refresh'),
    icon: REFRESH_ICON,
    disabledReason: ContainerRepository.getInstance().get()?.access === 'readwrite' ? undefined : translate('container.readOnly'),
    run: () => eventBus.publish('presentation.container.refresh.requested', source),
  };
}
