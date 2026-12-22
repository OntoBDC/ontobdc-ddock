import source from './standard_tool_turn.yaml?raw';
import { convertStatechart, type StatechartConfig } from '@/ontobdc/shared/adapter/statechart-converter';

/** Provides the statechart definition independently of machine execution. */
export class ToolTurnStatechart {
  static config(): StatechartConfig {
    return convertStatechart(source);
  }
}
