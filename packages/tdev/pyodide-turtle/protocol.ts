/** Turtle coordinates: origin in the center of the screen, y pointing up. */
export type Point = [x: number, y: number];

export interface LineStyle {
    color: string;
    width: number;
}

/** Commands of the Python module, in the order the page animates them. */
export type TurtleCommand =
    | { type: 'reset' }
    | { type: 'screen'; width: number; height: number; background: string; title: string }
    | { type: 'focus' }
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
    | { type: 'fill'; fill: number; points: Point[]; color: string }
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
    | { type: 'clearStamp'; stamp: number }
    | { type: 'clear'; turtle: number };

export interface TurtleFrame {
    /** Set on the first frame of an execution: the page drops what an earlier run drew. */
    restart: boolean;
    commands: TurtleCommand[];
}

export type TurtleEvent =
    | { type: 'click'; payload: { x: number; y: number; button: number } }
    | { type: 'keypress' | 'keyrelease'; payload: { key: string } };
