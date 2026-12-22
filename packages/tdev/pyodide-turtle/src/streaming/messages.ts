import type { TurtleCommand } from '../../protocol';

declare module '@tdev-api/IoEventTypes' {
    export interface ActionMap {
        /** A teacher clears the turtle page with this id for everyone in the addressed groups. */
        ['turtle-clear']: { type: 'turtle-clear'; screenId: string };
    }
}

/** What a person publishes to the shared screens of a turtle page. */
export type StreamMessage =
    | {
          type: 'commands';
          runId: string;
          /** Counts the messages of a run from 0, so receivers notice a gap. */
          index: number;
          commands: TurtleCommand[];
          /** False for the first parts of a split frame: screens draw it once its last part arrives. */
          complete: boolean;
      }
    | { type: 'clear' };
