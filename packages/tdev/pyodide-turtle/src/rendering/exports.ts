import type { Point, Pose, Shape, ShapeStyle } from '../../protocol';
import type { SceneItem } from '../models/Scene';
import { drawPicture } from './drawing';
import { shapeMatrix, toScreen } from './geometry';
import type { Layer, Picture } from './Picture';

const PNG_SCALE = 2;
const TEXT_ANCHORS = { left: 'start', center: 'middle', right: 'end' } as const;

const escape = (value: string | number) =>
    String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const round = (value: number) => Math.round(value * 100) / 100;

/** Renders the picture as a PNG image with twice the screen resolution. */
export const toPng = (picture: Picture): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = picture.width * PNG_SCALE;
    canvas.height = picture.height * PNG_SCALE;
    const context = canvas.getContext('2d');
    if (!context) {
        return Promise.reject(new Error('The browser could not create a canvas context for the image.'));
    }
    context.scale(PNG_SCALE, PNG_SCALE);
    context.translate(picture.width / 2, picture.height / 2);
    drawPicture(context, picture);
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image.'))));
    });
};

/** Renders the picture, including the visible turtles, as a static SVG document. */
export const toSvg = ({ width, height, background, layers }: Picture): string => {
    const points = (values: readonly Point[]) =>
        values.map((point) => toScreen(point).map(round).join(',')).join(' ');
    const shape = (value: Shape, pose: Pose, style: ShapeStyle) => {
        if (!value.path) {
            return '';
        }
        const { a, b, c, d, e, f } = shapeMatrix(value, pose);
        const matrix = [a, b, c, d, e, f].map((entry) => Math.round(entry * 1000) / 1000).join(' ');
        const stroke =
            style.width > 0
                ? `stroke="${escape(style.outline)}" stroke-width="${style.width}" stroke-linejoin="round" ` +
                  // As on the canvas, the outline width does not grow with shapesize().
                  'vector-effect="non-scaling-stroke"'
                : 'stroke="none"';
        return (
            `<path d="${escape(value.path)}" transform="matrix(${matrix})" fill="${escape(style.fill)}" ` +
            `fill-rule="${value.fillRule}" ${stroke}/>`
        );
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
                const [cx, cy] = toScreen([item.x, item.y]).map(round);
                return `<circle cx="${cx}" cy="${cy}" r="${item.size / 2}" fill="${escape(item.color)}"/>`;
            }
            case 'text': {
                const [x, y] = toScreen([item.x, item.y]).map(round);
                return (
                    `<text x="${x}" y="${y}" style="font: ${escape(item.font)}" fill="${escape(item.color)}" ` +
                    `text-anchor="${TEXT_ANCHORS[item.align]}" dominant-baseline="text-after-edge">` +
                    `${escape(item.text)}</text>`
                );
            }
            case 'stamp':
                return shape(item.shape, item, item);
        }
    };

    const layer = ({ scene, opacity }: Layer): string => {
        const turtles = [...scene.sprites.values()].map((sprite) =>
            sprite.visible && sprite.shape ? shape(sprite.shape, sprite, sprite) : ''
        );
        return [`<g opacity="${opacity}">`, ...scene.items.map(element), ...turtles, '</g>']
            .filter(Boolean)
            .join('\n');
    };

    const [left, top] = [-width / 2, -height / 2];
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
            `viewBox="${left} ${top} ${width} ${height}">`,
        background === 'transparent'
            ? ''
            : `<rect x="${left}" y="${top}" width="100%" height="100%" fill="${escape(background)}"/>`,
        ...layers.map(layer),
        '</svg>'
    ]
        .filter(Boolean)
        .join('\n');
};
