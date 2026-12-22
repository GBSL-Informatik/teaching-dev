import type { Point, Pose, Shape } from '../../protocol';

/** Converts turtle coordinates (origin in the center, y up) to screen pixels (origin top left, y down). */
export const toScreen = (width: number, height: number, [x, y]: Point): Point => [
    width / 2 + x,
    height / 2 - y
];

/**
 * Places a shape's path (y down) on the screen at a pose, so that its `rotate` direction points along the
 * heading. Screen rotations turn clockwise, while turtle headings turn counterclockwise.
 */
export const shapeMatrix = (width: number, height: number, shape: Shape, pose: Pose): DOMMatrix =>
    new DOMMatrix()
        .translate(...toScreen(width, height, [pose.x, pose.y]))
        .rotate(90 - pose.heading)
        .scale(...shape.stretch)
        // Turns the shape's own direction up, where the turtle's forward points after the rotation above.
        .rotate(shape.rotate - 90)
        .translate(-shape.center[0], -shape.center[1]);
