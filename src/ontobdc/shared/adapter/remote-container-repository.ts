import { personHeaders } from '@/ontobdc/shared/adapter/person-headers';
import { AccessTokenRepository } from '@/ontobdc/shared/adapter/access-token';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { SERVER_MESSAGE_DEVICES, type ServerAnswer } from '@/ontobdc/shared/domain/model/server-answer';
import type { RemoteContainerEntry } from '@/ontobdc/shared/domain/model/remote-container';
import type { FeatureMessage, PythonFeatureDevice, PythonFeatureEnvironment } from '@/ontobdc/shared/domain/model/python-command';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isMessage = (item: unknown): boolean =>
  isRecord(item)
  && typeof item.text === 'string'
  && Array.isArray(item.devices) && item.devices.every((device) => (SERVER_MESSAGE_DEVICES as readonly unknown[]).includes(device))
  && (item.failed === undefined || typeof item.failed === 'boolean')
  && (item.suggestions === undefined || (Array.isArray(item.suggestions) && item.suggestions.every(isSuggestion)));

const isSuggestion = (item: unknown): boolean =>
  isRecord(item) && typeof item.label === 'string' && item.label.trim() !== '' && typeof item.commandLine === 'string' && item.commandLine.trim() !== '';

const isMessages = (value: unknown): boolean => Array.isArray(value) && value.every(isMessage);

/** What the server is asked of the feature ontology: the event, the layout, the environment, the language and the placeholders of the texts. */
export type FeatureMessageQuestion = {
  identifier: string;
  device: PythonFeatureDevice;
  environment: PythonFeatureEnvironment;
  language: string;
  parameters: Record<string, string>;
};

const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

/** A message of the ontology as the server writes it: the keys of what each option offers are the ones of `first_message`, in snake_case. */
type ServerFeatureOption = { label: string; icon: string; event: string; initially_enabled: boolean; enabled_after: string[]; disabled_after: string[] };
type ServerFeatureMessage = { text: string; options: ServerFeatureOption[] };

const isFeatureOption = (item: unknown): item is ServerFeatureOption =>
  isRecord(item)
  && typeof item.label === 'string' && typeof item.icon === 'string' && typeof item.event === 'string'
  && typeof item.initially_enabled === 'boolean' && isTexts(item.enabled_after) && isTexts(item.disabled_after);

const isFeatureMessage = (item: unknown): item is ServerFeatureMessage =>
  isRecord(item) && typeof item.text === 'string' && Array.isArray(item.options) && item.options.every(isFeatureOption);

/** What the server answers with when the command ran and did not work: the answer is its own, as when it worked. */
const COMMAND_FAILED = 422;

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** The containers in the answer of `ontobdc container --list`: what is in `content.containers`. */
function containersOf(answer: unknown): unknown[] {
  if (isRecord(answer) && isRecord(answer.content) && Array.isArray(answer.content.containers)) return answer.content.containers;
  throw new Error('The server did not answer with a list of containers.');
}

/**
 * Reads from a remote server of containers. It makes the GET with the access token the
 * person logged in with, which is kept for the origin of the URL, and gives back the answer.
 */
export class RemoteContainerRepository {
  constructor(private readonly tokens: AccessTokenRepository = new AccessTokenRepository()) {}

  /**
   * What the command the GET of `url` runs answered: the `data` of the answer of the server. A command that did not work, which
   * the server tells by the `code` of its answer, is an error.
   */
  async commandAnswer(url: URL): Promise<unknown> {
    const { data, code } = await this.answerOf(await this.send(url, 'GET', 'application/json'), url);
    if (code !== 0) {
      const reason = this.reasonOf(data);
      throw new Error(`The command at ${url.pathname} exited with code ${code}${reason ? `: ${reason}` : '.'}`);
    }
    return data;
  }

  /** The JSON the server answers the GET of `url` with; null when it answers 204, that there is nothing of what is asked. */
  async find(url: URL): Promise<unknown | null> {
    const response = await this.checked(await this.send(url, 'GET', 'application/json'), url);
    return response.status === 204 ? null : response.json();
  }

  /** The content of the file the server answers the GET of `url` with; null when it answers 204, that it has no such file. */
  async download(url: URL): Promise<Blob | null> {
    const response = await this.checked(await this.send(url, 'GET', '*/*'), url);
    return response.status === 204 ? null : response.blob();
  }

  /**
   * Runs the command the URL names (`/cmd/<app>/<command>/<project>`, its flags in the query) and gives what the command
   * answered: its exit code, and its JSON as the text it printed. The server answers 200 when the command worked and 422 when it ran and
   * did not; any other status is the server refusing or failing the request, not an answer of the command.
   */
  async command(url: URL): Promise<{ code: number; stdout: string }> {
    const { data, code } = await this.answerOf(await this.send(url, 'POST', 'application/json'), url);
    return { code, stdout: JSON.stringify(data) };
  }

  /**
   * What the feature ontology of the server says for the event the question names, as the POST of `url` (`/messages`) answers it:
   * its messages with what each one offers, or null when the ontology has none for it. It needs no login, because the application
   * says its first message before the person logs in, so no token is sent.
   */
  async featureMessages(url: URL, question: FeatureMessageQuestion): Promise<FeatureMessage[] | null> {
    const response = await this.checked(await this.send(url, 'POST', 'application/json', { json: question }, false), url);
    const body: unknown = await response.json();
    if (!isRecord(body) || !('messages' in body)) throw new Error(`The server did not answer ${url.pathname} with its messages.`);
    if (body.messages === null) return null;
    if (!Array.isArray(body.messages) || !body.messages.every(isFeatureMessage)) {
      throw new Error(`The messages the server answered ${url.pathname} with are not each a text with the options it offers.`);
    }
    return body.messages.map((message) => ({
      text: message.text,
      options: message.options.map((option) => ({
        label: option.label,
        icon: option.icon,
        event: option.event,
        initiallyEnabled: option.initially_enabled,
        enabledAfter: option.enabled_after,
        disabledAfter: option.disabled_after,
      })),
    }));
  }

  /** The versions the server has installed of the packages the GET of `url` (`/versions?package=<name>`) names: null for one it has not. */
  async packageVersions(url: URL): Promise<Record<string, string | null>> {
    const body: unknown = await (await this.checked(await this.send(url, 'GET', 'application/json'), url)).json();
    if (!isRecord(body) || !isRecord(body.versions) || !Object.values(body.versions).every((version) => version === null || typeof version === 'string')) {
      throw new Error(`The server did not answer ${url.pathname} with the version of each package, or null.`);
    }
    return body.versions as Record<string, string | null>;
  }

  /**
   * Gives the server a message the assistant did not understand, as the POST of `url` (`/assistant/<project>`) with its text and
   * language in a JSON body, and answers what the server answers: the messages the assistant is to say among them.
   */
  async assistant(url: URL, text: string, language: string): Promise<ServerAnswer> {
    if (!text.trim()) throw new Error('The assistant of the server needs the text of the message.');
    if (!language.trim()) throw new Error('The assistant of the server needs the language of the message.');
    return this.answerOf(await this.send(url, 'POST', 'application/json', { json: { text, language } }), url);
  }

  /**
   * Sends the file to the server as the POST of `url` says (`/files/<project>?path=<where>`), in the field `file` of a form.
   * Says whether the server took it: a file that is there answers 409, and is left as it was, unless the query of `url` says
   * `overwrite=true`, which replaces it all at once (a folder is never replaced).
   */
  async upload(url: URL, file: File): Promise<boolean> {
    const body = new FormData();
    body.append('file', file, file.name);
    const response = await this.send(url, 'POST', 'application/json', body);
    if (response.status === 409) return false;
    await this.checked(response, url);
    return true;
  }

  /**
   * Gives a file or a folder of the server another name, as the PATCH of `url` says (`/files/<project>?path=<what>&name=<new name>`).
   * Says whether it did: the server does not overwrite, so a name that is taken answers 409, and what has it is left as it is.
   */
  async rename(url: URL): Promise<boolean> {
    const response = await this.send(url, 'PATCH', 'application/json');
    if (response.status === 409) return false;
    await this.checked(response, url);
    return true;
  }

  /**
   * Makes the folder the POST of `url` names (`/folders/<project>?path=<where>`). Says whether it did: a path that is taken
   * by a file or a folder answers 409, and what is there is left as it is.
   */
  async createFolder(url: URL): Promise<boolean> {
    const response = await this.send(url, 'POST', 'application/json');
    if (response.status === 409) return false;
    await this.checked(response, url);
    return true;
  }

  /** Removes what the DELETE of `url` names, a folder with all it holds; a server that has no such thing is an error. */
  async remove(url: URL): Promise<void> {
    await this.checked(await this.send(url, 'DELETE', 'application/json'), url);
  }

  /** Sends the request with the access token of the person; `authenticated` is false only for a route that is open to anyone, which gets none. */
  private async send(url: URL, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', accept: string, body?: FormData | { json: unknown }, authenticated = true): Promise<Response> {
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
      throw new Error('The URL of the server must use HTTPS.');
    }
    const token = authenticated ? this.tokens.get(url.href) : undefined;
    if (authenticated && !token) throw new Error('You are not logged in.');

    const response = await fetch(url, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        Accept: accept,
        ...personHeaders(),
        ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      },
      credentials: 'omit',
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body.json),
    });
    if (response.status === 401) {
      // The server does not accept the token any more: it is forgotten, and the person is logged out, as when its time runs out.
      this.tokens.forget(url.href);
      eventBus.publish('presentation.user.logout.succeeded', 'remote-container-repository');
      throw new Error('Your login expired. Log in again.');
    }
    return response;
  }

  private async checked(response: Response, url: URL): Promise<Response> {
    const path = url.pathname;
    if (!response.ok) {
      const reason = await this.reason(response);
      throw new Error(`The server answered HTTP ${response.status} for ${path}${reason ? `: ${reason}` : '.'}`);
    }
    return response;
  }

  /**
   * What the server answers a route of the commands with, 200 or, when the command did not work, 422: the answer as it came, which
   * `presentation.remote.command.answered` carries whole to whoever works on it.
   *
   * Raises:
   *   Error: the server refused or failed the request, or its answer has not the data, the code, the language and the messages.
   */
  private async answerOf(response: Response, url: URL): Promise<ServerAnswer> {
    const body: unknown = await (response.status === COMMAND_FAILED ? response : await this.checked(response, url)).json();
    if (!isRecord(body) || !('data' in body) || typeof body.code !== 'number' || typeof body.lang !== 'string' || !isMessages(body.messages)) {
      throw new Error(`The server did not answer ${url.pathname} with the data, the code, the language and the messages, each with its text and the devices it is for, and the commands it suggests with their labels and lines.`);
    }
    const answer = body as ServerAnswer;
    eventBus.publish('presentation.remote.command.answered', 'remote-container-repository', { url: url.pathname, payload: answer });
    return answer;
  }

  /**
   * Why the server refused or failed the request, as its answer says: the `detail` of the server's own errors, or the text it
   * wrote. Empty when the answer says nothing readable.
   */
  private async reason(response: Response): Promise<string> {
    const body = await response.text();
    try {
      const answer: unknown = JSON.parse(body);
      if (isRecord(answer) && typeof answer.detail === 'string' && answer.detail.trim()) return answer.detail.trim();
    } catch {
      // Not JSON: what the server wrote is the reason, if it is short enough to read.
    }
    return body.trim().length > 0 && body.length <= 300 ? body.trim() : '';
  }

  /**
   * Why a command did not work, as its answer says: the error of its content, which tells what was wrong, else its description
   * ("Command execution failed as <Exception>" says only that it did). The CLI breaks the lines of an error at a fixed width,
   * even inside a word: the breaks are taken out, which gives the text back as it was written.
   */
  private reasonOf(answer: unknown): string {
    if (!isRecord(answer)) return '';
    const content = isRecord(answer.content) ? answer.content : {};
    const found = [content.error, answer.description].find((value) => typeof value === 'string' && value.trim());
    return typeof found === 'string' ? found.replace(/\n/g, '').trim() : '';
  }

  /** The containers the server lists at `url`. */
  async list(url: URL): Promise<RemoteContainerEntry[]> {
    return containersOf(await this.commandAnswer(url)).filter(isRecord).map((entry) => ({
      id: text(entry.id),
      title: text(entry.title),
      description: text(entry.description),
      location: text(entry.location),
    }));
  }
}
