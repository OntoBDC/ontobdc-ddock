export type FolderDialogOptions = {
  title: string;
  label: string;
  /** The folders to choose from, by their path in the container, in the order they are shown; "." is the root of the container. */
  folders: string[];
  /** How the root of the container is called. */
  rootLabel: string;
  confirmLabel: string;
  cancelLabel: string;
};

/**
 * Asks the person for one folder of a list, in a modal over the page. It answers the path of the folder when they
 * confirm it, and null when they cancel, press Escape or close the modal in any other way.
 */
export function folderDialog(options: FolderDialogOptions): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const title = document.createElement('h2');
    title.textContent = options.title;
    const list = document.createElement('select');
    list.className = 'entity-editor folder-dialog-list';
    list.size = Math.min(Math.max(options.folders.length, 2), 10);
    list.setAttribute('aria-label', options.label);
    for (const folder of options.folders) {
      const option = document.createElement('option');
      option.value = folder;
      option.textContent = folder === '.' ? options.rootLabel : folder;
      list.append(option);
    }
    list.selectedIndex = 0;
    const actions = document.createElement('div');
    actions.className = 'confirm-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'confirm-dialog-cancel';
    cancel.textContent = options.cancelLabel;
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.className = 'confirm-dialog-confirm';
    confirm.textContent = options.confirmLabel;
    actions.append(cancel, confirm);
    form.append(title, list, actions);
    dialog.append(form);

    let answer: string | null = null;
    form.addEventListener('submit', () => { answer = list.value; });
    // A double click on a folder chooses it.
    list.addEventListener('dblclick', () => { answer = list.value; dialog.close(); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());

    document.body.append(dialog);
    dialog.showModal();
    list.focus();
  });
}
