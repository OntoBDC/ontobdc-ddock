import { loadEntityFacade } from '@/ontobdc/shared/adapter/entity-facade-loader';
import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { EntityFacadeUnavailableError } from '@/ontobdc/shared/domain/exception/entity-facade-unavailable';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const FACADE_REQUESTED = 'presentation.entity.facade.requested';
type FacadeRequested = AppEventMap[typeof FACADE_REQUESTED];
const SOURCE = 'container_on_entity_facade_requested';

export class OnEntityFacadeRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'container',
    description: 'Reads the facade of an entity type, for what shows the names of its entities to write them the way their fields are; the repository keeps it and announces it.',
    arguments: [
      {
        listen: [FACADE_REQUESTED],
        valued: true,
        parameter: 'entityType',
        description: 'The entity type whose facade is needed.',
        type: 'str',
      },
    ],
  };

  private readonly request: FacadeRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as FacadeRequested | undefined;
  }

  async run(): Promise<void> {
    if (!this.request?.entityType) throw new Error('The request for a facade carries no entity type.');
    try {
      await loadEntityFacade(this.request.entityType, SOURCE);
    } catch (error) {
      // A type the ontologies do not know has no names to write another way: its entities keep the names they have.
      if (!(error instanceof EntityFacadeUnavailableError)) throw error;
    }
  }
}
