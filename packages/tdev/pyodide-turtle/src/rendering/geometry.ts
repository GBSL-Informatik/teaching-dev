import type { IconShape, Point, Pose } from '../../protocol';
import type { Sprite } from '../models/Scene';

/** Converts turtle coordinates (origin in the center, y up) to screen pixels (origin top left, y down). */
export const toScreen = (width: number, height: number, [x, y]: Point): Point => [
    width / 2 + x,
    height / 2 - y
];

/** Places a sprite's shape polygon (y forward, x to the right) at its position and heading. */
export const spritePolygon = (sprite: Pick<Sprite, 'polygon' | 'x' | 'y' | 'heading'>): Point[] => {
    const radians = (sprite.heading * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    return sprite.polygon.map(([px, py]) => [sprite.x + py * cos + px * sin, sprite.y + py * sin - px * cos]);
};

const ICON_SIZE = 24;

export type TransformStep = ['translate', number, number] | ['rotate', number] | ['scale', number, number];

/**
 * Places an icon (24 × 24, y down) centered at a pose, so that its `rotate` direction points along the
 * heading. Screen rotations turn clockwise, while turtle headings turn counterclockwise.
 */
export const iconTransform = (
    width: number,
    height: number,
    icon: IconShape,
    pose: Pose
): TransformStep[] => [
    ['translate', ...toScreen(width, height, [pose.x, pose.y])],
    ['rotate', 90 - pose.heading],
    ['scale', ...icon.stretch],
    // Turns the icon's own direction up, where the turtle's forward points after the rotation above.
    ['rotate', icon.rotate - 90],
    ['translate', -ICON_SIZE / 2, -ICON_SIZE / 2]
];
