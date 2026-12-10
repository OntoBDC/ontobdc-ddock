import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { crateFilePaths, pathsToTree } from '@/ontobdc/shared/adapter/container-format';
import type { ExplorerNode } from '@/ontobdc/shared/domain/model/explorer-node';

const CRATE_PATH = '.__ontobdc__/ro-crate-metadata.json';

/** The tree the explorer shows for the container as it is now: the files its RO-Crate lists, and nothing else; the folder is not read. */
export async function containerTree(folder: FileSystemDirectoryHandle): Promise<ExplorerNode[]> {
  const crate = await ContainerFileRepository.of(folder).text(CRATE_PATH);
  return pathsToTree(crateFilePaths(crate));
}
