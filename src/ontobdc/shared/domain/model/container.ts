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
  /**
   * The workspace root, when the container was opened from the folder above it. Commands then keep that root mounted,
   * so the storage index stays, and run in the folder of the container.
   */
  root?: FileSystemDirectoryHandle;
  /** Where the container is in the runtime, such as `/storage/projects/hospital`. */
  location?: string;
  name: string;
  access: 'readwrite' | 'read';
  /** Where it was opened from: a folder of this computer, or a project of the server, which is changed through the commands the server runs. */
  origin: 'local' | 'remote';
  parts: number;
  inspect: ContainerInspection;
};
