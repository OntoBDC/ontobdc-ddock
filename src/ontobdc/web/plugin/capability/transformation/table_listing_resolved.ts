import { keepApplied } from '@/ontobdc/shared/adapter/facade-labels';
import { GROUP_TABLE_MACHINE, tableAndFacade } from '@/ontobdc/shared/adapter/facade-table';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Per table panel: what stops the roles from being kept, replaced when the tab is set up again. */
const watching = new WeakMap<HTMLElement, () => void>();

/**
 * Marks the cells of the table with what the facade says their field is in the card of a listing on a small screen
 * (`data-listing`: `title` or `summary`), and the table as having been told, so that the mobile layout shows the cards
 * of the facade and not what the table drew. A field the facade gives no role has no mark and is not in the card. It is
 * kept when the table is drawn again.
 */
export class TableListingResolvedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.web.plugin.capability.transformation.target.table_listing_resolved',
    description: 'Mark the cells of the table with the role the facade gives their field in the card of a listing on a small screen.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const { panel, facade } = tableAndFacade(context);
    const roles = new Map(facade.fields.flatMap((field) => (field.listing ? [[field.identifier, field.listing] as const] : [])));

    await keepApplied(panel, watching, () => {
      for (const table of panel.querySelectorAll<HTMLElement>('table.entity-table')) {
        table.dataset.listing = 'resolved';
        for (const cell of table.querySelectorAll<HTMLElement>('[data-field]')) {
          const role = roles.get(cell.dataset.field ?? '');
          if (role) cell.dataset.listing = role;
          else delete cell.dataset.listing;
        }
      }
    });

    context.etl.write(GROUP_TABLE_MACHINE, context.requestId, context.state, {
      phase: 'done',
      entity: { id: context.parameters.id, panelId: context.parameters.panelId },
      result: { listing: Object.fromEntries(roles) },
    });
  }
}
