import { isMobile } from '@/ontobdc/shared/adapter/viewport';

/**
 * One entry of a ⋯ menu; a `disabledReason` disables it and says why, under its label.
 * An entry with `children` is a branch: it runs nothing itself, and a click expands
 * (or folds) its children right under it.
 */
export type MenuAction = {
  id: string;
  label: string;
  /** The SVG markup of a small outline icon shown at the left of the label. */
  icon?: string;
  shortcut?: string;
  disabled?: boolean;
  disabledReason?: string;
  run: () => void;
  children?: MenuAction[];
};

export type MoreMenu = {
  /**
   * Opens the menu under `anchor`, closing any other the same instance has open. With `above` it opens over the anchor instead,
   * for an anchor at the foot of the screen; in either case it goes to the other side when there is no room on the one asked for.
   */
  show(anchor: HTMLElement, actions: MenuAction[], placement?: { above: boolean }): void;
  close(): void;
  isOpen(): boolean;
};

/**
 * The popup menu a ⋯ button opens, shared by the trees. One instance keeps one
 * menu open at a time; it closes on a click anywhere else and on Escape.
 */
export function createMoreMenu(): MoreMenu {
  let open: { menu: HTMLDivElement; cleanup: () => void } | null = null;

  const close = (): void => {
    if (!open) return;
    open.cleanup();
    open.menu.remove();
    open = null;
  };

  const show = (anchor: HTMLElement, actions: MenuAction[], placement: { above: boolean } = { above: false }): void => {
    close();
    const menu = document.createElement('div');
    menu.className = 'tree-more-menu';
    menu.setAttribute('role', 'menu');
    const addRow = (act: MenuAction, depth: number, parentRow?: HTMLButtonElement): HTMLButtonElement => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = depth > 0 ? 'tree-more-menu-item child' : 'tree-more-menu-item';
      row.setAttribute('role', 'menuitem');
      row.dataset.action = act.id;
      row.disabled = act.disabled === true;
      if (parentRow) row.hidden = true;
      const labelSpan = document.createElement('span');
      labelSpan.className = 'tree-more-menu-label';
      if (act.icon) {
        const icon = document.createElement('span');
        icon.className = 'tree-more-menu-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = act.icon;
        labelSpan.append(icon, document.createTextNode(act.label));
      } else {
        labelSpan.textContent = act.label;
      }
      row.appendChild(labelSpan);
      if (act.disabledReason) {
        row.disabled = true;
        row.title = act.disabledReason;
        const reason = document.createElement('span');
        reason.className = 'tree-more-menu-reason';
        reason.textContent = act.disabledReason;
        labelSpan.appendChild(reason);
      }
      if (act.shortcut) {
        const sc = document.createElement('span');
        sc.className = 'tree-more-menu-shortcut';
        sc.textContent = act.shortcut;
        row.appendChild(sc);
      }
      menu.appendChild(row);
      if (act.children) {
        row.classList.add('branch');
        row.setAttribute('aria-haspopup', 'menu');
        row.setAttribute('aria-expanded', 'false');
        const children = act.children.map((child) => addRow(child, depth + 1, row));
        row.addEventListener('click', (me) => {
          if (row.disabled) return;
          me.stopPropagation();
          const expand = row.getAttribute('aria-expanded') !== 'true';
          row.setAttribute('aria-expanded', String(expand));
          for (const child of children) child.hidden = !expand;
        });
        return row;
      }
      row.addEventListener('click', (me) => {
        if (row.disabled) return;
        me.stopPropagation();
        close();
        act.run();
      });
      return row;
    };
    for (const act of actions) addRow(act, 0);
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    const margin = 8;
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    // Under the anchor, or over it when that is asked for or there is no room below, and on the other side when there is no room on that one.
    const below = rect.bottom + 2;
    const above = rect.top - menu.offsetHeight - 2;
    const fitsBelow = below + menu.offsetHeight + margin <= height;
    const fitsAbove = above >= margin;
    const top = placement.above ? (fitsAbove ? above : below) : (fitsBelow ? below : Math.max(margin, above));
    menu.style.top = `${top + window.scrollY}px`;
    if (isMobile()) {
      // On a phone the menu opens in the middle of the screen, across, and stays inside it.
      menu.style.left = `${Math.max(margin, (width - menu.offsetWidth) / 2) + window.scrollX}px`;
      menu.style.maxWidth = `${width - 2 * margin}px`;
    } else {
      // Aligned with the anchor, and not past the right edge of the screen.
      menu.style.left = `${Math.max(margin, Math.min(rect.left, width - menu.offsetWidth - margin)) + window.scrollX}px`;
    }
    const onDocClick = (e: MouseEvent): void => {
      if (!(e.target instanceof Node)) return;
      if (menu.contains(e.target) || anchor.contains(e.target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDocClick, true);
    document.addEventListener('keydown', onKey, true);
    const cleanup = (): void => {
      document.removeEventListener('mousedown', onDocClick, true);
      document.removeEventListener('keydown', onKey, true);
    };
    open = { menu, cleanup };
  };

  return { show, close, isOpen: () => open !== null };
}
