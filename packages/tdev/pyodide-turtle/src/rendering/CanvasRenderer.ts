import type Scene from '../models/Scene';
import { drawBackground, drawItem, drawOverlay, drawPath } from './drawing';

const getContext = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
    const context = canvas.getContext('2d');
    if (!context) {
        throw new Error('The browser could not create a canvas context for the turtle.');
    }
    return context;
};

/**
 * Draws a scene onto a canvas. Finished items are kept on a layer canvas that only receives
 * new items, so long drawings stay fast; the turtles are drawn on top in every frame.
 */
export default class CanvasRenderer {
    readonly canvas: HTMLCanvasElement;
    private readonly context: CanvasRenderingContext2D;
    private readonly layer: HTMLCanvasElement;
    private readonly layerContext: CanvasRenderingContext2D;
    private drawnRevision = -1;
    private drawnItems = 0;
    /** Points of the last drawn item, since a path grows while the turtle keeps drawing. */
    private drawnPoints = 0;

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        this.context = getContext(canvas);
        this.layer = document.createElement('canvas');
        this.layerContext = getContext(this.layer);
    }

    draw(scene: Scene) {
        const scale = this.pixelScale(scene);
        const resized = this.resize(scene, scale);
        if (resized || scene.revision !== this.drawnRevision) {
            this.redrawLayer(scene, scale);
        } else {
            this.drawNewItems(scene);
        }
        this.context.setTransform(scale, 0, 0, scale, 0, 0);
        this.context.clearRect(0, 0, scene.width, scene.height);
        this.context.drawImage(this.layer, 0, 0, scene.width, scene.height);
        drawOverlay(this.context, scene);
    }

    /** Canvas pixels per turtle unit, more than the display's resolution if the canvas is shown enlarged. */
    private pixelScale(scene: Scene): number {
        const enlargement = Math.max(1, this.canvas.clientWidth / scene.width);
        return (window.devicePixelRatio || 1) * enlargement;
    }

    private resize(scene: Scene, scale: number): boolean {
        const width = Math.round(scene.width * scale);
        const height = Math.round(scene.height * scale);
        if (this.canvas.width === width && this.canvas.height === height) {
            return false;
        }
        this.canvas.width = this.layer.width = width;
        this.canvas.height = this.layer.height = height;
        return true;
    }

    private redrawLayer(scene: Scene, scale: number) {
        this.layerContext.setTransform(scale, 0, 0, scale, 0, 0);
        drawBackground(this.layerContext, scene);
        this.drawnRevision = scene.revision;
        this.drawnItems = 0;
        this.drawnPoints = 0;
        this.drawNewItems(scene);
    }

    private drawNewItems(scene: Scene) {
        const lastDrawn = scene.items[this.drawnItems - 1];
        if (lastDrawn?.kind === 'path' && lastDrawn.points.length > this.drawnPoints) {
            drawPath(this.layerContext, scene, lastDrawn.points.slice(this.drawnPoints - 1), lastDrawn);
        }
        for (const item of scene.items.slice(this.drawnItems)) {
            drawItem(this.layerContext, scene, item);
        }
        this.drawnItems = scene.items.length;
        const last = scene.items.at(-1);
        this.drawnPoints = last?.kind === 'path' ? last.points.length : 0;
    }
}
