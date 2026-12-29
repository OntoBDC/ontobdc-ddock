import { quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { createsEntity } from '@/ontobdc/shared/adapter/command-creates-entity';
import { entityGroupsOf } from '@/ontobdc/shared/adapter/container-format';
import { afterEntityCreated } from '@/ontobdc/shared/adapter/entity-created';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { Facade } from '@/ontobdc/shared/adapter/facade-labels';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const COMMAND_REQUESTED = 'presentation.main.command.requested';
type CommandRequested = AppEventMap[typeof COMMAND_REQUESTED];
const SOURCE = 'container_on_assistant_entity_created';
/** The source StandardAssistantCommandTurn uses when it asks for a command. */
const ASSISTANT_COMMAND_SOURCE = 'assistant_command_turn';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The content of the answer of a command, which a command that worked always has. */
function contentOf(result: CommandExecutionResult, what: string): Record<string, unknown> {
  const content = isRecord(result.stdout) ? result.stdout.content : undefined;
  if (!isRecord(content)) throw new Error(`${what} answered no content.`);
  return content;
}

export class OnAssistantEntityCreated {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Does what follows the creation of an entity, as the form of a new entity does, when a command the person wrote to the assistant created one, and gives the assistant the entity and its facade for its card.',
    arguments: [
      {
        listen: [COMMAND_REQUESTED],
        valued: true,
        parameter: 'requestId',
        description: 'A command was asked for; the assistant asked for it, and it creates an entity.',
        type: 'str',
      },
    ],
  };

  private readonly request: CommandRequested | undefined;

  constructor(private readonly event: AppEvent) {
    this.request = event.payload as CommandRequested | undefined;
  }

  /** Whether the command was written to the assistant and creates an entity. */
  static accepts(event: AppEvent): boolean {
    const request = event.payload as CommandRequested | undefined;
    return event.source === ASSISTANT_COMMAND_SOURCE && request !== undefined && createsEntity(request.command);
  }

  /** Waits for the answer of the command; when it worked, reads the entity it created back, and the facade of its type. */
  run(): void {
    if (!this.request || !OnAssistantEntityCreated.accepts(this.event)) return;
    const { requestId } = this.request;

    const stops: Array<() => void> = [];
    const stop = (): void => stops.forEach((dispose) => dispose());
    stops.push(
      eventBus.subscribe('presentation.main.code.success', ({ payload }) => {
        if (payload?.requestId !== requestId) return;
        stop();
        void this.created(requestId, payload.result);
      }),
      eventBus.subscribe('presentation.main.code.failure', ({ payload }) => { if (payload?.requestId === requestId) stop(); }),
      eventBus.subscribe('presentation.main.command.invalid', ({ payload }) => { if (payload?.requestId === requestId) stop(); }),
    );
  }

  private async created(requestId: string, result: CommandExecutionResult): Promise<void> {
    try {
      const id = contentOf(result, 'The creation of the entity').global_id;
      if (typeof id !== 'string' || !id) throw new Error('The creation of the entity did not answer its global id.');

      const groups = entityGroupsOf((await requestCommand(`${CONTAINER_ENTITY_COMMAND} ${quoted(id)} --inspect`, SOURCE)).stdout);
      const group = groups?.find((candidate) => candidate.items.some((item) => item.id === id));
      const entity = group?.items.find((item) => item.id === id);
      if (!group || !entity) throw new Error(`The container does not have the entity ${id} it has just created.`);

      // The type is the one the container says the entity is: the command may name it otherwise (by its identifier, or not at all, as
      // the creation of an annotation does).
      const facade = contentOf(await requestCommand(`ontobdc context --entity ${quoted(entity.type)} --inspect`, SOURCE, { container: 'none' }), `The facade of ${entity.type}`) as unknown as Facade;
      if (!Array.isArray(facade.fields)) throw new Error(`The facade of ${entity.type} has no fields.`);
      const listing = Object.fromEntries(facade.fields.flatMap((field) => (field.listing ? [[field.identifier, field.listing] as const] : [])));

      afterEntityCreated(SOURCE, group.id, id, { id: `entity:${id}`, component: 'entity', title: entity.name });
      eventBus.publish('presentation.assistant.entity.created', SOURCE, { requestId, entity, listing });
    } catch (error) {
      eventBus.publish('presentation.assistant.entity.failed', SOURCE, { requestId, message: error instanceof Error ? error.message : String(error) });
    }
  }
}
