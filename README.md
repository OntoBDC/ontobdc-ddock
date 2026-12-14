# OntoBDC dDock

**dDock** is a browser-based workspace for [OntoBDC](https://github.com/OntoBDC/ontobdc-core) containers. It brings document navigation, semantic entities, metadata, and OntoBDC CLI operations into a dockable interface without requiring a separate desktop application.

dDock is the **generic interface layer**. OntoBDC provides the underlying container and semantic capabilities; applications such as InfoBIM may add domain-specific behavior independently.

## Features

- **Local containers:** create, open, inspect, and refresh OntoBDC containers selected from the local filesystem.
- **Remote containers:** sign in to a configured service, list accessible containers, and connect to a remote container.
- **Document explorer:** navigate files, open previews, upload, rename, delete, and relate documents where the relevant operations are available.
- **Semantic information:** browse entity groups, inspect and edit entities through OntoBDC facades, and work with linked information rather than duplicating it in a separate application database.
- **Document viewers:** built-in panels for PDF, DOCX, XLSX, CSV, Markdown, HTML, text, and image formats, including HEIC.
- **Assistant:** type a request in plain words ("list my tasks", "how much space does this use") and the assistant picks the matching OntoBDC command from a closed set described by an ontology, runs it and shows the result. The matching runs in the browser with a small multilingual model; nothing leaves the machine.
- **Annotations and comments:** work with contextual notes and comment threads, through the annotations add-on.
- **History and tags:** access the available history/calendar and tag views for container information.
- **Productivity add-on:** panels for tasks, goals, milestones, and related views.
- **Phone layout:** on a small screen, lists of entities become vertical cards that show a title and a summary, as each entity's facade declares.
- **Integrated terminal:** execute supported OntoBDC commands through an in-browser Pyodide runtime, with a command queue and event/debug panels.
- **Configurable interface:** dockable panels, light/dark themes, and English, Brazilian Portuguese, and Spanish translations.

Features depend on the selected container, its data, available facades, and whether the browser has read or write permission.

## How it works

```text
Browser
  ├── dDock interface (TypeScript, Vite, Dockview)
  │     ├── Document explorer and viewers
  │     ├── Semantic entity panels
  │     ├── Terminal, command queue, and event log
  │     └── Optional add-on panels
  ├── File System Access API
  │     └── User-selected local OntoBDC container
  └── Web Worker
        └── Pyodide
              └── OntoBDC Python CLI and dependencies
```

For local work, the browser accesses the directory selected by the user. Supported OntoBDC CLI commands run inside a Web Worker with Pyodide. The worker keeps a mount session and synchronizes changes between the browser filesystem and the Python runtime.

Local containers are OntoBDC containers, not arbitrary folders. Opening an existing container uses its RO-Crate inventory (`.__ontobdc__/ro-crate-metadata.json`) and its registration metadata (`.__ontobdc__/container.ttl`).

Remote connectivity is a separate path and uses the service URLs configured in `src/asset/config.yaml`. It requires the corresponding service and authentication flow.

## Getting started

Open **http://localhost:5172**.

The initial startup prepares the local Pyodide distribution and Python wheels, so it needs network access and may download substantial assets. When building wheels from local Python source packages, Python 3 and the corresponding build tooling are also required.

### Open a container

1. Open the application in a browser that supports the File System Access API (for example, a current Chromium-based browser).
2. Choose **New** to create a container or **Open** to select an existing OntoBDC container directory.
3. Grant filesystem access when prompted. Write operations require write permission.
4. Use the explorer, entity panels, viewers, and terminal.

For remote containers, sign in and use **Connect**; availability depends on the configured server.

## The assistant

What the assistant can do is data: interpretations, parameters and greetings are described in the usage ontology of [`brasidatacenter`](https://github.com/EliasMPJunior/brasidatacenter) (`ontology/tool/ontobdc/usage`), and the commands they refer to are listed in its generated `core/commands.ttl`. To teach the assistant a new request, add an interpretation with example utterances; no application code changes. The words for the container (project, case file, and so on, with their articles) come from the `lang.containerKind.<language>` entries of the configuration.

## Where the commands run

`override.runtime` in `src/asset/config.yaml` says where the commands run. The key is required and has no default: the application does not start without it. A system whose `system.obdc` declares an `override` has it copied whole over the one of the core by `ontobdc view ddock --update`, so that `override` has to say its `runtime` too.

| `runtime` | The commands run | The browser downloads |
| --- | --- | --- |
| `browser` (the core config) | In Pyodide, in a Web Worker; and at the server, in the projects the person opens after logging in | Pyodide, the wheels and, at the first message to the assistant, the model that reads it |
| `server` | At the server (`server.url`, a [brasiBIM](https://github.com/EliasMPJunior/brasibim) server), in a project of it: the person logs in and opens one | None of them: `npm run dev` and `npm run build` skip the Python and the model vendoring |

With `server` the application asks the server for what the Python of the browser answers by itself: the messages of the ontology (`POST /messages`, open to anyone, because the application says its first message before the login) and the versions of the packages (`GET /versions`, after the login). A message to the assistant goes to the server (`POST /assistant/<project>`, in a project that is open), which understands it. There is no folder of this computer to open or create, and a command with no project open is refused with the reason. The `brasibim` addon has to be in `override.command`: it is the one that answers the commands at the server.

## Python runtime and dependency management

When the commands run in the browser (`override.runtime: browser`), the application runs OntoBDC Python functionality through **Pyodide**, not through a Python process on the web server.

- `src/python/manifest.json` specifies the Pyodide version and the sha256 of its tarball (`pyodideSha256`, to be changed with the version), required packages, wheel versions, and local package sources.
- `src/scripts/vendor-python.mjs` prepares the runtime and wheels in `src/public/python/`. Pyodide itself (~350 MB to download, ~430 MB unpacked) is kept in `~/.cache/ontobdc-ddock/pyodide`, out of `src`: `ontobdc ddock --update` replaces `src`, and the download is not made again (delete that folder to free the space). A runtime already vendored for the manifest's Pyodide is not vendored again, so a build in a container finds what the build of the host left in `src/public/python/`.
- `src/scripts/local-wheels.mjs` builds local Python packages when their source checkouts are available.
- `npm run dev` and `npm run build` invoke the Python vendoring step automatically through their pre-scripts.
- After the runtime has been prepared, the application serves these Python assets locally rather than loading the interpreter from a CDN.

The first vendoring run requires downloads. Working with local containers does not inherently require a remote OntoBDC server; remote-container and login functions do.

## Repository layout

```text
ontobdc-ddock/
├── docker/                     Dockerfile and Compose configurations
├── src/
│   ├── asset/                  Shared styles, images, configuration
│   ├── ontobdc/
│   │   ├── container/          Container workflows and panels
│   │   ├── run/                CLI command execution workflows
│   │   ├── shared/             Models, adapters, event bus, runtime
│   │   ├── user/               Login and user workflows
│   │   └── web/                Shell, views, UI plugins
│   ├── python/manifest.json    Python runtime dependency manifest
│   ├── scripts/                Python vendoring and build utilities
│   ├── tests/                  Unit and integration-oriented tests
│   ├── index.html
│   ├── package.json
│   └── package-lock.json
└── up.sh                       Docker launch helper
```

The application separates **domain models**, **adapters**, and **plugins**. Its workflows use events, listeners, capabilities, and YAML-defined statecharts. Panels are registered through the application's plugin-loading conventions.

## Development commands

Run these commands from `src/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite with Python assets prepared |
| `npm run build` | Type-check and build the web application |
| `npm run preview` | Serve a built application locally |
| `npm run python:vendor` | Prepare Pyodide and wheels (nothing when `override.runtime` is `server`) |
| `npm run test:unit` | Run TypeScript unit tests |
| `npm run test` | Run the unit test suite |
| `npm run check:arch` | Check architectural dependencies |
| `npm run test:python:container` | Run the Python/container inspection test script |

## Extending dDock

dDock is designed as a generic host for container-oriented capabilities. New behavior should be introduced through the existing **plugin, event, capability, and statechart** conventions rather than by embedding domain-specific logic into the core shell.

Add-ons live in [`ontobdc-ddock-addon`](https://github.com/EliasMPJunior/ontobdc-ddock-addon) (annotations, productivity, social and brasiBIM) and are installed into the application by the `ontobdc view ddock --install` and `--update` commands of `ontobdc-view`. Refer to the current plugin loaders and event contracts under `src/ontobdc/` when adding panels, listeners, or workflows.

The `ontobdc-view` package provides the `ontobdc view ddock --install [github-address]` workflow, which composes a dDock application from a `system.obdc` descriptor and additional packages. It requires an accessible source repository; it is not necessary for running this source checkout. `ontobdc view ddock --update` downloads the application and its packages again and rebuilds it.

## Browser and security notes

- Local file access is mediated by browser permissions and the user-selected directory. Writable operations depend on File System Access API support.
- The Docker setup runs a **Vite development server**. It is not a production deployment configuration.
- The web app's configurable remote API endpoints are independent of its local-file operations.
- Initial setup and rebuilding Python assets may require network access; remote authentication and remote-container operations require access to their configured services.

## License

Licensed under the [Apache License 2.0](LICENSE).
