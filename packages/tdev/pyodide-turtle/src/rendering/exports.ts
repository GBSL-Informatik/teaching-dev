import type { IconShape, Point, Pose } from '../../protocol';
import type Scene from '../models/Scene';
import type { SceneItem } from '../models/Scene';
import { drawScene } from './drawing';
import { iconTransform, spritePolygon, toScreen } from './geometry';

const PNG_SCALE = 2;
const TEXT_ANCHORS = { left: 'start', center: 'middle', right: 'end' } as const;

const escape = (value: string | number) =>
    String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const round = (value: number) => Math.round(value * 100) / 100;

/** Renders the scene as a PNG image with twice the screen resolution. */
export const toPng = (scene: Scene): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = scene.width * PNG_SCALE;
    canvas.height = scene.height * PNG_SCALE;
    const context = canvas.getContext('2d');
    if (!context) {
        return Promise.reject(new Error('The browser could not create a canvas context for the image.'));
    }
    context.scale(PNG_SCALE, PNG_SCALE);
    drawScene(context, scene);
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image.'))));
    });
};

/** Renders the scene, including the visible turtles, as a static SVG document. */
export const toSvg = (scene: Scene): string => {
    const points = (values: readonly Point[]) =>
        values.map((point) => toScreen(scene.width, scene.height, point).map(round).join(',')).join(' ');
    const shape = (values: readonly Point[], style: { fill: string; outline: string; width: number }) =>
        `<polygon points="${points(values)}" fill="${escape(style.fill)}" fill-rule="evenodd" ` +
        `stroke="${escape(style.outline)}" stroke-width="${style.width}" stroke-linejoin="round"/>`;
    const icon = (shape: IconShape, pose: Pose, style: { fill: string }) => {
        const transform = iconTransform(scene.width, scene.height, shape, pose)
            .map(([operation, ...values]) => `${operation}(${values.map(round).join(' ')})`)
            .join(' ');
        return `<path d="${escape(shape.path)}" fill="${escape(style.fill)}" transform="${transform}"/>`;
    };

    const element = (item: SceneItem): string => {
        switch (item.kind) {
            case 'path':
                return (
                    `<polyline points="${points(item.points)}" fill="none" stroke="${escape(item.color)}" ` +
                    `stroke-width="${item.width}" stroke-linecap="round" stroke-linejoin="round"/>`
                );
            case 'fill':
                if (!item.points || !item.color) {
                    return '';
                }
                return `<polygon points="${points(item.points)}" fill="${escape(item.color)}" fill-rule="evenodd"/>`;
            case 'dot': {
                const [cx, cy] = toScreen(scene.width, scene.height, [item.x, item.y]).map(round);
                return `<circle cx="${cx}" cy="${cy}" r="${item.size / 2}" fill="${escape(item.color)}"/>`;
            }
            case 'text': {
                const [x, y] = toScreen(scene.width, scene.height, [item.x, item.y]).map(round);
                return (
                    `<text x="${x}" y="${y}" style="font: ${escape(item.font)}" fill="${escape(item.color)}" ` +
                    `text-anchor="${TEXT_ANCHORS[item.align]}" dominant-baseline="text-after-edge">` +
                    `${escape(item.text)}</text>`
                );
            }
            case 'stamp':
                return item.icon ? icon(item.icon, item.icon, item) : shape(item.points, item);
        }
    };

    const turtles = [...scene.sprites.values()]
        .filter((sprite) => sprite.visible && (sprite.icon || sprite.polygon.length > 0))
        .map((sprite) =>
            sprite.icon ? icon(sprite.icon, sprite, sprite) : shape(spritePolygon(sprite), sprite)
        );
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" ` +
            `viewBox="0 0 ${scene.width} ${scene.height}">`,
        scene.background === 'transparent'
            ? ''
            : `<rect width="100%" height="100%" fill="${escape(scene.background)}"/>`,
        ...scene.items.map(element),
        ...turtles,
        '</svg>'
    ]
        .filter(Boolean)
        .join('\n');
};
