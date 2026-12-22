import type { Point, Pose, Shape } from '../../protocol';

/** Converts turtle coordinates (y up) to those of the canvas or image (y down), both with the origin in the center. */
export const toScreen = ([x, y]: Point): Point => [x, -y];

/**
 * Places a shape's path (y down) on the screen at a pose, so that its `rotate` direction points along the
 * heading. Screen rotations turn clockwise, while turtle headings turn counterclockwise.
 */
export const shapeMatrix = (shape: Shape, pose: Pose): DOMMatrix =>
    new DOMMatrix()
        .translate(...toScreen([pose.x, pose.y]))
        .rotate(90 - pose.heading)
        .scale(...shape.stretch)
        // Turns the shape's own direction up, where the turtle's forward points after the rotation above.
        .rotate(shape.rotate - 90)
        .translate(-shape.center[0], -shape.center[1]);
