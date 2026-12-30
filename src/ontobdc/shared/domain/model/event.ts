import type {
  FeatureMessageOption,
  PythonCommandRequest,
  PythonCommandResult,
  PythonCommandUtterancesRequest,
  PythonCommandUtterancesResult,
  PythonFeatureMessageRequest,
  PythonPackageVersionsRequest,
  PythonPackageVersionsResult,
  PythonGraphQueryRequest,
  PythonGraphQueryResult,
  PythonFeatureMessageResult,
} from '@/ontobdc/shared/domain/model/python-command';
import type { PythonLoadStage, PythonState } from '@/ontobdc/shared/domain/model/python-state';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import type { CommandQueueSnapshot, RemoteCommandsSnapshot } from '@/ontobdc/shared/domain/model/command-queue';
import type { ServerAnswer } from '@/ontobdc/shared/domain/model/server-answer';
import type { EntityComment } from '@/ontobdc/shared/domain/model/comment';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import type { DayEntry } from '@/ontobdc/shared/domain/model/history';
import type { RemoteContainerEntry } from '@/ontobdc/shared/domain/model/remote-container';
import type { ContainerOpened } from '@/ontobdc/shared/domain/model/container';

/**
 * 
 */
import type { ExplorerNode } from '@/ontobdc/shared/domain/model/explorer-node';
import type { PanelClosedPayload, PanelResizePayload } from '@/ontobdc/shared/domain/model/panel-event';

/**
 * Event names and the data each event carries.
 * These declarations only help TypeScript check the code. They do not store,
 * publish, or subscribe to events, and they do not validate data at runtime.
 */

/** The groups of the explorer. */
export type ExplorerGroupId = 'files' | 'tags' | 'history';

/**
 * An entry of the menu of an item was chosen.
 */
export type ExplorerMenuAction = { group: ExplorerGroupId; action: string; item: string };

/** The events of the explorer. */
type ExplorerEvents = {
  /** A file was double-clicked, or opened from its menu; item contains its path in the container. */
  'presentation.explorer.file.activated': { item: string };
  /** The person asked to open the original of a file that has an alternative, which is what is opened in its place; item is its path in the container. */
  'presentation.explorer.file.original.requested': { item: string };
  /** The person chose, in the menu of a file, an action an addon put there; `action` is its id and `item` the path of the file in the container. What it asks for is up to the listeners of the addon. */
  'presentation.explorer.file.action.requested': { item: string; action: string };
  /** A file was activated and no capability can open it; `extension` is the one of the file, in lower case, and empty when it has none. */
  'presentation.explorer.file.unsupported': { item: string; extension: string };
  /** A file was activated and it is not in the folder of the container: a link, or an entry of the explorer, names a path that is no longer there; `item` is the path. */
  'presentation.explorer.file.missing': { item: string };
  /** The person asked to read a file of the container again, such as one that was changed by a command; item is its path. The tabs that show it draw it again. */
  'presentation.explorer.file.reload.requested': { item: string };
  /** An entry of the menu of an item of any group was chosen. */
  'presentation.explorer.activated': ExplorerMenuAction;
  /** The days saved in the container were (re)found; the HISTORY calendars highlight them. */
  'presentation.container.days.found': { days: DayEntry[] };
  /** The user opened a group (FILES, TAGS or HISTORY) of the explorer. */
  'presentation.explorer.group.activated': { group: ExplorerGroupId };
  /** The person asked to open a tag of the explorer: the tab with the entities that have it, grouped by kind. */
  'presentation.explorer.tag.open.requested': { tag: string };
  /** The person asked to rename a file of the container; item is its path in the container. */
  'presentation.explorer.file.rename.requested': { item: string };
  /**
   * The person asked to move a file or directory of the container into a directory of it; item is its path and target the path of
   * the directory it goes into ("." is the root of the container). Without a target, the person is asked which directory.
   */
  'presentation.explorer.file.move.requested': { item: string; target?: string };
  /** The person asked to delete a file of the container; item is its path in the container. Nothing is deleted before they confirm. */
  'presentation.explorer.file.delete.requested': { item: string };
  /** A file could not be renamed or deleted; it stays as it was. */
  /** The person asked to relate a file to the entity of the active tab; item is the path of the file. */
  'presentation.explorer.file.relate.requested': { item: string };
  'presentation.explorer.file.relate.failed': { item: string; message: string };
  /** The person asked for a copy of a file of the container; `name`, when given, is what the copy is called, without the extension of the file. */
  'presentation.explorer.file.download.requested': { item: string; name?: string };
  'presentation.explorer.file.download.failed': { item: string; message: string };
  'presentation.explorer.file.rename.failed': { item: string; message: string };
  'presentation.explorer.file.move.failed': { item: string; message: string };
  'presentation.explorer.file.delete.failed': { item: string; message: string };
  /** Say this text in the Home tab, once a project is open and the tab has nothing else to show. */
  'presentation.home.message.requested': { text: string };
  /** The person asked, in the box of the message, to add files to the entity of the active tab. */
  'presentation.assistant.files.add.requested': undefined;
  /** The person asked, in the box of the message, to add a photo, taken with the camera, to the entity of the active tab. */
  'presentation.assistant.photo.add.requested': undefined;
  /** The user chose to upload files; path is where they go, in the container: a directory, or "" for the root of the container. */
  'presentation.explorer.file.upload.requested': { path: string };
  /** The user picked files on their computer to upload to path (as in the request); nothing was sent yet. */
  'presentation.explorer.file.upload.selected': { path: string; files: File[] };
  /** The picked files were written into path of the container (the ones the person confirmed to replace among them); skipped are the names that already existed there and were left as they were. */
  'presentation.explorer.file.uploaded': { path: string; files: string[]; skipped: string[] };
  /** The picked files could not be written into path of the container. */
  'presentation.explorer.file.upload.failed': { path: string; message: string };
  /** The person asks for a new folder in `path` of the container: a directory, or an empty text for the root. */
  'presentation.explorer.folder.create.requested': { path: string };
  /** The folder could not be made; `path` is where it was to go. */
  'presentation.explorer.folder.create.failed': { path: string; message: string };
  /** The FILES group's tree was (re)found; replaces its nodes. */
  'presentation.container.files.found': { nodes: ExplorerNode[] };
};

/**
 * Combines explorer events with panel resize and theme change events.
 * Each property is an allowed event name; its value is the required data type.
 * For example, AppEventMap['presentation.container.files.found'] is { nodes: ExplorerNode[] }.
 * Despite its name, this is a type declaration, not a Map object or repository.
 */
export interface AppEventMap extends ExplorerEvents, CoreEvents {}

type CoreEvents = {
  /** The shell HTML and header controls are mounted; Dockview panels may not be ready yet. */
  'presentation.main.layout.loaded': undefined;

  /** The active translation locale changed. */
  'presentation.main.locale.changed': { locale: string };

  /** The person wrote a message to the assistant. */
  'presentation.assistant.message.sent': { text: string };

  /** The person wrote a message to the assistant that is not a command. */
  'presentation.assistant.message.natural_language': { text: string; language: string };

  /** The mobile welcome of the assistant started loading: the assistant shows a spinner until it appears or the load fails. */
  'presentation.assistant.welcome.loading.started': undefined;
  /** The mobile welcome of the assistant finished loading, whether it was shown or it failed: the spinner is taken away. */
  'presentation.assistant.welcome.loading.finished': undefined;

  /** The assistant started something the person waits for: its line counts the seconds until the next message. */
  'presentation.assistant.activity.started': { label: string };
  /** The assistant finished the thing the person was waiting for: the line that counted the seconds is taken away. */
  'presentation.assistant.activity.finished': undefined;

  /** The assistant has something to say: a message of its own, with the actions it offers as buttons, which the assistant draws. */
  'presentation.assistant.reply.requested': {
    text: string;
    options?: FeatureMessageOption[];
    /** What the message of the person may mean, each a button: a command, by the line that runs it, or an entity to open. */
    suggestions?: Array<{ label: string; commandLine: string } | { label: string; open: { group: string; id: string } }>;
    /** The reply says something went wrong: it is drawn as the error of a command. */
    failed?: boolean;
    /** A SPARQL query the reply may show collapsed, for audit. */
    audit?: string;
    /** The label of the collapsed audit block. */
    auditLabel?: string;
  };
  /** The person chose one of the commands the assistant suggested, with the line that runs it. */
  'presentation.assistant.suggestion.chosen': { commandLine: string };
  /** Someone asks the box of the messages to hold this text, for the person to finish and send; the first value to say is selected. */
  'presentation.assistant.input.fill.requested': { text: string };
  /** A natural language prompt reached no catalog command above the minimum score. */
  'presentation.assistant.intent.unmatched': { text: string; language: string };
  /** A prompt that no catalog command matched also reached no greeting and no usage-ontology phrase above the minimum score. */
  'presentation.assistant.phrase.unmatched': { text: string; language: string };
  /** A prompt that no catalog command and no usage-ontology phrase matched also built no confident graph query. */
  'presentation.assistant.graph_query.unmatched': { text: string; language: string };
  /** A prompt that no catalog command and no usage-ontology phrase matched also reached no option close enough to offer. */
  'presentation.assistant.options.unmatched': { text: string; language: string };

  /** A command the person wrote to the assistant ran: its answer, and the help when it failed without its own usage. */
  'presentation.assistant.command.shown': {
    command: string;
    result: CommandExecutionResult;
    failed: boolean;
    help?: CommandExecutionResult;
  };

  /** The assistant started working on a message of the person; `id` is the one of that work. */
  'presentation.assistant.thinking.started': { id: string };
  /** The assistant stopped working on a message of the person; `id` is the one of the work that started. */
  'presentation.assistant.thinking.finished': { id: string };

  /** A command the person wrote to the assistant created an entity, read back with the listing of its facade. */
  'presentation.assistant.entity.created': {
    requestId: string;
    entity: EntityItem;
    listing: Record<string, 'title' | 'summary'>;
  };
  /** The entity a command of the assistant created could not be read back for its card. */
  'presentation.assistant.entity.failed': { requestId: string; message: string };

  /** Home requests a container operation; container adapters handle the request. */
  'presentation.container.open.requested': undefined;
  'presentation.container.new.requested': { name: string };
  /** The person asks for the containers of the server. */
  /** The person asked to pick a container of the server: the modal with the containers opens. */
  'presentation.container.remote.picker.requested': undefined;
  'presentation.container.remote.list.requested': undefined;
  /** The server listed its containers. */
  'presentation.container.remote.list.succeeded': { containers: RemoteContainerEntry[] };
  /** The containers of the server could not be listed. */
  'presentation.container.remote.list.failed': { message: string };
  /** The thread of an entity is asked for; the id is the entity's. */
  'presentation.comment.list.requested': { id: string };
  /** The thread of an entity, as it is now. */
  'presentation.comment.listed': { id: string; comments: EntityComment[] };
  /** The person comments on an entity, maybe in reply to a comment of its thread. */
  'presentation.comment.create.requested': { id: string; text: string; replyTo?: string; author?: string };
  /** The person deletes a comment of the thread of an entity, and the replies to it. */
  /** The person changed a comment of the thread of an entity: its text, its author, or both; what is not given stays. */
  'presentation.comment.update.requested': { id: string; commentId: string; text?: string; author?: string };
  'presentation.comment.delete.requested': { id: string; commentId: string };
  /** The thread of an entity could not be read or changed; the tab keeps what it showed. */
  'presentation.comment.failed': { id: string; message: string };
  /** The person asks to log in. */
  'presentation.user.login.requested': undefined;
  /** The login page sent the application the state and the authorization code; neither goes in the payload. */
  'presentation.user.state_code.received': undefined;
  /** The application starts to get the access token. */
  'presentation.user.token.requested': undefined;
  /** The application holds the access token; it is not in the payload. */
  'presentation.user.token.received': undefined;
  /** The person is logged in: their profile and the data of the session. The access token is not in it. */
  'presentation.user.login.succeeded': {
    profile: Record<string, unknown>;
    session: { tokenType?: string; expiresIn?: number; scope?: string };
  };
  /** The login did not finish: the person closed its tab (`cancelled`), or something failed, and `message` says what. Nobody is logged in. */
  'presentation.user.login.failed': { message: string; cancelled: boolean };
  /** The person asks to log out. */
  'presentation.user.logout.requested': undefined;
  /** The person is logged out: the access token of the server was forgotten. */
  'presentation.user.logout.succeeded': undefined;
  /** The person chose a container the server lists, by its URI. */
  'presentation.container.connect.requested': { container: string };
  /** The server answered the inspection of the container the person chose. */
  'presentation.container.remote.inspect.succeeded': { container: string; answer: unknown };
  /** The inspection of the container the person chose could not be done. */
  'presentation.container.remote.inspect.failed': { container: string; message: string };
  /** The container of the server could not be opened from the folder of the project. */
  'presentation.container.remote.open.failed': { container: string; message: string };
  /** Container adapters report operation progress and results to panels. */
  'presentation.container.create.started': { name: string };
  'presentation.container.create.failed': { message: string };
  'presentation.container.inspect.started': { name: string };
  /** A container on local disk was opened or created. */
  'presentation.container.local.opened': ContainerOpened;
  /** A container hosted at a remote URL was opened. */
  'presentation.container.remote.opened': ContainerOpened;
  'presentation.container.create.cancelled': undefined;
  'presentation.container.open.cancelled': undefined;
  /** The person chose the folder of the container to open: it is not read yet. */
  'presentation.container.folder.picked': { name: string };
  /** Request and report the last successfully opened container without a getter. */
  'presentation.container.state.requested': undefined;
  'presentation.container.state.reported': { container: ContainerOpened | null };
  /** What the open container says of itself changed (its title or its description were updated): the payload is the container as its inspection says it now. */
  'presentation.container.updated': ContainerOpened;
  'presentation.container.open.failed': {
    reason: 'unsupported' | 'permission-denied' | 'crate-not-found' | 'crate-invalid'
      | 'location-not-found' | 'inspect-failed' | 'read-error';
    name: string | null;
    message?: string;
  };

  /** Something failed but the application keeps running; the message says what. */
  'presentation.exception.listener.raised': { message: string };
  /** A listener failed on an event it listens to: which listener, which event, and why. */
  'presentation.listener.failed': { listener: string; event: string; message: string };

  /** The Python worker is loading the runtime and its local packages. */
  'presentation.python.loading': undefined;
  /** The runtime is at one of the steps of loading: the runtime itself, the packages of Pyodide, the wheels of the project. */
  'presentation.python.progress': { stage: PythonLoadStage };
  /** The runtime is ready; the Python of the browser says the installed OntoBDC version, and the server, which is ready with the page, none. */
  'presentation.python.ready': { ontobdcVersion?: string };
  /** Python initialization failed; ready remains false. */
  'presentation.python.failed': { message: string };
  /** The runtime worker has been terminated. */
  'presentation.python.disconnected': undefined;
  /** Query readiness through the bus, including after a panel is remounted. */
  'presentation.python.state.requested': undefined;
  /** What the runtime is at: ready, or at which step of loading it is, so a panel mounted while it loads says the step too. */
  'presentation.python.state.reported': PythonState;
  /** Correlated CLI requests and replies; callers never import the runtime adapter. */
  'presentation.python.command.requested': PythonCommandRequest;
  'presentation.python.command.completed': PythonCommandResult;
  'presentation.python.command.failed': { requestId: string; message: string };
  /** Correlated feature-message lookups; no container mount involved. */
  'presentation.brasidatacenter.message.requested': PythonFeatureMessageRequest;
  'presentation.brasidatacenter.message.completed': PythonFeatureMessageResult;
  'presentation.brasidatacenter.message.failed': { requestId: string; message: string };
  /** The ways of asking for the commands, in the usage ontology, of one language. */
  'presentation.brasidatacenter.utterances.requested': PythonCommandUtterancesRequest;
  'presentation.brasidatacenter.utterances.completed': PythonCommandUtterancesResult;
  'presentation.brasidatacenter.utterances.failed': { requestId: string; message: string };
  /** Ask the runtime for the ontology index of the open container, or to run a SPARQL SELECT against it. */
  'presentation.python.graph.requested': PythonGraphQueryRequest;
  'presentation.python.graph.completed': PythonGraphQueryResult;
  'presentation.python.graph.failed': { requestId: string; message: string };
  /** Ask the runtime which versions of these packages are installed in it. */
  'presentation.python.packages.requested': PythonPackageVersionsRequest;
  'presentation.python.packages.completed': PythonPackageVersionsResult;
  'presentation.python.packages.failed': { requestId: string; message: string };
  /** The folder of the container may have changed on disk by other means than a command: at `paths` (relative to the folder), or anywhere when there are none. The runtime reads what differs before its next command. */
  'presentation.python.mount.invalidated': { paths?: string[] };
  /** Ask for the queue of the runtime as it is now, including after a panel is remounted; the answer is queue.changed. */
  'presentation.python.queue.requested': undefined;
  /** The queue of commands that share the runtime changed: what runs, what waits, what is over. */
  'presentation.python.queue.changed': CommandQueueSnapshot;
  /** A server answered a command, whether it worked or not: `url` is the route it was asked at, and `payload` is the answer as it came. */
  'presentation.remote.command.answered': { url: string; payload: ServerAnswer };
  /** Ask for the commands that run at a server as they are now, including after a panel is remounted; the answer is remote.queue.changed. */
  'presentation.remote.queue.requested': undefined;
  /** The commands that run at a server changed: the ones running, and the ones over. */
  'presentation.remote.queue.changed': RemoteCommandsSnapshot;

  /** A panel resize interaction began, carrying the panel resize data. */
  'presentation.main.panel.resize.started': PanelResizePayload;
  /** A panel resize interaction progressed, carrying the updated resize data. */
  'presentation.main.panel.resize.changed': PanelResizePayload;
  /** A panel resize interaction finished, carrying the final resize data. */
  'presentation.main.panel.resize.ended': PanelResizePayload;

  /** A tab was removed by Dockview, through the UI or its panel removal API. */
  'presentation.main.panel.closed': PanelClosedPayload;
  /** A view of the left pane became the one shown, by the button of the activity bar; `view` is its id. */
  'presentation.sidebar.view.activated': { view: string };
  /** The active tab of a container changed; `id` is null when no tab is left, `kind` says what the tab shows and `entityId` is the global id of the entity of an entity tab and `path` the path in the container of the file of a file tab. */
  'presentation.main.panel.activated': { container: string; id: string | null; kind: 'entity' | 'entity-new' | 'table' | 'tag' | 'file' | 'other'; entityId?: string; path?: string };
  /** The tab with this id is reading what it shows: a panel says so with `data-state="loading"` on its element. */
  'presentation.main.panel.loading.started': { id: string };
  /** The tab with this id stopped reading, because it drew what it shows, failed to, or was closed. */
  'presentation.main.panel.loading.finished': { id: string };
  /** Ask a container to mount a registered panel; existing ids are reused. */
  'presentation.main.panel.open.requested': {
    container: string;
    id: string;
    component: string;
    title?: string;
  };

  /** The table of a group was mounted in its tab; group is the dataset's path in the container and panelId the DOM id of the panel. */
  'presentation.main.panel.table.opened': { group: string; panelId: string };
  /** The person opened the about menu and wants the versions of the packages installed in the runtime of the application. */
  'presentation.main.about.requested': undefined;
  /** The installed versions: one entry per package, `version` null when the package is not installed. */
  'presentation.main.about.found': { packages: Array<{ name: string; label: string; version: string | null }> };
  /** The versions could not be looked up (a server that asks the person to log in first, for one); `message` says why. */
  'presentation.main.about.failed': { message: string };

  /** Ask a container to close the tab with this id; an id that is not open is ignored. */
  'presentation.main.panel.close.requested': { container: string; id: string };
  /** Ask a container to title the tab with this id as `title`; an id that is not open is ignored. */
  'presentation.main.panel.title.requested': { container: string; id: string; title: string };

  /** The tab of an image was closed; item is the path of the image in the container. */
  'presentation.main.image.closed': { item: string };
  /** The tab of a PDF was closed; item is the path of the file in the container. */
  'presentation.main.pdf.closed': { item: string };
  /** The tab of a text file was closed; item is the path of the file in the container. */
  'presentation.main.txt.closed': { item: string };
  /** The tab of a CSV file was closed; item is the path of the file in the container. */
  'presentation.main.csv.closed': { item: string };
  /** The tab of a Markdown file was closed; item is the path of the file in the container. */
  'presentation.main.md.closed': { item: string };
  /** The tab of an Excel file was closed; item is the path of the file in the container. */
  'presentation.main.xlsx.closed': { item: string };
  /** The tab of a Word file was closed; item is the path of the file in the container. */
  'presentation.main.docx.closed': { item: string };
  /** The tab of an HTML file was closed; item is the path of the file in the container. */
  'presentation.main.html.closed': { item: string };
  /** The tab of an entity of the database was closed; id is the global id of the entity. */
  'presentation.main.entity.closed': { id: string };
  /** The entity tab's initial visual is rendered and attached to the document. */
  'presentation.main.panel.entity.opened': { id: string; panelId: string };
  /** The tab of a HEIC photo was closed; item is the path of the file in the container. */
  'presentation.main.heic.closed': { item: string };
  'presentation.main.heic_original.closed': { item: string };


  /** `ontobdc container --entity` answered: the groups of the database, one per dataset; replaces every group. */
  'presentation.container.entities.found': { groups: EntityGroup[] };
  /** `ontobdc container --entity` could not be read; the database keeps what it showed. */
  'presentation.container.entities.failed': { message: string };
  /** A group (a dataset) of the database became the active one; group is its path in the container. Only the active group shows its ⋯ menu. */
  'presentation.database.group.activated': { group: string };
  /** The user asked to open a group (a dataset) of the database; group is its path in the container. */
  'presentation.database.group.open.requested': { group: string };
  /** The person asked for a new entity: of the type `entityType`, or of the type the group (a dataset's path in the container) holds. `values` has the fields the form starts with, by name. */
  'presentation.entity.new.requested': { entityType?: string; group?: string; values?: Record<string, string>; /** Set when the entity is made to be chosen in a field of another one: the editor that waits for it, and the tab to go back to. */ reference?: { owner: string; field: string; panelId: string } };
  /** The user opened an item of the database; id is the global id of the entity. */
  'presentation.database.item.opened': { group: string; id: string };
  /** Something that shows the names of the entities of a type needs the facade of the type, to write them the way their fields are. */
  'presentation.entity.facade.requested': { entityType: string };
  /** The facade of an entity type was read, and the repository keeps it: what shows the names of its entities can write them again. */
  'presentation.entity.facade.found': { entityType: string };
  /** The person asked to create an entity in group (a dataset's path in the container); `values` has the fields they filled in, by name, with their values. */
  'presentation.entity.create.requested': { group: string; values: Record<string, string> };
  /** The person asked to remove an item from a list field. owner is the entity being edited (its global id) or `new:<group>` for the tab of a new entity; field is the identifier of the field; item the value to remove. */
  'presentation.entity.list.item.remove.requested': { owner: string; field: string; item: string };
  /** The person asked to add an item to a list field. documents says its values are documents of the container, chosen from its files. */
  /** The person asked to draw the geometries of a field of an entity; the one that knows the entity answers. */
  'presentation.entity.geometry.draw.requested': { owner: string; field: string };
  'presentation.entity.list.item.add.requested': { owner: string; field: string; documents: boolean };
  /** The person chose the item to add to a list field. */
  'presentation.entity.list.item.chosen': { owner: string; field: string; item: string };
  /** A new entity could not be started in group (a dataset's path in the container). */
  'presentation.entity.new.failed': { message: string };
  /** The entity was created in group; id is its global id. */
  'presentation.entity.created': { group: string; id: string };
  /** The entity could not be created in group. */
  'presentation.entity.create.failed': { group: string; message: string };
  'presentation.entity.edit.requested': { id: string };
  'presentation.entity.edit.cancelled': { id: string };
  /** The person asked to save: `changes` has the fields they changed, by name, with their new values. */
  /** The person asked, with the `+` of the table of a group that can add (`addable`), for a new entity of the group. */
  'presentation.table.row.add.requested': { group: string };
  /** The person asked, with the `+` at the right of the header of a table (`addableColumns`), for the properties the group can add as a column. */
  'presentation.table.columns.requested': { group: string };
  /** The properties the group can add as a column: `sets` are its property sets, each with its properties and their names by language. */
  'presentation.table.columns.found': { group: string; sets: { name: string; labels: Record<string, string>; properties: { name: string; labels: Record<string, string> }[] }[] };
  'presentation.entity.save.requested': { id: string; changes: Record<string, string> };
  /** The changes were saved; the edit is over. */
  /** The changes of an entity were saved; `changed` names the fields that were. */
  'presentation.entity.saved': { id: string; changed?: string[] };
  'presentation.entity.save.failed': { id: string; message: string };
  'presentation.entity.delete.requested': { id: string };
  /** The person asks to read one entity again, from its tab; the id is the entity of the tab. */
  'presentation.entity.refresh.requested': { id: string };
  /** The person chose a button an addon put on the bar of the tab of an entity: `action` is its id, and id the entity of the tab. */
  'presentation.entity.action.requested': { action: string; id: string };
  /** An addon knows something new that decides which of its buttons are on the bar of the tabs of the entities (`applies` of an action): the tabs ask each button again. */
  'presentation.entity.actions.changed': Record<string, never>;
  /** The entity was read again: the dataset that keeps it, with that entity only; it replaces the one the repository has. */
  'presentation.container.entity.found': { groups: EntityGroup[] };
  /** The entity could not be read again; the tab keeps what it showed. */
  'presentation.entity.refresh.failed': { id: string; message: string };
  'presentation.entity.delete.confirmed': { id: string };
  'presentation.entity.delete.cancelled': { id: string };
  'presentation.entity.deleted': { id: string };
  'presentation.entity.delete.failed': { id: string; message: string };

  /** The person asked to refresh the container: read its files again and bring the manifest up to date. */
  'presentation.container.refresh.requested': undefined;
  /** `ontobdc container --refresh` ran and worked; requestId is the one of that command. */
  'presentation.container.refresh.completed': { requestId: string };
  /** The container could not be read again after a change made to it (files sent to it); the message says why. */
  'presentation.container.refresh.failed': { message: string };

  /** A command was requested; the terminal shows it and the run listener executes it. */
  'presentation.main.command.requested': { requestId: string; command: string; container?: 'none' };
  /** The command ran and worked; carries the result, matched by requestId. */
  'presentation.main.code.success': { requestId: string; result: CommandExecutionResult };
  /** The command could not run or did not work; result is null when nothing ran. */
  'presentation.main.code.failure': { requestId: string; result: CommandExecutionResult | null; message: string };
  /** The command was rejected before running, with the reason. */
  'presentation.main.command.invalid': { requestId: string; reason: string };

  /** Requests the light or dark color theme; does not mean it has been applied. */
  'presentation.main.theme.change.requested': { theme: 'light' | 'dark' };
  /** The color theme was applied, carrying the active and previous themes. */
  'presentation.main.theme.changed': {
    theme: 'light' | 'dark';
    previousTheme: 'light' | 'dark';
  };
};

/**
 * Extracts the allowed event names from AppEventMap, without their data types.
 * This lets the event bus reject unknown event names during TypeScript checking.
 */
export type AppEventType = keyof AppEventMap;
