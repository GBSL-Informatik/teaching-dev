import saveAs from '@tdev-components/utils/saveAs';
import type { EventSource } from '@tdev/pyodide-code/events';
import { action, computed, observable } from 'mobx';
import type { TurtleEvent, TurtleFrame } from '../../protocol';
import type CanvasRenderer from '../rendering/CanvasRenderer';
import { toPng, toSvg } from '../rendering/exports';
import type { Picture } from '../rendering/Picture';
import type TurtleStore from '../stores/TurtleStore';
import Drawing from './Drawing';

/** The turtle screen of one editor: receives the drawing, animates it and passes on events. */
export default class Screen {
    readonly id: string;
    readonly store: TurtleStore;
    /** What the code of this page draws. */
    private readonly drawing = new Drawing();
    private readonly renderers = new Set<CanvasRenderer>();
    private frameRequest?: number;
    @observable accessor editorId: string | undefined = undefined;
    @observable accessor isWindowOpen = false;
    @observable accessor width = this.drawing.scene.width;
    @observable accessor height = this.drawing.scene.height;
    @observable accessor title = this.drawing.scene.title;

    constructor(id: string, store: TurtleStore) {
        this.id = id;
        this.store = store;
    }

    @computed
    get eventSource(): EventSource | undefined {
        if (!this.editorId) {
            return;
        }
        return { extension: this.store.context.name, targetId: this.editorId };
    }

    @computed
    get isConnected(): boolean {
        return !!this.eventSource && this.store.context.events.isConnected(this.eventSource);
    }

    get hasDrawing(): boolean {
        return !this.drawing.isEmpty;
    }

    @action
    receive(editorId: string, frame: TurtleFrame) {
        if (frame.restart) {
            this.stopPreviousEditor(editorId);
            this.restart(editorId);
        }
        this.editorId = editorId;
        this.drawing.draw(editorId, frame.commands);
        this.requestFrame();
    }

    attachRenderer(renderer: CanvasRenderer): () => void {
        this.renderers.add(renderer);
        renderer.draw(this.picture);
        return () => {
            this.renderers.delete(renderer);
        };
    }

    /** Draws with the next animation frame, e.g. after a canvas was resized. */
    requestFrame() {
        this.frameRequest ??= requestAnimationFrame(this.renderFrame);
    }

    /** Closes the window and stops the editor's code, as closing a Tk window ends the program. */
    @action
    close(skipRemoteTrigger: boolean = false) {
        this.isWindowOpen = false;
        if (this.editorId) {
            this.store.stopExecution(this.editorId, skipRemoteTrigger);
        }
    }

    /** Removes the drawing, as if no code had drawn yet. */
    @action
    clear() {
        this.dispose();
        this.drawing.reset();
        this.editorId = undefined;
        this.isWindowOpen = false;
    }

    /** Stops the animation, once no component shows the screen anymore. */
    dispose() {
        if (this.frameRequest !== undefined) {
            cancelAnimationFrame(this.frameRequest);
            this.frameRequest = undefined;
        }
        this.drawing.interrupt();
    }

    /** Emits a click at a position relative to the displayed canvas, from 0 to 1 in both directions. */
    handleClick(left: number, top: number, button: number) {
        const x = (left - 0.5) * this.width;
        const y = (0.5 - top) * this.height;
        this.emit({ type: 'click', payload: { x, y, button } });
    }

    handleKey(type: 'keypress' | 'keyrelease', key: string) {
        this.emit({ type, payload: { key } });
    }

    downloadSvg() {
        saveAs(new Blob([toSvg(this.picture)], { type: 'image/svg+xml' }), `${this.fileName}.svg`);
    }

    async downloadPng() {
        saveAs(await toPng(this.picture), `${this.fileName}.png`);
    }

    private get picture(): Picture {
        const { scene } = this.drawing;
        const { width, height, background } = scene;
        return { width, height, background, layers: [{ scene, opacity: 1 }] };
    }

    private get fileName(): string {
        return (this.title || 'turtle').replace(/[^\w-]+/g, '_');
    }

    /** Editors of the same document root share this screen, e.g. the files of a directory: the newest code gets it. */
    private stopPreviousEditor(editorId: string) {
        if (this.editorId && this.editorId !== editorId) {
            // Only this browser runs the new code: a presentation of the previous code goes on for the others.
            this.store.stopExecution(this.editorId, true);
        }
    }

    private restart(editorId: string) {
        this.drawing.start(editorId);
        this.isWindowOpen = true;
        if (this.store.showsWindow(this.id)) {
            this.store.closeOtherWindows(this);
        }
    }

    private emit(event: TurtleEvent) {
        if (!this.eventSource) {
            return;
        }
        void this.store.context.events.emit<TurtleEvent['payload']>(this.eventSource, event);
    }

    private readonly renderFrame = () => {
        this.frameRequest = undefined;
        const applied = this.drawing.advance(performance.now());
        if (applied.some((command) => command.type === 'focus')) {
            this.focus();
        }
        if (applied.some((command) => command.type === 'screen' || command.type === 'reset')) {
            this.syncScreen();
        }
        for (const renderer of this.renderers) {
            renderer.draw(this.picture);
        }
        if (this.drawing.isAnimating) {
            this.requestFrame();
        }
    };

    @action
    private syncScreen() {
        const { width, height, title } = this.drawing.scene;
        this.width = width;
        this.height = height;
        this.title = title;
    }

    private focus() {
        const [renderer] = this.renderers;
        renderer?.canvas.focus({ preventScroll: true });
    }
}
