/**
 * Where the files of a folder come from when the folder does not hold all of them: a container of a server that
 * is opened without its documents, which are brought when they are read.
 */
export interface ContainerOrigin {
  /**
   * Makes the file at the path be in the folder as the origin states it: brings it when it is not there or is not what
   * the origin has. A file the origin does not have is left alone, so reading it fails as for any file that is not there.
   */
  ensure(path: string): Promise<void>;

  /**
   * Sends the file to the origin, to be at the path, which is where the origin keeps it: the folder only holds what was
   * brought from there. Says whether the origin took it: one that already has a file at the path leaves it as it is, and
   * the answer is false, unless `overwrite` is set, which replaces the file that is there (a folder is never replaced).
   */
  upload(path: string, file: File, options?: { overwrite?: boolean }): Promise<boolean>;

  /**
   * Gives the file or the folder at the path another name, in the folder it is in, at the origin. Says whether it did: one
   * that already has something with that name leaves it as it is, and the answer is false.
   */
  rename(path: string, name: string): Promise<boolean>;

  /** Removes the file at the path, or the folder with all it holds, at the origin. */
  delete(path: string): Promise<void>;

  /**
   * Makes the folder at the path, in a folder that is there, at the origin. Says whether it did: one that already has
   * something at the path leaves it as it is, and the answer is false.
   */
  createFolder(path: string): Promise<boolean>;

  /**
   * A command changed what the origin keeps, so what was brought from it before may be out of date: the files are brought
   * again when they are next read, the metadata of the container among them, which is how the explorer sees the new files.
   */
  changed(): void;
}

/** What an addon's `plugin/origin` module exports: the origin of the files of the projects it knows. */
export type ContainerOriginProvider = {
  /** The origin of the files of the folder of the project, or nothing when this addon does not know the project. */
  originOf(project: string, folder: FileSystemDirectoryHandle): ContainerOrigin | undefined;
};

/** The origin providers of the addons. */
const providers = import.meta.glob<ContainerOriginProvider>('@/addon/*/ddock/plugin/origin/*.ts', { eager: true });

const origins = new WeakMap<FileSystemDirectoryHandle, ContainerOrigin>();

/** Asks the addons where the files of the project come from, and keeps the answer for the folder; no addon knowing it is an error. */
export function defineContainerOrigin(project: string, folder: FileSystemDirectoryHandle): void {
  for (const provider of Object.values(providers)) {
    const origin = provider.originOf(project, folder);
    if (origin) {
      origins.set(folder, origin);
      return;
    }
  }
  throw new Error(`No addon brings the files of the project ${project}.`);
}

/** The origin of the files of the folder, when it has one. */
export function containerOriginOf(folder: FileSystemDirectoryHandle): ContainerOrigin | undefined {
  return origins.get(folder);
}
