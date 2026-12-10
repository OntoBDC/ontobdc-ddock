/** Only the inspection fields used when opening a container. */
export type ContainerInspectionNode = {
  name: string;
  kind?: string;
  path?: string;
  children?: ContainerInspectionNode[];
};

export type ContainerInspection = {
  /** `title` and `description` are the ones the container says of itself. */
  content: { tree?: ContainerInspectionNode; error?: string; title?: string; description?: string };
};

/** Public container state; directory handles stay private to the container adapter. */
export type ContainerOpened = {
  /** Writable folder containing .__ontobdc__/context.ttl; absent for read-only imports. */
  folder?: FileSystemDirectoryHandle;
  name: string;
  access: 'readwrite' | 'read';
  /** Where it was opened from: a folder of this computer, or a project of the server, which is changed through the commands the server runs. */
  origin: 'local' | 'remote';
  parts: number;
  inspect: ContainerInspection;
};
