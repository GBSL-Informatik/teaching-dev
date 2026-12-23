import type Scene from '../models/Scene';
import { createContext, drawBackground, drawOverlay } from './drawing';
import type { Picture } from './Picture';
import SceneCanvas from './SceneCanvas';

const FADED_OPACITY = 0.15;

/** Draws a picture onto a canvas: in every frame the finished items of each scene and its turtles on top. */
export default class CanvasRenderer {
    readonly canvas: HTMLCanvasElement;
    private readonly context: CanvasRenderingContext2D;
    private readonly sceneCanvases = new WeakMap<Scene, SceneCanvas>();

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        this.context = createContext(canvas);
    }

    /** With a highlighted scene, the others are faded. */
    draw(picture: Picture, highlighted?: Scene) {
        const scale = this.pixelScale(picture);
        this.resize(picture, scale);
        // The origin of the turtle coordinates is in the center.
        const transform = new DOMMatrix().scale(scale).translate(picture.width / 2, picture.height / 2);
        this.context.resetTransform();
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.context.setTransform(transform);
        drawBackground(this.context, picture);
        for (const scene of picture.scenes) {
            this.context.globalAlpha = highlighted && scene !== highlighted ? FADED_OPACITY : 1;
            const sceneCanvas = this.sceneCanvas(scene);
            sceneCanvas.update(scene, this.canvas, transform);
            this.context.resetTransform();
            this.context.drawImage(sceneCanvas.canvas, 0, 0);
            this.context.setTransform(transform);
            drawOverlay(this.context, scene);
        }
        this.context.globalAlpha = 1;
    }

    /** Canvas pixels per turtle unit, more than the display's resolution if the canvas is shown enlarged. */
    private pixelScale(picture: Picture): number {
        const enlargement = Math.max(1, this.canvas.clientWidth / picture.width);
        return (window.devicePixelRatio || 1) * enlargement;
    }

    private resize(picture: Picture, scale: number) {
        const width = Math.round(picture.width * scale);
        const height = Math.round(picture.height * scale);
        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
        }
    }

    private sceneCanvas(scene: Scene): SceneCanvas {
        const existing = this.sceneCanvases.get(scene);
        if (existing) {
            return existing;
        }
        const sceneCanvas = new SceneCanvas();
        this.sceneCanvases.set(scene, sceneCanvas);
        return sceneCanvas;
    }
}
