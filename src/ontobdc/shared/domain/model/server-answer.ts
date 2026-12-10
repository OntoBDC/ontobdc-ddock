/** The layouts of the application a message is for. */
export const SERVER_MESSAGE_DEVICES = ['desktop', 'mobile'] as const;
export type ServerMessageDevice = (typeof SERVER_MESSAGE_DEVICES)[number];

/** What the server suggests the person may run, a button under its message: what it says, and the line of the command it runs. */
export type ServerSuggestion = { label: string; commandLine: string };

/**
 * A message the server asks the assistant to say: its text, the layouts it is for (a message may be for both), whether it
 * says something went wrong, and the commands it suggests running, as buttons under it.
 */
export type ServerMessage = { text: string; devices: ServerMessageDevice[]; failed?: boolean; suggestions?: ServerSuggestion[] };

/**
 * What a server answers a command with, as it comes: the JSON the command answered in `data`, the exit code of the command in
 * `code`, the language of the answer in `lang` and the messages for the assistant to say in `messages`. Whatever else the server
 * sends is kept, for the listeners that know it.
 */
export type ServerAnswer = {
  data: unknown;
  code: number;
  lang: string;
  messages: ServerMessage[];
  [key: string]: unknown;
};
