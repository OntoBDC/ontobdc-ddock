/** A geometry of an entity: its identifier, which stays while the others come and go, its well-known text, the shape it was made as, and how it is drawn. */
export type EntityGeometry = { id: string; wkt: string; shape: string | null; stroke: string | null; stroke_width: number | null; fill: string | null };

/** `geometries` is, for a field of geometries, what each of its values is besides the text: one for each value, in the same order. */
export type EntityField = { name: string; labels: Record<string, string>; editable: boolean; values: string[]; geometries?: EntityGeometry[]; /** The values are the global ids of entities of the container. */ referencesEntities?: boolean; /** The block of the tab the field goes in, with this title (the property set of an IFC property); none for a field that goes with the others. */ group?: string; /** What titles that block in each language (`labels` of the set), when the title is the name of an IFC set and not what the person reads; the block is keyed by `group` all the same. */ groupLabels?: Record<string, string>; /** The datatype the field is edited as (an XML Schema datatype), for a field the entity says is editable and the facade does not declare. */ datatype?: string; /** The values the field takes, when it takes one of a list. */ options?: string[] };

/** One entity of a dataset, as `ontobdc container --entity` tells it: its fields are whatever its data source holds. */
export type EntityItem = { id: string; name: string; type: string; fields: EntityField[] };

/**
 * One group of the database panel: a dataset of the container's container, with
 * the entities its data sources hold. `id` is the dataset's path in the
 * container, `title` its name, `entityTypes` the entity types it declares.
 */
export type EntityGroup = { id: string; title: string; entityTypes: string[]; items: EntityItem[]; /** The entities of the group are made for another entity (the framework of a work stream): they are not offered to be chosen among the others. */ owned?: boolean; /** The table of the group has a `+` at its foot, which asks for a new entity of the group (`presentation.table.row.add.requested`); what makes it is up to whoever listens. */ addable?: boolean; /** The table of the group has a `+` at the right of its header, which asks for the properties it can add as a column (`presentation.table.columns.requested`). */ addableColumns?: boolean; /** What the group is called in each language (by lower-case tag), when it is not named by its `title` alone: the tab of its table is titled with it. */ labels?: Record<string, string> };

/**
 * One entity of a tree, with the entities below it, as `ontobdc container --entity <type> --tree`
 * tells it: `iri` is the resource it is in the graph (null when its data source gives it none),
 * `id` its global id, and `dataset` the path of the dataset that keeps it, which is not always the
 * dataset of its parent.
 */
export type EntityTreeNode = {
  iri: string | null;
  id: string;
  name: string;
  type: string;
  dataset: string;
  children: EntityTreeNode[];
};
