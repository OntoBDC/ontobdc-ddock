import type { AssistantMobileWelcomePorts } from '@/ontobdc/assistant/plugin/machine/assistant_mobile_welcome/port';
import { runFeatureMessageQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'assistant_mobile_welcome';
const LAYOUT_LOADED = 'presentation.main.layout.loaded';

/** The ports of the running application: the viewport, the feature ontology of the mobile layout, the language of the screen, and the spinner of the assistant. */
export function productionMobileWelcomePorts(): AssistantMobileWelcomePorts {
  return {
    layout: { mobile: isMobile },
    ontology: {
      async load(language, parameters) {
        await waitForPythonReady();
        const { messages } = await runFeatureMessageQuery(SOURCE, LAYOUT_LOADED, 'Mobile', 'Browser', language, parameters);
        return messages;
      },
    },
    locale: {
      language: getLocale,
      applicationWelcome: (language) => Config.lang('applicationWelcome', language),
    },
    presentation: {
      loadingStarted() {
        eventBus.publish('presentation.assistant.welcome.loading.started', SOURCE);
      },
      loadingFinished() {
        eventBus.publish('presentation.assistant.welcome.loading.finished', SOURCE);
      },
    },
  };
}

const bound = new Map<string, AssistantMobileWelcomePorts>();
let fallback: AssistantMobileWelcomePorts | undefined;

/** The ports a run uses when the handler was given none: the ones a test set, or the production ones. */
export function currentMobileWelcomePorts(): AssistantMobileWelcomePorts {
  return fallback ?? productionMobileWelcomePorts();
}

/** The ports of this run: the ones the handler bound, or the ones a test set, or the production ones. */
export function mobileWelcomePortsOf(requestId: string): AssistantMobileWelcomePorts {
  return bound.get(requestId) ?? currentMobileWelcomePorts();
}

/** Keeps the ports of one run, so the capabilities of that run read them. */
export function bindMobileWelcomePorts(requestId: string, ports: AssistantMobileWelcomePorts): void {
  bound.set(requestId, ports);
}

/** Forgets the ports of one run. */
export function releaseMobileWelcomePorts(requestId: string): void {
  bound.delete(requestId);
}

/**
 * Lets a unit test set the ports every run uses when the handler was given none.
 * The running application never calls this.
 */
export function setMobileWelcomePorts(ports: AssistantMobileWelcomePorts | undefined): void {
  fallback = ports;
}
