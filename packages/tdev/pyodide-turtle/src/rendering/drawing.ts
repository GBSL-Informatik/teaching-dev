import type { LineStyle, Point, Pose, Shape, ShapeStyle } from '../../protocol';
import type Scene from '../models/Scene';
import type { SceneItem, Sprite } from '../models/Scene';
import { shapeMatrix, toScreen } from './geometry';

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
            drawShape(context, scene, item.shape, item, item);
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
    if (sprite.visible && sprite.shape) {
        drawShape(context, scene, sprite.shape, sprite, sprite);
    }
};

const drawShape = (context: Context, scene: Scene, shape: Shape, pose: Pose, style: ShapeStyle) => {
    if (!shape.path) {
        return;
    }
    // Placing the path instead of transforming the context keeps the outline width independent of shapesize().
    const path = new Path2D();
    path.addPath(new Path2D(shape.path), shapeMatrix(scene.width, scene.height, shape, pose));
    context.fillStyle = style.fill;
    context.fill(path, shape.fillRule);
    if (style.width > 0) {
        context.strokeStyle = style.outline;
        context.lineWidth = style.width;
        context.lineJoin = 'round';
        context.stroke(path);
    }
};

const tracePolygon = (context: Context, scene: Scene, points: readonly Point[]) => {
    context.beginPath();
    for (const point of points) {
        context.lineTo(...toScreen(scene.width, scene.height, point));
    }
    context.closePath();
};
