import type { PythonMount } from '@/ontobdc/shared/domain/model/python-command';
import type { CapabilityContext } from '@/ontobdc/shared/domain/model/capability';

/** The temporary folder the first state of the connection left in the ETL. */
export function folderOf(context: CapabilityContext): { folder: FileSystemDirectoryHandle; mount: PythonMount } {
  if (!context.machine) throw new Error('The context of the capability carries no machine.');
  const record = context.etl.read(context.machine, context.requestId, 'temporary_folder_available');
  const result = record?.result as { folder?: FileSystemDirectoryHandle; name?: string } | undefined;
  if (!result?.folder || !result.name) throw new Error('The temporary folder of the connection is not available.');
  return { folder: result.folder, mount: { path: `/storage/${result.name}`, handle: result.folder } };
}

/** The access token the first state settled, if there is one. */
export function accessTokenOf(context: CapabilityContext): string | undefined {
  if (!context.machine) throw new Error('The context of the capability carries no machine.');
  const record = context.etl.read(context.machine, context.requestId, 'access_token_recovered');
  return (record?.result as { apiToken?: string } | undefined)?.apiToken;
}

const CONTAINER_URN = /^urn:uuid:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The id of the project on the server, from the URN of the container the server lists. */
export function projectOf(container: string | undefined): string {
  if (!container) throw new Error('The connection has no container.');
  const project = CONTAINER_URN.exec(container)?.[1];
  if (!project) throw new Error(`The container "${container}" is not an urn:uuid.`);
  return project;
}

/** The folder of a project of the server in the storage of the browser: the one every opening of the project uses. */
export const projectFolderName = (project: string): string => `remote-${project}`;
