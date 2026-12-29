import type { FeatureMessage } from '@/ontobdc/shared/domain/model/python-command';

/** What a mobile welcome of the assistant knows once the layout is loaded. */
export type AssistantMobileWelcomeTurn = {
  language: string;
};

/** The messages the ontology has for the mobile welcome, with the options each one offers. */
export type AssistantMobileWelcomeFound = {
  messages: FeatureMessage[];
};

/** What a mobile welcome left: the language, and the messages that were shown. */
export type AssistantMobileWelcomeResult = AssistantMobileWelcomeTurn & AssistantMobileWelcomeFound;
