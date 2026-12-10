import { entityLink } from '@/ontobdc/shared/adapter/entity-link';

const MENTION_OPEN = '[[entity:';
const MENTION_CLOSE = ']]';
const ACTION_OPEN = '[[action:';
/**
 * What is strong, between two `**`, a mention of an entity: its id, a bar and the name it was mentioned with, or a mention of an
 * action: its name, a colon, its argument, a bar and the label of the link that does it.
 */
const MARKUP = /\*\*(.+?)\*\*|\[\[entity:([^|\]]+)\|(.+?)\]\]|\[\[action:(\w+):([^|\]]+)\|(.+?)\]\]/gs;

/** What a link of a message does when it is clicked or tapped, by the name of the action: it is given the argument the link was written with. */
const ACTIONS = new Map<string, (argument: string) => void>();

/**
 * Makes a link of a message able to do something that only the one who registers it knows how to do (an addon, for what it
 * brings): a message names it by `actionMention`, and a click on the link, or a tap on a phone, runs it.
 *
 * Raises:
 *   Error: an action is already registered with this name.
 */
export function registerMessageAction(name: string, run: (argument: string) => void): void {
  if (ACTIONS.has(name)) throw new Error(`The message action "${name}" is already registered.`);
  ACTIONS.set(name, run);
}

/**
 * How a message offers an action: the link with the label, which runs the action registered with this name, given the argument.
 *
 * Raises:
 *   Error: the name is not a word, or the argument or the label holds what would end the mention before its time.
 */
export function actionMention(name: string, argument: string, label: string): string {
  if (!/^\w+$/.test(name)) throw new Error(`The name "${name}" of a message action is not a word.`);
  if (argument.includes('|') || argument.includes(MENTION_CLOSE)) throw new Error(`The argument "${argument}" of the action ${name} cannot be written in a message.`);
  if (label.includes(MENTION_CLOSE)) throw new Error(`The label "${label}" of the action ${name} cannot be written in a message: it holds ${MENTION_CLOSE}.`);
  return `${ACTION_OPEN}${name}:${argument}|${label}${MENTION_CLOSE}`;
}

/**
 * How a message names an entity of the container: the assistant draws it as a link that opens the entity in a tab, as a click on
 * it in the menu does. It is what a parameter of a message that stands for an entity is filled with, in place of its name.
 *
 * Raises:
 *   Error: the name holds the text that closes a mention, which would end it before its time.
 */
export function entityMention(id: string, name: string): string {
  if (name.includes(MENTION_CLOSE)) throw new Error(`The name "${name}" of the entity ${id} cannot be written in a message: it holds ${MENTION_CLOSE}.`);
  if (id.includes('|') || id.includes(MENTION_CLOSE)) throw new Error(`The id "${id}" of an entity cannot be written in a message.`);
  return `${MENTION_OPEN}${id}|${name}${MENTION_CLOSE}`;
}

/**
 * The text of a message as nodes: what is between two `**` is strong, a mention of an entity is the link to it, a mention of an
 * action is the link that does it, and nothing else is read as markup. The nodes are made one by one, so the text is never taken for HTML. An entity the container no longer shows
 * has no link: it is named in plain text, with the name it was mentioned with.
 *
 * Raises:
 *   Error: the text mentions an action no one registered.
 */
export function messageNodes(text: string): Node[] {
  const nodes: Node[] = [];
  let from = 0;
  for (const match of text.matchAll(MARKUP)) {
    if (match.index > from) nodes.push(document.createTextNode(text.slice(from, match.index)));
    if (match[1] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[1];
      nodes.push(strong);
    } else if (match[4] !== undefined) {
      nodes.push(actionLink(match[4], match[5], match[6]));
    } else {
      nodes.push(entityLink(match[2]) ?? document.createTextNode(match[3]));
    }
    from = match.index + match[0].length;
  }
  if (from < text.length) nodes.push(document.createTextNode(text.slice(from)));
  return nodes;
}

function actionLink(name: string, argument: string, label: string): HTMLAnchorElement {
  const run = ACTIONS.get(name);
  if (!run) throw new Error(`The message mentions the action "${name}", which no one registered.`);
  const link = document.createElement('a');
  link.className = 'entity-reference-link';
  link.href = '#';
  link.textContent = label;
  link.addEventListener('click', (event) => {
    event.preventDefault();
    run(argument);
  });
  return link;
}
