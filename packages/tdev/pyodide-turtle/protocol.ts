/** Turtle coordinates: origin in the center of the screen, y pointing up. */
export type Point = [x: number, y: number];

export interface LineStyle {
    color: string;
    width: number;
}

/** A turtle shape, a registered polygon or an MDI icon, as SVG path data (y pointing down). */
export interface Shape {
    /** Empty for the shape 'blank'. */
    path: string;
    /** The point of the path placed at the turtle's position, e.g. the middle of a 24 × 24 icon. */
    center: [x: number, y: number];
    fillRule: CanvasFillRule;
    /** The direction the shape points as drawn, in degrees (0 right, 90 up); it is turned to the heading. */
    rotate: number;
    /** shapesize(): across and along the turtle's heading. */
    stretch: [across: number, along: number];
}

export interface ShapeStyle {
    fill: string;
    outline: string;
    /** Outline width in pixels, independent of shapesize(). */
    width: number;
}

export interface Pose {
    x: number;
    y: number;
    heading: number;
}

/** Commands of the Python module, in the order the page animates them. */
export type TurtleCommand =
    | { type: 'reset' }
    | { type: 'screen'; width: number; height: number; background: string; title: string }
    | { type: 'focus' }
    | ({ type: 'sprite'; turtle: number; visible: boolean; shape: Shape } & ShapeStyle)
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
    | ({ type: 'stamp'; turtle: number; stamp: number; shape: Shape } & Pose & ShapeStyle)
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
