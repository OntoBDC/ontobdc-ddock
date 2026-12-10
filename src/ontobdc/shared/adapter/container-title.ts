import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';

/**
 * The name a person knows the container by: the title it says of itself in its inspection. The name of its folder is not
 * it, as the folder of a container of the server is named after its id.
 *
 * Raises:
 *   Error: the inspection carries no title.
 */
export function containerTitle(container: ContainerOpened): string {
  const title = container.inspect.content.title?.trim();
  if (!title) throw new Error(`The inspection of the container ${container.name} carries no title.`);
  return title;
}
