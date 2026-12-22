import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import { runCommandUtterancesQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { embed } from '@/ontobdc/shared/adapter/intent-matcher';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { loadToolCatalog } from '@/ontobdc/tool/adapter/tool-catalog';
import { ToolExecutor } from '@/ontobdc/tool/adapter/tool-executor';
import { ToolModels } from '@/ontobdc/tool/adapter/tool-model-registry';
import type { Confirm, ToolFunction } from '@/ontobdc/tool/domain/model/tool';
import type { ToolTurnDependencies } from '@/ontobdc/tool/domain/model/turn';
import { ToolTurnMachine } from '@/ontobdc/tool/plugin/machine/tool_turn/machine';

const TURN_REQUESTED = 'presentation.assistant.tool.turn.requested';
type TurnRequested = AppEventMap[typeof TURN_REQUESTED];

const SOURCE = 'tool_on_tool_turn_requested';

/** The catalog of each language, read once: the tools do not change while the page is open. */
const catalogs = new Map<string, Promise<ToolFunction[]>>();
/** The ways of asking of each language, read once; the array is the same each time, which is what the ranker is kept by. */
const utterances = new Map<string, Promise<{ interpretation: string; utterance: string }[]>>();

const kept = <T>(cache: Map<string, Promise<T>>, language: string, load: () => Promise<T>): Promise<T> => {
  const known = cache.get(language);
  if (known) return known;
  const loading = load();
  cache.set(language, loading);
  loading.catch(() => { if (cache.get(language) === loading) cache.delete(language); });
  return loading;
};

export class OnToolTurnRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'tool',
    description: 'Answers a message of the person with a language model that may call the tools of InfoBIM, and publishes how the turn ended.',
    arguments: [
      {
        listen: [TURN_REQUESTED],
        valued: true,
        parameter: 'message',
        description: 'What the person wrote, with the language to answer in.',
        type: 'str',
      },
    ],
  };

  private readonly request: TurnRequested | undefined;

  constructor(event: AppEvent) {
    this.request = event.payload as TurnRequested | undefined;
  }

  /** Runs the turn and publishes exactly one event: `turn.answered`, or `turn.failed` with the reason. */
  async run(): Promise<void> {
    const request = this.request;
    if (!request?.requestId) throw new Error('The turn request has no requestId.');
    try {
      await waitForPythonReady();
      const outcome = await new ToolTurnMachine(request, this.dependencies(request)).execute();
      eventBus.publish('presentation.assistant.tool.turn.answered', SOURCE, {
        requestId: request.requestId, state: outcome.state, text: outcome.text, calls: outcome.records,
      });
    } catch (error) {
      eventBus.publish('presentation.assistant.tool.turn.failed', SOURCE, {
        requestId: request.requestId, message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private dependencies(request: TurnRequested): ToolTurnDependencies {
    return {
      model: ToolModels.current(),
      embed,
      executor: new ToolExecutor(),
      settings: {
        minimumScore: Config.number('assistant.tool.minimumScore'),
        confident: Config.number('assistant.tool.confident'),
        offered: Config.number('assistant.tool.offered'),
        maxCalls: Config.number('assistant.tool.maxCalls'),
      },
      loadCatalog: (language) => {
        const catalogLanguage = language.toLowerCase();
        return kept(catalogs, catalogLanguage, () => loadToolCatalog(SOURCE, catalogLanguage));
      },
      loadUtterances: (language) => kept(utterances, language, async () => (await runCommandUtterancesQuery(SOURCE, language)).utterances),
      ...(request.confirmMutations ? { confirm: this.confirm(request.requestId) } : {}),
    };
  }

  /** Asks the interface, by events, and waits for its answer: nobody answering is an interface that was asked to confirm and cannot. */
  private confirm(requestId: string): Confirm {
    return (call) => new Promise<boolean>((resolve) => {
      const confirmationId = crypto.randomUUID();
      const stop = eventBus.subscribe('presentation.assistant.tool.confirmation.answered', (event) => {
        if (event.payload?.confirmationId !== confirmationId) return;
        stop();
        resolve(event.payload.allowed);
      });
      eventBus.publish('presentation.assistant.tool.confirmation.requested', SOURCE, {
        requestId, confirmationId, name: call.name, arguments: call.arguments, argv: call.argv,
      });
    });
  }
}
