import type { Editor, EditorOptions } from '@/ontobdc/shared/adapter/editor/editor';

const SEPARATOR = '|';

/**
 * Edits a field that takes several of a few values, each with a box to mark. A value it has now that is not one of the options
 * stays on the list. The value is the ones marked, in the order of the list, separated by `|` as the data source holds them.
 */
export default function multipleChoiceEditor({ value, label, options = [], optionLabels = {} }: EditorOptions): Editor {
  const chosen = value.split(SEPARATOR).map((item) => item.trim()).filter(Boolean);
  const listeners: Array<() => void> = [];

  const root = document.createElement('div');
  root.className = 'entity-choices-editor';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', label);

  const boxes = [...options, ...chosen.filter((item) => !options.includes(item))].map((option) => {
    const entry = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = option;
    box.checked = chosen.includes(option);
    box.addEventListener('change', () => listeners.forEach((listener) => listener()));
    entry.append(box, optionLabels[option] ?? option);
    root.append(entry);
    return box;
  });

  return {
    element: root,
    value: () => boxes.filter((box) => box.checked).map((box) => box.value).join(SEPARATOR),
    isValid: () => true,
    onChange: (listener) => { listeners.push(listener); },
  };
}
