import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { pickImage, serializeImage } from '@/ontobdc/shared/adapter/image-serialization';
import { notify } from '@/ontobdc/shared/adapter/notice';
import type { VisualizationContext, VisualizationResult } from '@/ontobdc/shared/domain/model/visualization';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'serialized-image';

/**
 * The visualization of an image kept in the field itself, as a `data:image/…` URI: no file is put in the container. It is
 * drawn beside the fields, at the right of the tab, with a button that picks an image on the computer of the person, cuts it
 * to a small square and saves it in the field, and one that empties the field, both with `presentation.entity.save.requested`.
 *
 * Raises:
 *   Error: the field holds a value that is not a serialized image.
 */
export default function serializedImage(context: VisualizationContext): VisualizationResult {
  const [value] = context.values;
  if (value !== undefined && !value.startsWith('data:image/')) throw new Error('The field holds a value that is not a serialized image.');

  // The field is the one the facade gives this visualization to; its identifier is `photo`.
  const entityId = context.entityId;
  const element = document.createElement('div');
  element.className = 'entity-photo';

  let saving = false;
  const save = (photo: string): void => {
    saving = true;
    draw();
    eventBus.publish('presentation.entity.save.requested', SOURCE, { id: entityId!, changes: { photo } });
  };

  const button = (label: string, run: () => void): HTMLButtonElement => {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'entity-photo-action';
    action.textContent = label;
    action.disabled = saving;
    action.addEventListener('click', run);
    return action;
  };

  const choose = async (): Promise<void> => {
    try {
      const file = await pickImage();
      if (file) save(await serializeImage(file));
    } catch (error) {
      notify(translate('photo.failed', { message: error instanceof Error ? error.message : String(error) }), 'error');
    }
  };

  const draw = (): void => {
    element.dataset.saving = String(saving);
    const parts: HTMLElement[] = [];
    if (value !== undefined) {
      const image = document.createElement('img');
      image.src = value;
      image.alt = translate('photo.alt');
      parts.push(image);
    }
    if (entityId) {
      const actions = document.createElement('div');
      actions.className = 'entity-photo-actions';
      actions.append(button(translate(value === undefined ? 'photo.add' : 'photo.change'), () => { void choose(); }));
      if (value !== undefined) actions.append(button(translate('photo.remove'), () => save('')));
      parts.push(actions);
    }
    element.replaceChildren(...parts);
  };

  // When the save works, the tab draws its fields again and this is replaced; only a failure comes back here.
  const unsubscribe = eventBus.subscribe('presentation.entity.save.failed', ({ payload }) => {
    if (payload?.id !== entityId || !saving) return;
    saving = false;
    draw();
  });
  draw();

  return {
    element,
    handled: [...context.values],
    aside: true,
    dispose: () => {
      unsubscribe();
      element.remove();
    },
  };
}
