/** Turtle coordinates: origin in the center of the screen, y pointing up. */
export type Point = [x: number, y: number];

export interface LineStyle {
    color: string;
    width: number;
}

/**
 * Commands of the Python module, in the order Python sent them. A command with a `turtle` waits only
 * for that turtle's earlier commands while the screen is `parallel`; all others wait for every
 * earlier command.
 */
export type TurtleCommand =
    | { type: 'reset' }
    | { type: 'screen'; width: number; height: number; background: string; title: string; parallel: boolean }
    | { type: 'focus' }
    /** Lets every turtle wait until all turtles finished their earlier commands. */
    | { type: 'sync' }
    | {
          type: 'sprite';
          turtle: number;
          visible: boolean;
          /** Shape polygon with y pointing forward and x to the turtle's right, as in CPython. */
          polygon: Point[];
          fill: string;
          outline: string;
          width: number;
      }
    | { type: 'move'; turtle: number; x: number; y: number; duration: number; line?: LineStyle }
    | { type: 'turn'; turtle: number; heading: number; delta: number; duration: number }
    | { type: 'beginFill'; turtle: number; fill: number }
    | { type: 'fill'; turtle: number; fill: number; points: Point[]; color: string }
    | { type: 'dot'; turtle: number; x: number; y: number; size: number; color: string }
    | {
          type: 'text';
          turtle: number;
          x: number;
          y: number;
          text: string;
          align: 'left' | 'center' | 'right';
          font: string;
          color: string;
      }
    | {
          type: 'stamp';
          turtle: number;
          stamp: number;
          points: Point[];
          fill: string;
          outline: string;
          width: number;
      }
    | { type: 'clearStamp'; turtle: number; stamp: number }
    | { type: 'clear'; turtle: number };

export interface TurtleFrame {
    /** Set on the first frame of an execution: the page drops what an earlier run drew. */
    restart: boolean;
    commands: TurtleCommand[];
}

export type TurtleEvent =
    | { type: 'click'; payload: { x: number; y: number; button: number } }
    | { type: 'keypress' | 'keyrelease'; payload: { key: string } };
