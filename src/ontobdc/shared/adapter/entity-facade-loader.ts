import { CommandFailedError } from '@/ontobdc/shared/domain/exception/command-failed';
import { EntityFacadeUnavailableError } from '@/ontobdc/shared/domain/exception/entity-facade-unavailable';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import { quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Facade } from '@/ontobdc/shared/adapter/facade-labels';

const SOURCE = 'entity_facade_loader';

/** The inspections on their way, by entity type: the ones that ask for the facade of a type while it is read wait for the same answer. */
const inspections = new Map<string, Promise<CommandExecutionResult>>();

function inspect(entityType: string, source: string): Promise<CommandExecutionResult> {
  const running = inspections.get(entityType);
  if (running) return running;
  const request = requestCommand(`ontobdc context --entity ${quoted(entityType)} --inspect`, source);
  inspections.set(entityType, request);
  const done = (): void => { inspections.delete(entityType); };
  request.then(done, done);
  return request;
}

/**
 * The facade the ontologies give the entities of a type, which the repository keeps: the one it already has, else the one
 * `ontobdc context --entity <type> --inspect` answers, which `presentation.entity.facade.found` announces. `command` is that answer,
 * and none when the repository had the facade. A type the ontologies have no facade for is an `EntityFacadeUnavailableError`, and is
 * not asked about again.
 */
export async function loadEntityFacade(entityType: string, source: string): Promise<{ facade: Facade; command: CommandExecutionResult | null }> {
  const repository = EntityRepository.getInstance();
  const known = repository.facadeOfEntityType(entityType);
  if (known) return { facade: known, command: null };
  if (repository.hasNoFacadeForEntityType(entityType)) throw new EntityFacadeUnavailableError(entityType);

  let command: CommandExecutionResult;
  try {
    command = await inspect(entityType, source);
  } catch (error) {
    if (error instanceof CommandFailedError && JSON.stringify(error.result?.stdout ?? null).includes('No URI is registered for the entity name')) {
      repository.setFacadeUnavailableForEntityType(entityType);
      throw new EntityFacadeUnavailableError(entityType);
    }
    throw error;
  }
  const response = command.stdout;
  const facade = response && typeof response === 'object' && !Array.isArray(response) ? response.content : null;
  if (!facade || typeof facade !== 'object' || Array.isArray(facade) || !Array.isArray(facade.fields)) {
    throw new Error(`The facade inspection of the entity type ${entityType} returned no facade.`);
  }
  if (!repository.facadeOfEntityType(entityType)) {
    repository.setFacadeForEntityType(entityType, facade as Facade);
    eventBus.publish('presentation.entity.facade.found', SOURCE, { entityType });
  }
  return { facade: facade as Facade, command };
}
