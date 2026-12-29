import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'web_on_event_umami';
const UMAMI_EVENT_NAME_MAX = 50;
const UMAMI_SCRIPT_SRC = 'https://stats.brasidata.app/script.js';
const UMAMI_WEBSITE_ID = '5ac95ca2-df4d-486a-8400-f079cce7c0a4';
const UMAMI_DOMAINS = 'infobim.me,www.infobim.me';
const UMAMI_HOSTS = new Set(['infobim.me', 'www.infobim.me']);

type UmamiPrimitive = string | number | boolean;
type UmamiMetadata = Record<string, UmamiPrimitive>;

type UmamiClient = {
  track: (eventName: string, metadata?: UmamiMetadata) => void;
};

declare global {
  interface Window {
    umami?: UmamiClient;
  }
}

/** The three facts that decide whether Umami may run. All of them have to hold. */
export type UmamiProductionEnvironment = {
  isProd: boolean;
  protocol: string;
  hostname: string;
};

let umamiProductionEnvironment: UmamiProductionEnvironment | undefined;

/**
 * Lets a unit test set the production gate. The running application never
 * calls this: it reads Vite and the page.
 */
export const setUmamiProductionEnvironment = (environment: UmamiProductionEnvironment | undefined): void => {
  umamiProductionEnvironment = environment;
};

/**
 * Umami runs only in a production build, on HTTPS, and only on infobim.me or
 * www.infobim.me. Development, tests, HTTP, localhost, LAN addresses, preview
 * hosts and every other domain stay silent.
 */
export const isUmamiProduction = (environment: UmamiProductionEnvironment): boolean => {
  if (typeof environment.isProd !== 'boolean') {
    throw new Error('The Umami production gate needs a boolean isProd.');
  }
  if (typeof environment.protocol !== 'string' || !environment.protocol) {
    throw new Error('The Umami production gate needs the page protocol.');
  }
  if (typeof environment.hostname !== 'string' || !environment.hostname) {
    throw new Error('The Umami production gate needs the page hostname.');
  }
  if (environment.isProd !== true) return false;
  if (environment.protocol !== 'https:') return false;
  return UMAMI_HOSTS.has(environment.hostname.toLowerCase());
};

const currentUmamiProductionEnvironment = (): UmamiProductionEnvironment => {
  if (umamiProductionEnvironment !== undefined) return umamiProductionEnvironment;
  return {
    isProd: import.meta.env.PROD === true,
    protocol: window.location.protocol,
    hostname: window.location.hostname,
  };
};

const umamiIsEnabled = (): boolean => isUmamiProduction(currentUmamiProductionEnvironment());

const umamiScriptSelector = `script[src="${UMAMI_SCRIPT_SRC}"][data-website-id="${UMAMI_WEBSITE_ID}"]`;

/** Loads the Umami script once, and only after the production gate has passed. */
const injectUmamiScript = (): void => {
  if (document.head.querySelector(umamiScriptSelector) !== null) return;
  const script = document.createElement('script');
  script.defer = true;
  script.src = UMAMI_SCRIPT_SRC;
  script.dataset.websiteId = UMAMI_WEBSITE_ID;
  script.dataset.domains = UMAMI_DOMAINS;
  document.head.appendChild(script);
};

/**
 * High-frequency internal and UI-noise events. Tracking them would flood Umami
 * without describing a person's action or a durable outcome.
 */
const EXCLUDED_EVENTS = new Set<string>([
  'presentation.python.progress',
  'presentation.python.state.requested',
  'presentation.python.state.reported',
  'presentation.container.state.requested',
  'presentation.container.state.reported',
  'presentation.container.files.found',
  'presentation.container.days.found',
  'presentation.container.entities.found',
  'presentation.container.entity.found',
  'presentation.container.updated',
  'presentation.python.queue.requested',
  'presentation.python.queue.changed',
  'presentation.remote.queue.requested',
  'presentation.remote.queue.changed',
  'presentation.python.mount.invalidated',
  'presentation.main.panel.resize.started',
  'presentation.main.panel.resize.changed',
  'presentation.main.panel.resize.ended',
  'presentation.main.panel.activated',
  'presentation.main.panel.loading.started',
  'presentation.main.panel.loading.finished',
  'presentation.main.panel.title.requested',
  'presentation.main.panel.open.requested',
  'presentation.main.panel.close.requested',
  'presentation.database.group.activated',
  'presentation.entity.facade.requested',
  'presentation.entity.facade.found',
  'presentation.entity.actions.changed',
  'presentation.comment.list.requested',
  'presentation.comment.listed',
  'presentation.home.message.requested',
  'presentation.brasidatacenter.message.requested',
  'presentation.brasidatacenter.message.completed',
  'presentation.python.packages.requested',
  'presentation.python.packages.completed',
  'presentation.python.command.requested',
  'presentation.python.command.completed',
  'presentation.remote.command.answered',
  'presentation.table.columns.found',
  'presentation.main.about.found',
  'presentation.container.remote.list.succeeded',
  'presentation.user.token.requested',
  'presentation.user.token.received',
  'presentation.user.state_code.received',
  'presentation.main.image.closed',
  'presentation.main.pdf.closed',
  'presentation.main.txt.closed',
  'presentation.main.csv.closed',
  'presentation.main.md.closed',
  'presentation.main.xlsx.closed',
  'presentation.main.docx.closed',
  'presentation.main.html.closed',
  'presentation.main.entity.closed',
  'presentation.main.heic.closed',
  'presentation.main.heic_original.closed',
  'terminal.output',
]);

const NOISE_EVENT = /(?:^|[._-])(?:resize|hover|scroll|focus|render|tick|poll|progress)(?:$|[._-])/i;

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9._:-]{0,79}$/;
const SOURCE_ID = /^[A-Za-z][A-Za-z0-9._:-]{0,79}$/;
const LOCALE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const EXTENSION = /^[A-Za-z0-9]{0,16}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/;

const EXPLORER_GROUPS = new Set(['files', 'tags', 'history']);
const PANES = new Set(['surface', 'bottom', 'none']);
const PANEL_KINDS = new Set(['entity', 'entity-new', 'table', 'tag', 'file', 'other']);
const THEMES = new Set(['light', 'dark']);
const OPEN_FAIL_REASONS = new Set([
  'unsupported',
  'permission-denied',
  'crate-not-found',
  'crate-invalid',
  'location-not-found',
  'inspect-failed',
  'read-error',
]);
const PYTHON_STAGES = new Set(['runtime', 'packages', 'wheels']);
const ACCESS = new Set(['readwrite', 'read']);
const ORIGINS = new Set(['local', 'remote']);
const DEVICES = new Set(['Desktop', 'Mobile']);
const ENVIRONMENTS = new Set(['Browser', 'NativeApp']);

const asRecord = (payload: unknown): Record<string, unknown> | undefined => {
  if (payload === undefined) return undefined;
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('The event payload is not a flat object of fields.');
  }
  return payload as Record<string, unknown>;
};

const identifier = (value: unknown): string | undefined =>
  typeof value === 'string' && IDENTIFIER.test(value) ? value : undefined;

const localeTag = (value: unknown): string | undefined =>
  typeof value === 'string' && LOCALE.test(value) ? value : undefined;

const typeIdentifier = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const local = value.includes('#')
    ? value.slice(value.lastIndexOf('#') + 1)
    : value.includes('/')
      ? value.slice(value.lastIndexOf('/') + 1)
      : value;
  return identifier(local);
};

const commandIdentity = (line: unknown): { program?: string; module?: string } => {
  if (typeof line !== 'string') return {};
  const words = line.trim().split(/\s+/).filter(Boolean);
  const program = identifier(words[0]);
  const second = words[1];
  const module = second !== undefined && !second.startsWith('-') ? identifier(second) : undefined;
  return {
    ...(program === undefined ? {} : { program }),
    ...(module === undefined ? {} : { module }),
  };
};

const argvIdentity = (argv: unknown): { program?: string; module?: string } => {
  if (!Array.isArray(argv) || argv.length === 0) return {};
  const program = identifier(argv[0]);
  const second = argv[1];
  const module = typeof second === 'string' && !second.startsWith('-') ? identifier(second) : undefined;
  return {
    ...(program === undefined ? {} : { program }),
    ...(module === undefined ? {} : { module }),
  };
};

const put = (metadata: UmamiMetadata, key: string, value: UmamiPrimitive | undefined): void => {
  if (value !== undefined) metadata[key] = value;
};

const outcomeOf = (eventName: string): string | undefined => {
  const last = eventName.slice(eventName.lastIndexOf('.') + 1);
  return identifier(last);
};

const umamiEventName = (eventName: string): string => {
  if (!eventName.trim()) throw new Error('The event has no name to track.');
  if (eventName.length <= UMAMI_EVENT_NAME_MAX) return eventName;
  const withoutPrefix = eventName.startsWith('presentation.') ? eventName.slice('presentation.'.length) : eventName;
  if (withoutPrefix.length <= UMAMI_EVENT_NAME_MAX) return withoutPrefix;
  return withoutPrefix.slice(0, UMAMI_EVENT_NAME_MAX);
};

const isExcluded = (eventName: string): boolean =>
  EXCLUDED_EVENTS.has(eventName) || NOISE_EVENT.test(eventName);

/**
 * Structural metadata only. Unknown payload fields are dropped. Values that
 * could carry a path, a title, a message, or anything the person typed are
 * never copied.
 */
const metadataOf = (event: AppEvent): UmamiMetadata => {
  const metadata: UmamiMetadata = {
    runtime: Runtime.mode(),
    locale: getLocale(),
    mobile: isMobile(),
  };
  if (SOURCE_ID.test(event.source)) metadata.source = event.source;
  put(metadata, 'outcome', outcomeOf(event.type));

  const payload = asRecord(event.payload);
  if (payload === undefined) return metadata;

  put(metadata, 'action', identifier(payload.action));
  if (typeof payload.extension === 'string' && EXTENSION.test(payload.extension)) metadata.extension = payload.extension;
  put(metadata, 'locale', localeTag(payload.locale) ?? metadata.locale);
  if (typeof payload.theme === 'string' && THEMES.has(payload.theme)) metadata.theme = payload.theme;
  if (typeof payload.previousTheme === 'string' && THEMES.has(payload.previousTheme)) {
    metadata.previousTheme = payload.previousTheme;
  }
  put(metadata, 'view', identifier(payload.view));
  if (typeof payload.kind === 'string' && PANEL_KINDS.has(payload.kind)) metadata.kind = payload.kind;
  if (typeof payload.group === 'string' && EXPLORER_GROUPS.has(payload.group)) metadata.group = payload.group;
  if (typeof payload.container === 'string' && PANES.has(payload.container)) metadata.pane = payload.container;
  if (typeof payload.cancelled === 'boolean') metadata.cancelled = payload.cancelled;
  if (event.type === 'presentation.container.open.failed' && typeof payload.reason === 'string' && OPEN_FAIL_REASONS.has(payload.reason)) {
    metadata.reason = payload.reason;
  }
  if (typeof payload.stage === 'string' && PYTHON_STAGES.has(payload.stage)) metadata.stage = payload.stage;
  if (typeof payload.ready === 'boolean') metadata.ready = payload.ready;
  if (typeof payload.ontobdcVersion === 'string' && VERSION.test(payload.ontobdcVersion)) {
    metadata.ontobdcVersion = payload.ontobdcVersion;
  }
  if (typeof payload.access === 'string' && ACCESS.has(payload.access)) metadata.access = payload.access;
  if (typeof payload.origin === 'string' && ORIGINS.has(payload.origin)) metadata.origin = payload.origin;
  if (typeof payload.parts === 'number' && Number.isInteger(payload.parts) && payload.parts >= 0) metadata.parts = payload.parts;
  put(metadata, 'language', localeTag(payload.language));
  if (typeof payload.documents === 'boolean') metadata.documents = payload.documents;
  if (typeof payload.success === 'boolean') metadata.success = payload.success;
  if (typeof payload.failed === 'boolean') metadata.failed = payload.failed;
  if (typeof payload.code === 'number' && Number.isFinite(payload.code)) metadata.code = payload.code;
  put(metadata, 'component', identifier(payload.component));
  put(metadata, 'listener', identifier(payload.listener));
  put(metadata, 'event', identifier(payload.event));
  if (typeof payload.device === 'string' && DEVICES.has(payload.device)) metadata.device = payload.device;
  if (typeof payload.environment === 'string' && ENVIRONMENTS.has(payload.environment)) {
    metadata.environment = payload.environment;
  }
  put(metadata, 'entityType', typeIdentifier(payload.entityType));
  if (Array.isArray(payload.files)) metadata.fileCount = payload.files.length;
  if (Array.isArray(payload.skipped)) metadata.skippedCount = payload.skipped.length;
  if (Array.isArray(payload.changed)) metadata.changedCount = payload.changed.length;

  const fromCommand = commandIdentity(payload.command);
  put(metadata, 'program', fromCommand.program);
  put(metadata, 'module', fromCommand.module);
  const fromSuggestion = commandIdentity(payload.commandLine);
  put(metadata, 'program', fromSuggestion.program ?? metadata.program);
  put(metadata, 'module', fromSuggestion.module ?? metadata.module);
  const fromArgv = argvIdentity(payload.argv);
  put(metadata, 'program', fromArgv.program ?? metadata.program);
  put(metadata, 'module', fromArgv.module ?? metadata.module);

  const result = payload.result;
  if (typeof result === 'object' && result !== null && !Array.isArray(result)) {
    const execution = result as Record<string, unknown>;
    if (typeof execution.success === 'boolean') metadata.success = execution.success;
    if (typeof execution.code === 'number' && Number.isFinite(execution.code)) metadata.code = execution.code;
    const fromStdin = commandIdentity(execution.stdin);
    put(metadata, 'program', fromStdin.program ?? metadata.program);
    put(metadata, 'module', fromStdin.module ?? metadata.module);
  }

  return metadata;
};

const track = (event: AppEvent): void => {
  if (!umamiIsEnabled()) return;
  if (isExcluded(event.type)) return;
  if (event.type === 'presentation.listener.failed') {
    const payload = asRecord(event.payload);
    if (payload?.listener === SOURCE) return;
  }

  const umami = window.umami;
  // The script is optional: an ad-blocker or an offline page leaves it unloaded.
  if (umami === undefined) return;
  if (typeof umami.track !== 'function') throw new Error('Umami is present but has no track function.');

  umami.track(umamiEventName(event.type), metadataOf(event));
};

export class OnEventUmami {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Sends structural metadata of dDock events to Umami, with no user content.',
    arguments: [
      {
        listen: ['*'],
        valued: false,
        description: 'Every event of the bus; noise is dropped and only allowlisted structural fields are sent.',
        type: 'str',
      },
    ],
  };

  constructor(private readonly event: AppEvent) {}

  run(): void {
    if (!umamiIsEnabled()) return;
    injectUmamiScript();
    track(this.event);
  }
}
