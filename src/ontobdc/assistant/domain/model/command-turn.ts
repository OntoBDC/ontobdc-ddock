import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';

/** What a command turn of the assistant knows once the message is received. */
export type AssistantCommandTurn = {
  message: string;
  language: string;
};

/** What running a command left: the answer, and the help when the command failed without its own usage. */
export type AssistantCommandTurnAnswer = {
  command: string;
  result: CommandExecutionResult;
  failed: boolean;
  /** The help of the command, when the failure itself did not already carry it. */
  help?: CommandExecutionResult;
};

/** What a command turn left: the received message, and the answer of the command. */
export type AssistantCommandTurnResult = AssistantCommandTurn & AssistantCommandTurnAnswer;
