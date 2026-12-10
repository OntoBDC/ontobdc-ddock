import { controlEditor, type Editor, type EditorOptions } from '@/ontobdc/shared/adapter/editor/editor';

/** Edits a yes or no with a check box; the data source keeps `true` or `false`. */
export default function booleanEditor({ value, label }: EditorOptions): Editor {
  const control = document.createElement('input');
  control.type = 'checkbox';
  control.className = 'entity-editor';
  control.checked = value.trim().toLowerCase() === 'true' || value.trim() === '1';
  control.setAttribute('aria-label', label);
  // A value that was none stays none until the box is touched: an unchecked box is no more `false` than it is none, and the
  // fields the data source has no value for would all be saved as `false` otherwise.
  let touched = false;
  control.addEventListener('change', () => { touched = true; });
  return controlEditor(control, () => (!touched && value.trim() === '' ? '' : control.checked ? 'true' : 'false'), () => true);
}
