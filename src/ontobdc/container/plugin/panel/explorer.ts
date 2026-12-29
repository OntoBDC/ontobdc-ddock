import { onOpenGesture } from '@/ontobdc/shared/adapter/viewport';
import { EXPLORER_PANEL } from '@/ontobdc/shared/adapter/file-action-panel';
import { fileActions } from '@/ontobdc/shared/adapter/file-actions';
import { createActionMenu, runAction, type ActionMenuOption, type ActionMenuTable } from '@/ontobdc/shared/adapter/action-menu';
import { activePanelId, describePanel } from '@/ontobdc/shared/adapter/active-panel';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { tagNodesOf } from '@/ontobdc/shared/adapter/entity-tags';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { DELETE_ICON, DOWNLOAD_ICON, MOVE_ICON, NEW_FOLDER_ICON, NEW_ICON, OPEN_ICON, REFRESH_ICON, RELATE_ICON, RENAME_ICON, UPLOAD_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { createViewToggle } from '@/ontobdc/shared/adapter/view-toggle';
import { alternativeFiles } from '@/ontobdc/shared/adapter/alternative-files';
import { createThumbnails, extensionLabel, isImageFile } from '@/ontobdc/shared/adapter/file-thumbnails';
import { createHistoryView } from '@/ontobdc/shared/adapter/history-view';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { ExplorerGroupId } from '@/ontobdc/shared/domain/model/event';
import { DAY_ENTITY_TYPE, todayAsDate } from '@/ontobdc/shared/domain/model/history';
import type { ExplorerNode } from '@/ontobdc/shared/domain/model/explorer-node';
import { applyTranslations, getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'explorer';

const EXPLORER_GROUPS: Array<{ id: ExplorerGroupId; label: MessageKey }> = [
  { id: 'files', label: 'explorer.group.files' },
  { id: 'tags', label: 'explorer.group.tags' },
  { id: 'history', label: 'explorer.group.history' },
];

/**
 * The actions of an item, in the order its ⋯ menu shows them: one table per
 * group, because a file and an entity do not share the same event.
 */
const ITEM_MENU: Record<ExplorerGroupId, ActionMenuTable> = {
  files: [
    { id: 'open', label: 'explorer.menu.open', icon: OPEN_ICON, event: 'presentation.explorer.file.activated' },
    { id: 'download', label: 'explorer.menu.download', icon: DOWNLOAD_ICON, event: 'presentation.explorer.file.download.requested' },
    { id: 'reload', label: 'explorer.menu.reload', icon: REFRESH_ICON, event: 'presentation.explorer.file.reload.requested' },
    { id: 'relate', label: 'explorer.menu.relate', icon: RELATE_ICON, event: 'presentation.explorer.file.relate.requested' },
    { id: 'rename', label: 'explorer.menu.rename', icon: RENAME_ICON, shortcut: 'explorer.menu.shortcut.rename', event: 'presentation.explorer.file.rename.requested' },
    { id: 'move', label: 'explorer.menu.move', icon: MOVE_ICON, event: 'presentation.explorer.file.move.requested' },
    { id: 'delete', label: 'explorer.menu.delete', icon: DELETE_ICON, shortcut: 'explorer.menu.shortcut.delete', event: 'presentation.explorer.file.delete.requested' },
  ],
  // An entity under a tag opens as it does in the database: in a tab of its own.
  tags: [
    { id: 'open', label: 'explorer.menu.open', icon: OPEN_ICON, event: 'presentation.database.item.opened' },
  ],
  history: [],
};

/**
 * The entry of the menu of a file that has an alternative that is opened in its place: it opens the file itself. A file that has none has no
 * such entry, as what is opened is already the file.
 */
const OPEN_ORIGINAL: ActionMenuOption = { id: 'open-original', label: 'explorer.menu.openOriginal', icon: OPEN_ICON, event: 'presentation.explorer.file.original.requested' };

/** The actions of a group, in the order its ⋯ menu shows them. */
const GROUP_MENU: Record<ExplorerGroupId, ActionMenuTable> = {
  files: [
    { id: 'new-folder', label: 'explorer.menu.newFolder', icon: NEW_FOLDER_ICON, event: 'presentation.explorer.folder.create.requested' },
    { id: 'upload', label: 'explorer.menu.upload', icon: UPLOAD_ICON, event: 'presentation.explorer.file.upload.requested' },
    { id: 'refresh', label: 'explorer.menu.refresh', icon: REFRESH_ICON, event: 'presentation.container.refresh.requested' },
  ],
  tags: [
    { id: 'refresh', label: 'explorer.menu.refresh', icon: REFRESH_ICON, event: 'presentation.container.refresh.requested' },
  ],
  // The only thing the history makes is a day.
  history: [
    { id: 'new', label: 'database.menu.new', icon: NEW_ICON, event: 'presentation.entity.new.requested' },
    { id: 'refresh', label: 'explorer.menu.refresh', icon: REFRESH_ICON, event: 'presentation.container.refresh.requested' },
  ],
};

/** The actions of a directory, in the order its ⋯ menu shows them: it takes folders and uploads, and can be renamed and deleted. */
const DIRECTORY_MENU: ActionMenuTable = [
  { id: 'new-folder', label: 'explorer.menu.newFolder', icon: NEW_FOLDER_ICON, event: 'presentation.explorer.folder.create.requested' },
  { id: 'upload', label: 'explorer.menu.upload', icon: UPLOAD_ICON, event: 'presentation.explorer.file.upload.requested' },
  { id: 'rename', label: 'explorer.menu.rename', icon: RENAME_ICON, shortcut: 'explorer.menu.shortcut.rename', event: 'presentation.explorer.file.rename.requested' },
  { id: 'move', label: 'explorer.menu.move', icon: MOVE_ICON, event: 'presentation.explorer.file.move.requested' },
  { id: 'delete', label: 'explorer.menu.delete', icon: DELETE_ICON, shortcut: 'explorer.menu.shortcut.delete', event: 'presentation.explorer.file.delete.requested' },
];

/** The actions of a tag, which is a directory of the TAGS group: it opens the tab with the entities that have it. */
const TAG_MENU: ActionMenuTable = [
  { id: 'open', label: 'explorer.menu.open', icon: OPEN_ICON, event: 'presentation.explorer.tag.open.requested' },
];

/** The header of every group opens it and publishes its activation. */
const GROUP_HEADER: ActionMenuTable = [
  { id: 'open', label: 'explorer.menu.open', event: 'presentation.explorer.group.activated' },
];

/**
 * Container explorer. Each group owns an independent tree that starts empty and
 * is (re)populated by its own event carrying `{ nodes }`: FILES by
 * `presentation.container.files.found`, TAGS by the entities of the container (the tags they have, and under each tag the entities that have it), and HISTORY by monthly calendars (the current month, two before and two after, and every month with a day saved in `presentation.container.days.found`), where only the saved days can be clicked.
 * The explorer only displays and reports what the user does: a double click or
 * a menu entry publishes `presentation.explorer.file.activated` for a file, and `presentation.database.item.opened` for an entity,
 * and opening a group publishes `presentation.explorer.group.activated`.
 * What those mean is up to the listeners.
 */
export default function makeExplorer(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel';

  const heading = document.createElement('div');
  heading.className = 'section-title explorer-title';
  const headingLabel = document.createElement('span');
  headingLabel.dataset.i18n = 'explorer.title';
  heading.appendChild(headingLabel);
  root.appendChild(heading);

  const moreMenu = createActionMenu(SOURCE);
  // F2 renames and Delete deletes what is selected among the files, as the menu says.
  root.tabIndex = -1;
  root.addEventListener('keydown', (event) => {
    const path = selectedRow?.dataset.path;
    if (!path || !selectedRow?.closest('.tree-group-body') || groupBodies.get('files')?.contains(selectedRow) !== true) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.key === 'F2') eventBus.publish('presentation.explorer.file.rename.requested', SOURCE, { item: path });
    else if (event.key === 'Delete') eventBus.publish('presentation.explorer.file.delete.requested', SOURCE, { item: path });
    else return;
    event.preventDefault();
  });
  let selectedRow: HTMLLIElement | null = null;

  let activated = false;
  const setInactive = (inactive: boolean): void => {
    root.classList.toggle('inactive', inactive);
    root.setAttribute('aria-disabled', inactive ? 'true' : 'false');
    root.inert = inactive;
  };
  const activate = (): void => {
    if (activated) return;
    activated = true;
    setInactive(false);
  };
  setInactive(true);

  /** Whether the files are shown as thumbnails instead of a list. */
  let thumbs = false;
  /** The files as the last `files.found` gave them, to draw them again when the view changes. */
  let filesNodes: ExplorerNode[] = [];
  const thumbnails = createThumbnails();

  /** The menu of a file, with the entry that opens its original after Open when the container has an alternative to open in its place. */
  const fileMenu = async (item: string): Promise<ActionMenuTable> => {
    const folder = ContainerRepository.getInstance().get()?.folder;
    const [open, ...rest] = ITEM_MENU.files;
    const added: ActionMenuOption[] = fileActions(item, EXPLORER_PANEL).map((action) => ({
      id: action.id,
      label: action.label,
      icon: action.icon,
      disabled: action.unavailable?.(item) !== undefined,
      event: 'presentation.explorer.file.action.requested',
      data: { action: action.id },
    }));
    const original: ActionMenuOption[] = folder && (await alternativeFiles(folder)).view(item) !== undefined ? [OPEN_ORIGINAL] : [];
    return [open, ...original, ...added, ...rest];
  };

  const openActionsMenu = async (anchor: HTMLButtonElement, group: ExplorerGroupId, node: ExplorerNode, item: string, isDirectory: boolean): Promise<void> => {
    if (isDirectory && group === 'tags') moreMenu.show(anchor, TAG_MENU, { tag: node.name });
    else if (isDirectory) moreMenu.show(anchor, DIRECTORY_MENU, { path: item, item });
    else moreMenu.show(anchor, group === 'files' ? await fileMenu(item) : ITEM_MENU[group], node.entity ?? { item });
  };

  /** What the tab that is active in the surface shows, as far as the explorer lists it: a file by its path, an entity by its global id. */
  let shown: { path?: string; entityId?: string } = {};

  /**
   * Marks, in the tree, what the active tab shows: the file in the files, the entity wherever it is listed. A tab that
   * shows none of them marks nothing. With `reveal`, the directories that hold what is marked are opened, so that it is seen.
   */
  const markShown = (reveal: boolean): void => {
    root.querySelectorAll('.tree-node.tab-active').forEach((node) => node.classList.remove('tab-active'));
    const rows: HTMLElement[] = shown.entityId !== undefined
      ? [...root.querySelectorAll<HTMLElement>('.tree-node[data-entity]')].filter((row) => row.dataset.entity === shown.entityId)
      : shown.path !== undefined
        ? [...(groupBodies.get('files')?.querySelectorAll<HTMLElement>('.tree-node.file') ?? [])].filter((row) => row.dataset.path === shown.path)
        : [];
    for (const row of rows) {
      row.classList.add('tab-active');
      if (!reveal) continue;
      for (let list = row.closest<HTMLElement>('.tree-children'); list; list = list.parentElement?.closest<HTMLElement>('.tree-children') ?? null) {
        list.hidden = false;
        list.parentElement?.setAttribute('aria-expanded', 'true');
      }
    }
  };

  const show = (id: string | null): void => {
    const { kind, entityId, path } = id === null ? { kind: 'other' as const, entityId: undefined, path: undefined } : describePanel(id);
    shown = kind === 'entity' ? { entityId } : kind === 'file' ? { path } : {};
    markShown(true);
  };

  const select = (row: HTMLLIElement): void => {
    if (selectedRow && selectedRow !== row) selectedRow.classList.remove('selected');
    row.classList.add('selected');
    selectedRow = row;
  };

  /** The path of what is being dragged, while it is. */
  let dragged: string | null = null;
  const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/');
  /** Whether what is dragged can go into the directory (the root of the container is ""): not where it already is, not into itself or what it holds. */
  const canDropInto = (directory: string): boolean =>
    dragged !== null && parentOf(dragged) !== directory && dragged !== directory && !directory.startsWith(`${dragged}/`);
  /** The directory a drop at the element goes into: the directory itself, the one that holds a file, or the root. */
  const dropDirectoryAt = (element: EventTarget | null): string => {
    const node = element instanceof Element ? element.closest<HTMLElement>('li.tree-node') : null;
    if (!node?.dataset.path) return '';
    return node.classList.contains('dir') ? node.dataset.path : parentOf(node.dataset.path);
  };
  /** What shows where the drop goes: the row of the directory, or the whole body of the group for the root. */
  const dropMarkAt = (body: HTMLElement, element: EventTarget | null): Element => {
    const node = element instanceof Element ? element.closest<HTMLElement>('li.tree-node') : null;
    const directory = dropDirectoryAt(element);
    if (!node || directory === '') return body;
    const directoryNode = node.classList.contains('dir') ? node : node.parentElement?.closest<HTMLElement>('li.tree-node.dir');
    return directoryNode?.querySelector(':scope > .tree-row') ?? body;
  };
  const clearDropTarget = (): void => {
    root.querySelectorAll('.drop-target').forEach((marked) => marked.classList.remove('drop-target'));
  };
  /** Marks where a drop at the element goes, and answers it, when it can; else nothing is marked and the drop is not allowed there. */
  const dragOver = (event: DragEvent, directory: string, mark: Element | null): void => {
    if (!canDropInto(directory)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    clearDropTarget();
    mark?.classList.add('drop-target');
  };
  const dropInto = (event: DragEvent, directory: string): void => {
    if (!canDropInto(directory) || dragged === null) return;
    event.preventDefault();
    const item = dragged;
    dragged = null;
    clearDropTarget();
    eventBus.publish('presentation.explorer.file.move.requested', SOURCE, { item, target: directory === '' ? '.' : directory });
  };

  const renderNodes = (
    nodes: ExplorerNode[],
    group: ExplorerGroupId,
    parentPath: string,
    depth: number,
  ): HTMLUListElement => {
    const list = document.createElement('ul');
    list.className = depth === 0 ? 'tree' : 'tree tree-children';
    list.setAttribute('role', depth === 0 ? 'tree' : 'group');
    const asThumbs = group === 'files' && thumbs;
    if (asThumbs) list.classList.add('thumbs');

    for (const node of nodes) {
      const path = parentPath ? `${parentPath}/${node.name}` : node.name;
      const isDirectory = node.children !== undefined;

      const item = document.createElement('li');
      item.className = isDirectory ? 'tree-node dir' : 'tree-node file';
      item.dataset.path = path;
      if (node.entity) item.dataset.entity = node.entity.id;
      item.setAttribute('role', 'treeitem');
      if (isDirectory) item.setAttribute('aria-expanded', 'false');

      const row = document.createElement('div');
      row.className = 'tree-row';
      row.style.setProperty('--depth', String(depth));
      // A file or directory of the files is dragged into a directory to move it there.
      if (group === 'files') {
        row.draggable = true;
        row.addEventListener('dragstart', (event) => {
          dragged = path;
          event.dataTransfer?.setData('text/plain', path);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          dragged = null;
          clearDropTarget();
        });
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = isDirectory ? 'tree-item dir' : 'tree-item';
      if (asThumbs && !isDirectory) {
        // A tile: the image when the file is one, else its extension, and the name under it.
        button.classList.add('thumb');
        const picture = document.createElement('span');
        picture.className = 'thumb-image';
        const name = document.createElement('span');
        name.className = 'thumb-name';
        name.textContent = node.name;
        if (isImageFile(path)) thumbnails.show(path, picture);
        else picture.textContent = extensionLabel(path);
        button.append(picture, name);
        button.title = node.name;
      } else {
        button.textContent = node.name;
      }

      const more = document.createElement('button');
      more.className = 'tree-more';
      more.type = 'button';
      more.dataset.item = path;
      more.setAttribute('aria-label', translate('explorer.moreActions', { item: path }));
      more.textContent = '⋯';

      const children = isDirectory ? renderNodes(node.children ?? [], group, path, depth + 1) : null;
      if (children) children.hidden = true;

      button.addEventListener('click', () => {
        if (children) {
          children.hidden = !children.hidden;
          item.setAttribute('aria-expanded', String(!children.hidden));
        }
        select(item);
        moreMenu.close();
      });

      // A tag opens with a double click, as an entity does; on a phone a tap expands it, and the menu of its actions opens it.
      if (isDirectory && group === 'tags') {
        button.addEventListener('dblclick', () => {
          select(item);
          runAction(SOURCE, TAG_MENU, 'open', { tag: node.name });
        });
      }

      if (!isDirectory && ITEM_MENU[group].length > 0) {
        onOpenGesture(button, () => {
          select(item);
          runAction(SOURCE, ITEM_MENU[group], 'open', node.entity ?? { item: path });
        });
      }

      more.addEventListener('click', (event) => {
        event.stopPropagation();
        if (moreMenu.isOpen()) { moreMenu.close(); return; }
        // What the container says of the alternatives of the file is read before the menu opens; if it cannot be read, that is what is told.
        openActionsMenu(more, group, node, path, isDirectory).catch((error: unknown) => {
          console.error('The menu of the file could not be opened.', error);
          eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: `The menu of ${path} could not be opened: ${error instanceof Error ? error.message : String(error)}` });
        });
      });

      // Only a directory of the files takes uploads, and only an item with actions has a menu.
      const hasMenu = isDirectory ? group === 'files' || group === 'tags' : ITEM_MENU[group].length > 0;
      row.append(...(hasMenu ? [button, more] : [button]));
      item.appendChild(row);
      if (children) item.appendChild(children);
      list.appendChild(item);
    }
    return list;
  };

  const groupBodies = new Map<ExplorerGroupId, HTMLDivElement>();

  const renderGroup = (group: ExplorerGroupId, nodes: ExplorerNode[]): void => {
    const body = groupBodies.get(group);
    if (!body) return;
    if (selectedRow && body.contains(selectedRow)) selectedRow = null;
    moreMenu.close();
    if (group === 'files') filesNodes = nodes;
    if (nodes.length === 0) {
      const key: MessageKey = group === 'tags' ? 'explorer.tags.empty' : 'explorer.empty';
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = key;
      empty.textContent = translate(key);
      body.replaceChildren(empty);
    } else {
      body.replaceChildren(renderNodes(nodes, group, '', 0));
    }
    // The tree was drawn again: what the active tab shows is marked in it again.
    markShown(true);
  };

  const historyView = createHistoryView(SOURCE);

  // One group open at a time.
  const sections = new Map<ExplorerGroupId, HTMLDetailsElement>();
  EXPLORER_GROUPS.forEach((group, index) => {
    const section = document.createElement('details');
    section.open = index === 0;
    const summary = document.createElement('summary');
    const label = document.createElement('span');
    label.className = 'tree-group-label';
    label.dataset.i18n = group.label;
    summary.appendChild(label);

    // The files can be shown as a list or as thumbnails: the button is green while they are thumbnails.
    if (group.id === 'files') {
      const view = createViewToggle({
        className: 'tree-group-view',
        thumbs,
        onChange: (next) => {
          thumbs = next;
          renderGroup('files', filesNodes);
        },
      });
      summary.appendChild(view.element);
    }

    const menu = GROUP_MENU[group.id];
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'tree-group-more';
    more.dataset.group = group.id;
    more.setAttribute('aria-label', translate('database.group.actions', { group: translate(group.label) }));
    more.addEventListener('click', (event) => {
      event.stopPropagation();
      if (moreMenu.isOpen()) { moreMenu.close(); return; }
      moreMenu.show(more, menu, group.id === 'history' ? { entityType: DAY_ENTITY_TYPE, values: { date: todayAsDate() } } : { path: '' });
    });
    summary.appendChild(more);
    section.appendChild(summary);

    summary.addEventListener('click', (event) => {
      event.preventDefault();
      if (section.open) return;
      for (const other of sections.values()) other.open = false;
      section.open = true;
      runAction(SOURCE, GROUP_HEADER, 'open', { group: group.id });
    });

    const body = document.createElement('div');
    body.className = 'tree-group-body';
    // What is dragged in the files goes into the directory it is dropped on, the one that holds the file it is dropped on, or the root.
    if (group.id === 'files') {
      body.addEventListener('dragover', (event) => dragOver(event, dropDirectoryAt(event.target), dropMarkAt(body, event.target)));
      body.addEventListener('dragleave', (event) => {
        if (!(event.relatedTarget instanceof Node) || !body.contains(event.relatedTarget)) clearDropTarget();
      });
      body.addEventListener('drop', (event) => dropInto(event, dropDirectoryAt(event.target)));
      // The title of the group is the root of the container.
      summary.addEventListener('dragover', (event) => dragOver(event, '', summary));
      summary.addEventListener('dragleave', clearDropTarget);
      summary.addEventListener('drop', (event) => dropInto(event, ''));
    }
    section.appendChild(body);
    root.appendChild(section);
    groupBodies.set(group.id, body);
    sections.set(group.id, section);
    if (group.id === 'history') body.appendChild(historyView.element);
    else renderGroup(group.id, []);
  });

  applyTranslations(root);

  const nodesOf = (payload: { nodes?: ExplorerNode[] } | undefined): ExplorerNode[] =>
    Array.isArray(payload?.nodes) ? payload.nodes : [];

  const repository = EntityRepository.getInstance();
  const renderTags = (): void => renderGroup('tags', tagNodesOf(repository.all()));
  renderTags();

  const unsubscribers = [
    eventBus.subscribe('presentation.container.local.opened', activate),
    eventBus.subscribe('presentation.container.remote.opened', activate),
    eventBus.subscribe('presentation.container.state.reported', ({ payload }) => {
      if (payload?.container) activate();
    }),
    eventBus.subscribe('presentation.container.files.found', (event) => renderGroup('files', nodesOf(event.payload))),
    // The tags come from the entities the container holds: they are drawn again whenever those are read.
    eventBus.subscribe('presentation.container.entities.found', renderTags),
    eventBus.subscribe('presentation.container.entity.found', renderTags),
    // What the tab that becomes active shows is marked in the tree, so that it is there when the person comes back to the explorer.
    eventBus.subscribe('presentation.main.panel.activated', ({ payload }) => {
      if (payload?.container === 'surface') show(payload.id);
    }),
    // Translate in place so populated trees and the selection survive a locale switch.
    onLocaleChange(() => {
      applyTranslations(root);
      root.querySelectorAll<HTMLButtonElement>('.tree-more').forEach((button) => {
        button.setAttribute('aria-label', translate('explorer.moreActions', { item: button.dataset.item ?? '' }));
      });
    }),
  ];

  // A tab may already be active by the time the panel mounts.
  show(activePanelId());

  // A container may already be open by the time the panel mounts; ask for the
  // current state so the panel does not stay locked forever.
  eventBus.publish('presentation.container.state.requested', SOURCE);

  return {
    element: root,
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      thumbnails.dispose();
      historyView.dispose();
      moreMenu.close();
      root.remove();
    },
  };
}
