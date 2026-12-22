import type { LineStyle, Point, Pose, Shape, ShapeStyle } from '../../protocol';
import type Scene from '../models/Scene';
import type { SceneItem, Sprite } from '../models/Scene';
import { shapeMatrix, toScreen } from './geometry';
import type { Picture } from './Picture';

type Context = CanvasRenderingContext2D;

export const createContext = (canvas: HTMLCanvasElement): Context => {
    const context = canvas.getContext('2d');
    if (!context) {
        throw new Error('The browser could not create a canvas context for the turtle.');
    }
    return context;
};

/** Draws a whole picture, as for an exported image. */
export const drawPicture = (context: Context, picture: Picture) => {
    drawBackground(context, picture);
    for (const { scene, opacity } of picture.layers) {
        context.globalAlpha = opacity;
        for (const item of scene.items) {
            drawItem(context, item);
        }
        drawOverlay(context, scene);
    }
};

export const drawBackground = (context: Context, { width, height, background }: Picture) => {
    context.fillStyle = background;
    context.fillRect(-width / 2, -height / 2, width, height);
};

export const drawItem = (context: Context, item: SceneItem) => {
    switch (item.kind) {
        case 'path':
            drawPath(context, item.points, item);
            break;
        case 'fill':
            if (item.points && item.color) {
                tracePolygon(context, item.points);
                context.fillStyle = item.color;
                context.fill('evenodd');
            }
            break;
        case 'dot':
            context.beginPath();
            context.arc(...toScreen([item.x, item.y]), item.size / 2, 0, 2 * Math.PI);
            context.fillStyle = item.color;
            context.fill();
            break;
        case 'text':
            context.font = item.font;
            context.fillStyle = item.color;
            context.textAlign = item.align;
            context.textBaseline = 'bottom';
            context.fillText(item.text, ...toScreen([item.x, item.y]));
            break;
        case 'stamp':
            drawShape(context, item.shape, item, item);
            break;
    }
};

/** Draws the parts that change while animating: the line being drawn and the turtles. */
export const drawOverlay = (context: Context, scene: Scene) => {
    const line = scene.preview?.line;
    if (line) {
        drawPath(context, [line.from, line.to], line.style);
    }
    for (const [turtle, sprite] of scene.sprites) {
        const preview = scene.preview?.turtle === turtle ? scene.preview : undefined;
        drawSprite(context, preview ? { ...sprite, ...preview } : sprite);
    }
};

export const drawPath = (context: Context, points: readonly Point[], style: LineStyle) => {
    if (points.length < 2 || style.width <= 0) {
        return;
    }
    context.beginPath();
    points.forEach((point, index) => {
        const [x, y] = toScreen(point);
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

const drawSprite = (context: Context, sprite: Sprite) => {
    if (sprite.visible && sprite.shape) {
        drawShape(context, sprite.shape, sprite, sprite);
    }
};

const drawShape = (context: Context, shape: Shape, pose: Pose, style: ShapeStyle) => {
    if (!shape.path) {
        return;
    }
    // Placing the path instead of transforming the context keeps the outline width independent of shapesize().
    const path = new Path2D();
    path.addPath(new Path2D(shape.path), shapeMatrix(shape, pose));
    context.fillStyle = style.fill;
    context.fill(path, shape.fillRule);
    if (style.width > 0) {
        context.strokeStyle = style.outline;
        context.lineWidth = style.width;
        context.lineJoin = 'round';
        context.stroke(path);
    }
};

const tracePolygon = (context: Context, points: readonly Point[]) => {
    context.beginPath();
    for (const point of points) {
        context.lineTo(...toScreen(point));
    }
    context.closePath();
};
