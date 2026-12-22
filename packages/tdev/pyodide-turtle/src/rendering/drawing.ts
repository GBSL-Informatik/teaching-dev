import type { IconShape, LineStyle, Point, Pose } from '../../protocol';
import type Scene from '../models/Scene';
import type { SceneItem, Sprite } from '../models/Scene';
import { iconTransform, spritePolygon, toScreen, type TransformStep } from './geometry';

type Context = CanvasRenderingContext2D;

/** Draws the whole scene, as for an exported image. */
export const drawScene = (context: Context, scene: Scene) => {
    drawBackground(context, scene);
    for (const item of scene.items) {
        drawItem(context, scene, item);
    }
    drawOverlay(context, scene);
};

export const drawBackground = (context: Context, scene: Scene) => {
    context.clearRect(0, 0, scene.width, scene.height);
    context.fillStyle = scene.background;
    context.fillRect(0, 0, scene.width, scene.height);
};

export const drawItem = (context: Context, scene: Scene, item: SceneItem) => {
    switch (item.kind) {
        case 'path':
            drawPath(context, scene, item.points, item);
            break;
        case 'fill':
            if (item.points && item.color) {
                tracePolygon(context, scene, item.points);
                context.fillStyle = item.color;
                context.fill('evenodd');
            }
            break;
        case 'dot':
            context.beginPath();
            context.arc(
                ...toScreen(scene.width, scene.height, [item.x, item.y]),
                item.size / 2,
                0,
                2 * Math.PI
            );
            context.fillStyle = item.color;
            context.fill();
            break;
        case 'text':
            context.font = item.font;
            context.fillStyle = item.color;
            context.textAlign = item.align;
            context.textBaseline = 'bottom';
            context.fillText(item.text, ...toScreen(scene.width, scene.height, [item.x, item.y]));
            break;
        case 'stamp':
            if (item.icon) {
                drawIcon(context, scene, item.icon, item.icon, item);
            } else {
                drawShape(context, scene, item.points, item);
            }
            break;
    }
};

/** Draws the parts that change while animating: the line being drawn and the turtles. */
export const drawOverlay = (context: Context, scene: Scene) => {
    const line = scene.preview?.line;
    if (line) {
        drawPath(context, scene, [line.from, line.to], line.style);
    }
    for (const [turtle, sprite] of scene.sprites) {
        const preview = scene.preview?.turtle === turtle ? scene.preview : undefined;
        drawSprite(context, scene, preview ? { ...sprite, ...preview } : sprite);
    }
};

export const drawPath = (context: Context, scene: Scene, points: readonly Point[], style: LineStyle) => {
    if (points.length < 2 || style.width <= 0) {
        return;
    }
    context.beginPath();
    points.forEach((point, index) => {
        const [x, y] = toScreen(scene.width, scene.height, point);
        if (index === 0) {
            context.moveTo(x, y);
        } else {
            context.lineTo(x, y);
        }
    });
    context.strokeStyle = style.color;
    context.lineWidth = style.width;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.stroke();
};

const drawSprite = (context: Context, scene: Scene, sprite: Sprite) => {
    if (!sprite.visible) {
        return;
    }
    if (sprite.icon) {
        drawIcon(context, scene, sprite.icon, sprite, sprite);
        return;
    }
    if (sprite.polygon.length > 0) {
        drawShape(context, scene, spritePolygon(sprite), sprite);
    }
};

/** Fills an icon with the fill color; unlike polygons, icons have no outline, which would blur them. */
const drawIcon = (context: Context, scene: Scene, icon: IconShape, pose: Pose, style: { fill: string }) => {
    context.save();
    for (const step of iconTransform(scene.width, scene.height, icon, pose)) {
        applyTransformStep(context, step);
    }
    context.fillStyle = style.fill;
    context.fill(new Path2D(icon.path));
    context.restore();
};

const applyTransformStep = (context: Context, step: TransformStep) => {
    switch (step[0]) {
        case 'translate':
            context.translate(step[1], step[2]);
            break;
        case 'rotate':
            context.rotate((step[1] * Math.PI) / 180);
            break;
        case 'scale':
            context.scale(step[1], step[2]);
            break;
    }
};

const drawShape = (
    context: Context,
    scene: Scene,
    points: readonly Point[],
    style: { fill: string; outline: string; width: number }
) => {
    tracePolygon(context, scene, points);
    context.fillStyle = style.fill;
    context.fill('evenodd');
    if (style.width > 0) {
        context.strokeStyle = style.outline;
        context.lineWidth = style.width;
        context.lineJoin = 'round';
        context.stroke();
    }
};

const tracePolygon = (context: Context, scene: Scene, points: readonly Point[]) => {
    context.beginPath();
    for (const point of points) {
        context.lineTo(...toScreen(scene.width, scene.height, point));
    }
    context.closePath();
};
