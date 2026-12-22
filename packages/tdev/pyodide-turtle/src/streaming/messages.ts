import type { TurtleCommand } from '../../protocol';

/** What a person publishes to the shared screens of a turtle page. */
export type StreamMessage =
    | {
          type: 'commands';
          runId: string;
          /** Counts the messages of a run from 0, so receivers notice a gap. */
          index: number;
          commands: TurtleCommand[];
      }
    | { type: 'clear' };
