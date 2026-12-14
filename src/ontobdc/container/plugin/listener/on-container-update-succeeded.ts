import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { CONTAINER_INSPECT_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { ContainerInspection } from '@/ontobdc/shared/domain/model/container';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const CODE_SUCCESS = 'presentation.main.code.success';
type CodeSuccess = AppEventMap[typeof CODE_SUCCESS];
const SOURCE = 'container_on_update_succeeded';

/** The update of the container itself, `ontobdc container --update <source>` or `infobim project --update <source>`, whatever selects the project. */
const CONTAINER_UPDATE = /^(?:ontobdc container|infobim project)\s(?:.*\s)?--update\s/;
/** What names an entity of the container: the update of an entity changes it, and not the container. */
const ENTITY = /\s--entity\s/;

export class OnContainerUpdateSucceeded {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Reads the inspection of the container again when `--update` worked on it, and announces what the container says of itself now (its title, its description), for what shows them to show the new ones.',
    arguments: [
      {
        listen: [CODE_SUCCESS],
        valued: false,
        description: 'A command ran and worked; the result says which one.',
        type: 'str',
      },
    ],
  };

  private readonly payload: CodeSuccess | undefined;

  constructor(event: AppEvent) {
    this.payload = event.payload as CodeSuccess | undefined;
  }

  /**
   * Asks `ontobdc container --inspect`, as the container is opened with it, and publishes `presentation.container.updated` with the open
   * container carrying that inspection. Any other command does nothing here.
   *
   * Raises:
   *   Error: no container is open, or its inspection has no tree or no title.
   */
  async run(): Promise<void> {
    const stdin = this.payload?.result.stdin;
    if (stdin === undefined || !CONTAINER_UPDATE.test(stdin) || ENTITY.test(stdin)) return;

    const container = ContainerRepository.getInstance().get();
    if (!container) throw new Error('The container was updated, and none is open.');

    const answer = await requestCommand(CONTAINER_INSPECT_COMMAND, SOURCE);
    const inspect = answer.stdout as unknown as ContainerInspection;
    if (!inspect.content?.tree) throw new Error(`The inspection of the container ${container.name} carries no tree.`);
    if (!inspect.content.title?.trim()) throw new Error(`The inspection of the container ${container.name} carries no title.`);

    eventBus.publish('presentation.container.updated', SOURCE, { ...container, inspect });
  }
}
