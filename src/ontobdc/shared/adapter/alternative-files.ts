import { Parser, type Quad } from 'n3';
import { ContainerFileRepository } from '@/ontobdc/shared/adapter/container-file-repository';
import { documentPath } from '@/ontobdc/shared/adapter/document-iri';

/** The hidden dataset where a container keeps the converted copies of its files, and the triples that describe them. */
const DATASET = '.__alternative_files__';
const TRIPLE_FILES: readonly string[] = ['alternative_view.ttl', 'alternative_thumbnail.ttl'];

const OBDC = 'http://datacenter.app.br/ontology/tool/ontobdc/core/ns.ttl#';
const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const ALTERNATIVE_FILE = `${OBDC}AlternativeFile`;
const MODES = { [`${OBDC}View`]: 'view', [`${OBDC}Thumbnail`]: 'thumbnail' } as const;

/** What an alternative file is used for in place of the document: to open it, or to stand for it in a list. */
export type AlternativeMode = (typeof MODES)[keyof typeof MODES];

type Alternative = { path: string; weight: number };

/**
 * The alternative files of the documents of a container, as its hidden dataset says them with triples: for each document, the
 * copies that can be used in place of it, in the mode view or in the mode thumbnail, each with how much it weighs, in bytes.
 */
export class AlternativeFiles {
  private readonly alternatives = new Map<string, Alternative[]>();

  /** The path in the container of the lightest copy of the document in the mode, or none when it has none. */
  lightest(mode: AlternativeMode, path: string): string | undefined {
    return this.alternatives.get(`${mode}\u0000${path}`)?.reduce((best, candidate) => (candidate.weight < best.weight ? candidate : best)).path;
  }

  /** The copy to open in place of the document. */
  view(path: string): string | undefined {
    return this.lightest('view', path);
  }

  /** The small image that stands for the document in a list. */
  thumbnail(path: string): string | undefined {
    return this.lightest('thumbnail', path);
  }

  /**
   * Takes in what a file of triples says.
   *
   * Raises:
   *   Error: an alternative file that is not a document of the container, has no mode that is known, no original or not one weight.
   */
  add(turtle: string): void {
    const quads: Quad[] = new Parser().parse(turtle);
    const files = new Set(quads.filter((quad) => quad.predicate.value === RDF_TYPE && quad.object.value === ALTERNATIVE_FILE).map((quad) => quad.subject.value));
    for (const file of files) {
      const about = quads.filter((quad) => quad.subject.value === file);
      const path = documentPath(file);
      if (path === undefined) throw new Error(`The alternative file ${file} is not a document of a container.`);
      const modes = about.filter((quad) => quad.predicate.value === `${OBDC}alternativeMode`).map((quad) => MODES[quad.object.value as keyof typeof MODES]);
      if (modes.length !== 1 || modes[0] === undefined) throw new Error(`The alternative file ${file} has not one known mode.`);
      const weights = about.filter((quad) => quad.predicate.value === `${OBDC}weight`).map((quad) => Number(quad.object.value));
      if (weights.length !== 1 || !Number.isInteger(weights[0]) || weights[0] < 0) throw new Error(`The alternative file ${file} has not one weight in bytes.`);
      const originals = about.filter((quad) => quad.predicate.value === `${OBDC}alternativeOf`).map((quad) => documentPath(quad.object.value));
      if (originals.length === 0 || originals.includes(undefined)) throw new Error(`The alternative file ${file} is an alternative of no document of a container.`);
      for (const original of originals as string[]) {
        const key = `${modes[0]}\u0000${original}`;
        this.alternatives.set(key, [...(this.alternatives.get(key) ?? []), { path, weight: weights[0] }]);
      }
    }
  }
}

const known = new WeakMap<FileSystemDirectoryHandle, { stamp: string; files: AlternativeFiles }>();

/**
 * The alternative files of the container in the folder. What the triples say is read again only when their files changed, which
 * the size and the time of the change tell, so a job that cataloged more files is seen without waiting. A container with no
 * triples has no alternative files.
 */
export async function alternativeFiles(folder: FileSystemDirectoryHandle): Promise<AlternativeFiles> {
  const repository = ContainerFileRepository.of(folder);
  const present: Array<{ file: File; path: string }> = [];
  for (const name of TRIPLE_FILES) {
    const path = `${DATASET}/payload/triple/${name}`;
    if (await repository.exists(path)) present.push({ file: await repository.file(path), path });
  }

  const stamp = present.map(({ file, path }) => `${path}:${file.size}:${file.lastModified}`).join('|');
  const cached = known.get(folder);
  if (cached?.stamp === stamp) return cached.files;

  const files = new AlternativeFiles();
  for (const { file } of present) files.add(await file.text());
  known.set(folder, { stamp, files });
  return files;
}
