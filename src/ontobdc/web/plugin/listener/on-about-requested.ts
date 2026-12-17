import { runPackageVersionsQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { commandPackages } from '@/ontobdc/shared/adapter/command-rewriter';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const ABOUT_REQUESTED = 'presentation.main.about.requested';
const SOURCE = 'web_on_about_requested';

/** The packages the application runs on, by the name they are installed under. */
const CORE_PACKAGES = [
  { name: 'ontobdc', label: 'OntoBDC' },
  { name: 'brasidatacenter', label: 'BrasidataCenter' },
];

export class OnAboutRequested {
  private static packages(): Array<{ name: string; label: string }> {
    return [...CORE_PACKAGES, ...commandPackages()];
  }

  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'web',
    description: 'Publishes the versions of the ddock, of the application and of the packages it runs on, which it asks the Python runtime for.',
    arguments: [
      {
        listen: [ABOUT_REQUESTED],
        valued: false,
        description: 'The person opened the about menu.',
        type: 'str',
      },
    ],
  };

  /**
   * Waits for the runtime to be ready and asks its installer (micropip, the `pip`
   * of Pyodide) which version of each package it holds, then publishes
   * `presentation.main.about.found` with them. A package that is not installed has
   * a null version. Asked every time: the runtime is the truth, and it is cheap.
   *
   * When the runtime cannot say (the one at a server, before the person logs in to it), the menu is told why with
   * `presentation.main.about.failed`, and the error goes on to be raised.
   */
  async run(): Promise<void> {
    try {
      await waitForPythonReady();
      const { versions } = await runPackageVersionsQuery(SOURCE, OnAboutRequested.packages().map(({ name }) => name));
      const application = Config.application();
      eventBus.publish('presentation.main.about.found', SOURCE, {
        packages: [
          { name: 'ddock', label: 'dDock', version: __DDOCK_VERSION__ },
          ...(application === null ? [] : [{ name: 'application', label: application.name, version: application.version }]),
          ...OnAboutRequested.packages().map(({ name, label }) => ({ name, label, version: versions[name] ?? null })),
        ],
      });
    } catch (error) {
      eventBus.publish('presentation.main.about.failed', SOURCE, { message: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }
}
