import type Scene from '../models/Scene';
import { createContext, drawItem, drawPath } from './drawing';

/**
 * Keeps the finished items of a scene drawn on a canvas of its own, which only receives new items,
 * so long drawings stay fast.
 */
export default class SceneCanvas {
    readonly canvas: HTMLCanvasElement;
    private readonly context: CanvasRenderingContext2D;
    private drawnRevision = -1;
    private drawnTransform = '';
    private drawnItems = 0;
    /** Points of the last drawn item, since a path grows while the turtle keeps drawing. */
    private drawnPoints = 0;

    constructor() {
        this.canvas = document.createElement('canvas');
        this.context = createContext(this.canvas);
    }

    /** Draws what is missing, with the size and transform of the canvas the scene is shown on. */
    update(scene: Scene, { width, height }: HTMLCanvasElement, transform: DOMMatrix) {
        const resized = this.canvas.width !== width || this.canvas.height !== height;
        // The scale may change without the size, e.g. in fullscreen when the screen gets more turtle units.
        const transformed = transform.toString() !== this.drawnTransform;
        if (resized || transformed || scene.revision !== this.drawnRevision) {
            // Setting the size also clears the canvas.
            this.canvas.width = width;
            this.canvas.height = height;
            this.context.setTransform(transform);
            this.drawnTransform = transform.toString();
            this.drawnRevision = scene.revision;
            this.drawnItems = 0;
            this.drawnPoints = 0;
        }
        this.drawNewItems(scene);
    }

    private drawNewItems(scene: Scene) {
        const lastDrawn = scene.items[this.drawnItems - 1];
        if (lastDrawn?.kind === 'path' && lastDrawn.points.length > this.drawnPoints) {
            drawPath(this.context, lastDrawn.points.slice(this.drawnPoints - 1), lastDrawn);
        }
        for (const item of scene.items.slice(this.drawnItems)) {
            drawItem(this.context, item);
        }
        this.drawnItems = scene.items.length;
        const last = scene.items.at(-1);
        this.drawnPoints = last?.kind === 'path' ? last.points.length : 0;
    }
}
