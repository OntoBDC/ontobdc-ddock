import type { EntityField } from '@/ontobdc/shared/domain/model/entity';

/**
 * What names a field of an entity in its tab: its name, and its group when it has one, as two groups may have a field of
 * the same name. It is the key of the changes a save carries.
 */
export const fieldKey = (field: EntityField): string => (field.group ? `${field.group}.${field.name}` : field.name);
