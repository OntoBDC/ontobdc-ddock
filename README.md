# OntoBDC dDock

**dDock** is the browser shell for [OntoBDC](https://github.com/EliasMPJunior/ontobdc-wip) containers. It is the interface layer of [InfoBIM](https://infobim.org) ([databim.tech](https://databim.tech)): document navigation, entity tabs, and the `ontobdc` and `infobim` commands, in a dockable page. Domain screens (IFC, federation, coordination) come from addons, which this checkout does not contain.

Application version in `src/package.json`: 0.5.3. License: [Apache License 2.0](LICENSE).

## Screens in this repository

- **Home:** New workspace (name, then a parent folder; the container is a subfolder), Open workspace, Log in, and Connect. Connect stays disabled until login. On a phone there is no Home tab.
- **Explorer:** files, tags, and history. File actions: open, reload, relate, rename (F2), delete (Del), new folder, upload, refresh. A file that has an alternative also has Open original.
- **Database:** entity groups and tables. New entity, open, sort. On a narrow screen (max-width 768px) each row is a card: the facade field marked `title`, then the fields marked `summary`.
- **Entity tab:** fields from `ontobdc container --entity`, edit, save, discard, delete, refresh, and a comment thread.
- **Viewers:** PDF, DOCX, XLSX, CSV, Markdown, HTML, text, images, and HEIC (the original can be opened beside the converted copy). On a phone, PDF pages are drawn with pdf.js.
- **Assistant:** a message is matched to a command or a greeting from the usage ontology. The matcher is `Xenova/multilingual-e5-small` (`src/scripts/model-manifest.json`). `assistant.intent.minimumScore` in `src/asset/config.yaml` is 0.92. Answers are cards. The message box can attach files, a camera photo, or coordinates.
- **Listing:** a command result opened as a table. A Federated column is filled from `infobim project --federated`.
- **Bottom tabs:** Terminal (xterm), Queue (queued, running, done, failed), System Events.
- **Chrome:** light and dark themes; English, Brazilian Portuguese (`pt-BR`), and Spanish (`es-ES`). On a phone the activity bar is a drawer, tabs open in the assistant pane, and the surface and terminal panes are hidden.

What a container can do still depends on its data, its facades, and whether the browser was given write permission.

## Commands this shell runs

The terminal and the panels send a command line to a queue. In the browser, a Web Worker runs it in Pyodide: `argv[0]` of `infobim` calls `infobim.cli.main`, anything else calls `ontobdc.cli.main`. The worker warms up with `infobim project --list --json` and `infobim annotate --list --json`.

Commands the panels and listeners in this repository issue:

| Command | Where it is used |
| --- | --- |
| `ontobdc init` | New container, in the temporary folder |
| `ontobdc container --refresh` | Explorer Refresh, and after upload |
| `ontobdc container --inspect` | After a container is refreshed or updated |
| `ontobdc container --remote` | Connect |
| `ontobdc container --entity` | Database groups |
| `ontobdc container --entity <type> --create '<json>'` | New entity |
| `ontobdc container --entity <id> --inspect` | Open or refresh an entity |
| `ontobdc container --entity <id> --update '<json>'` | Save, unless an addon registers a saver for that entity |
| `ontobdc container --entity <id> --delete` | Delete |
| `ontobdc container --entity <type> --dataset` | Create the dataset of a type |
| `ontobdc container --entity Day --list` | History |
| `ontobdc context --entity --inspect` | Entity names, no container required |
| `ontobdc context --entity <type> --inspect` | Facade of one type |
| `ontobdc context --kind --inspect` | Words for “container”, no container required |
| `ontobdc comment --guid <id> --list` | Comment thread |
| `ontobdc comment --guid <id> --create <text>` | New comment; optional author |
| `ontobdc comment --update <id> [--text <text>] [--author <name>]` | Edit a comment |
| `ontobdc comment --delete <id>` | Delete a comment |
| `ontobdc annotate --list` | Suggestions in the assistant |
| `infobim project --federated` | Federated column of a listing |
| `infobim project --update <source>` | Treated like `ontobdc container --update` when the container itself was updated |

A local container is the directory the person picks. Opening one reads `.__ontobdc__/ro-crate-metadata.json` and `.__ontobdc__/container.ttl`. Remote containers use the URLs in `src/asset/config.yaml` (`server.url` is `https://api.brasidata.com` in this file).

## Merge, IFC, and the InfoBIM addon

Joining federated elements is an `infobim` command. The terminal of this shell can run it. The [org.infobim addon](https://github.com/EliasMPJunior/databim.tech) (`org.infobim/ddock`) runs it when a part of the federation is opened, and opens the file it writes in the IFC panel:

```text
infobim project --merge-federated (--guid <node-global-id> [--direct] | --direct) [--ifc-class <IfcClass>] [--global-id <project-global-id>]
```

- `--guid` is the GlobalId of a site, building, storey, or space. The command joins every federated element under that node.
- `--direct` keeps only the elements for which that node is the last place. With no `--guid`, it joins the elements that are in no place.
- `--ifc-class` keeps one IFC class, for example `IfcBeam`.
- `--global-id` selects the project. Omitted, the project is the current directory.

`--guid` or `--direct` is required. The same addon’s file menu **Check IFC health** runs:

```text
infobim ifc --health [--global-id <project-global-id>] [--ifc-model-path <model.ifc>]
```

That reports geometric checks and then validates the file against its schema and EXPRESS rules. A double-click in the addon’s IFC view reads the element with:

```text
infobim ifc --guid <element-global-id> --inspect [--global-id <project-global-id>] [--ifc-model-path <model.ifc>]
```

`docs/ifc-element-inspection.md` and `docs/ifc-element-save.md` follow that path through this shell’s event bus.

The `org.infobim` addon’s **Coordination** and **Data Environment** panels provide these operations.

**IDS validation.** **Verify** checks the picked models against the picked `.ids` requirement files and produces a validation report.

**Disciplines.** Elements are organized into the 11 AECO disciplines: Architectural, Facade, Structural, MEP, Mechanical, Electrical, Plumbing, Lighting, Fire life safety, Masterplan, and Civil.

**bSDD.** Classes and properties are labelled from the buildingSMART Data Dictionary in Brazilian Portuguese, English, and Spanish.

**Merge** in Coordination joins the models that were picked (at least two).

## Where the commands run

`override.runtime` in `src/asset/config.yaml` is required. This file sets `browser`. `ontobdc ddock --update` replaces the whole `override` block from the installed system’s `system.obdc`, so that block has to name `runtime` too.

| `runtime` | Commands | What `npm run dev` and `npm run build` download |
| --- | --- | --- |
| `browser` | Pyodide in a Web Worker, and on the server for a project opened after login | Pyodide, the wheels, and, at the first assistant message, the intent model |
| `server` | On the server at `server.url` ([brasiBIM](https://github.com/EliasMPJunior/brasibim)), inside an open project | Nothing. Python and model vendoring exit immediately |

With `server`, the page asks the server for ontology messages (`POST /messages`, before login) and package versions (`GET /versions`, after login). An assistant message is `POST /assistant/<project>`. There is no local folder to open, and a command with no project open is refused. The `brasibim` addon has to be listed in `override.command`.

## Python runtime

`src/python/manifest.json` pins the browser runtime:

| Piece | Pin |
| --- | --- |
| Pyodide | 0.28.3 (tarball sha256 in the manifest). The IfcOpenShell wheel is `ifcopenshell` 0.8.5, `cp313`, so the interpreter is CPython 3.13 |
| `brasidatacenter` | 0.16.1 |
| `ontobdc` | 0.27.1 |
| `infobim` | 0.18.0 |

`src/scripts/vendor-python.mjs` fills `src/public/python/`. Pyodide is cached in `~/.cache/ontobdc-ddock/pyodide` (about 350 MB downloaded, about 430 MB unpacked). A runtime already vendored for that manifest is not downloaded again. `src/scripts/local-wheels.mjs` builds `brasidatacenter`, `ontobdc`, and `infobim` when a checkout is found, in this order: the environment variable the manifest names (`BRASIDATACENTER_SRC`, `ONTOBDC_SRC`, `INFOBIM_SRC`), `/sources/<name>`, then a sibling `brasidatacenter`, `ontobdc` or `ontobdc-wip`, `infobim` or `infobim-wip`. A missing checkout keeps the pin above. A checkout that fails to build stops the start.

Building those wheels needs Python 3 with `build`, `setuptools`, `wheel`, and `hatchling>=1.27`. This repository does not pin a host Python version. The Docker image installs them into `/opt/wheel-build`.

`npm run dev` and `npm run build` run the Python and model vendoring first (`predev`, `prebuild`).

## Run this checkout

From `src/`, with Node. The Docker image is `node:22-alpine` and installs npm 12.2.2. `package.json` has no `engines` field.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite on `0.0.0.0:5172`, after vendoring |
| `npm run build` | `tsc --noEmit` and the Vite build |
| `npm run preview` | Serve the build on port 5172 |
| `npm run python:vendor` | Vendor Pyodide and wheels. No-op when `override.runtime` is `server` |
| `npm run model:vendor` | Vendor the intent model |
| `npm run test:unit` / `npm run test` | Type-check the tests and run Vitest |
| `npm run check:arch` | dependency-cruiser on `ontobdc` |
| `npm run test:python:container` | `scripts/test-container-inspect.mjs` |

Open http://localhost:5172 in a browser with the File System Access API. The first vendoring run needs network access.

Docker, from the repository root:

```sh
./up.sh
./up.sh --sourced
```

`up.sh` runs Compose and opens `http://localhost:${DDOCK_PORT:-5172}`. `--sourced` adds `docker/docker-compose.sources.yml`, which mounts sibling `brasidatacenter` and `ontobdc` checkouts (or `BRASIDATACENTER_SRC` and `ONTOBDC_SRC`). That file does not mount `infobim`. The image runs a Vite dev server. It is not a production deployment. A published release is copied to `OntoBDC/ontobdc-ddock` by `.github/workflows/deploy-production.yml`.

## Layout

```text
ontobdc-ddock/
├── docker/                 Dockerfile (node:22-alpine) and Compose
├── docs/                   IFC inspection and save notes
├── src/
│   ├── asset/              CSS, config.yaml, images
│   ├── ontobdc/
│   │   ├── container/      Explorer, database, entities, open/new/remote
│   │   ├── run/            Command execution
│   │   ├── shared/         Models, command queue, Pyodide worker, i18n
│   │   ├── user/           Login
│   │   └── web/            Shell, viewers, assistant, terminal, queue
│   ├── python/manifest.json
│   ├── scripts/            Vendoring and the container inspect script
│   ├── tests/
│   ├── index.html
│   └── package.json
└── up.sh
```

Addons are loaded from `src/addon/*/ddock/` (listeners, panels, actions, command rewriters). `package.json` lists that folder as an npm workspace. It is empty in this checkout. The `org.infobim` rewriter turns `ontobdc container …` into `infobim project …` and other `ontobdc` commands into `infobim`.

Installing a system (this shell plus the packages named by a `system.obdc`) is done by [ontobdc-view](https://github.com/EliasMPJunior/ontobdc-view):

```text
ontobdc view ddock --install [github-address]
ontobdc view ddock --update
```

`ontobdc ddock` in ontobdc forwards to that package. `--install` reads `system.obdc` in the current directory and, when given an address, the GitHub repository of dDock (otherwise the OntoBDC dDock repository, branch `master`, else `main`). `--update` downloads that dDock and its packages again and rebuilds. Neither command is required to run this checkout.

## Related repositories

| Repository | Role |
| --- | --- |
| [ontobdc-wip](https://github.com/EliasMPJunior/ontobdc-wip) | OntoBDC engine and the `ontobdc` CLI (`ontobdc` 0.27.1) |
| [infobim-wip](https://github.com/EliasMPJunior/infobim-wip) | InfoBIM CLI and engine (`infobim` 0.18.0 on PyPI): projects, IFC, federation, merge |
| [databim.tech](https://github.com/EliasMPJunior/databim.tech) | Web app. The `org.infobim` addon is the IFC view, Data Environment (disciplines and bSDD labels), and Coordination (IDS validation and merge of picked models) |
| [ontobdc-addon](https://github.com/EliasMPJunior/ontobdc-addon) | Annotation, productivity, and social panels, and the `brasibim` addon |
| [brasibim](https://github.com/EliasMPJunior/brasibim) | Django server used when `override.runtime` is `server` |
| [ontobdc-view](https://github.com/EliasMPJunior/ontobdc-view) | `ontobdc view ddock --install` / `--update` |
| [brasidatacenter](https://github.com/EliasMPJunior/brasidatacenter) | Usage ontology the assistant matches against (`ontology/tool/ontobdc/usage`) |

Built by BrasiData (Elias Paixão, [EliasMPJunior](https://github.com/EliasMPJunior)).
