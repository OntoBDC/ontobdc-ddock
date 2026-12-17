const RELATIONSHIP = /<Relationship\b[^>]*>/g;
const ATTRIBUTE = (name: string): RegExp => new RegExp(`\\b${name}="([^"]*)"`);

/** The path of `target`, which is from the root of the package (it begins with `/`), as it is written from the folder `from`. */
function relativeTo(from: string, target: string): string {
  const base = from.split('/').filter(Boolean);
  const goal = target.split('/').filter(Boolean);
  while (base.length > 0 && goal.length > 1 && base[0] === goal[0]) {
    base.shift();
    goal.shift();
  }
  return [...base.map(() => '..'), ...goal].join('/');
}

/**
 * A workbook whose relationships name their parts from the root of the package (`Target="/xl/tables/table1.xml"`, as the program that writes the InfoBIM sheet and
 * many libraries do, and the specification allows) written as the ones Excel writes (`../tables/table1.xml`), which is the only way the reader of the workbook finds
 * a table, a drawing or a picture of a sheet. A workbook that has no such relationship is returned as it is.
 */
export async function relativeRelationships(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  let changed = false;
  for (const path of Object.keys(zip.files)) {
    const folder = path.match(/^(.*)\/_rels\/[^/]+\.rels$/);
    if (!folder) continue;
    const xml = await zip.file(path)!.async('string');
    const rewritten = xml.replace(RELATIONSHIP, (tag) => {
      const target = tag.match(ATTRIBUTE('Target'))?.[1];
      if (target === undefined || !target.startsWith('/') || /\bTargetMode="External"/.test(tag)) return tag;
      return tag.replace(ATTRIBUTE('Target'), `Target="${relativeTo(folder[1], target)}"`);
    });
    if (rewritten !== xml) {
      zip.file(path, rewritten);
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: 'arraybuffer' }) : bytes;
}
