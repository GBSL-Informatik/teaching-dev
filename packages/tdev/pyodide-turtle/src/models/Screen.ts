import saveAs from '@tdev-components/utils/saveAs';
import type { EventSource } from '@tdev/pyodide-code/events';
import { action, computed, observable } from 'mobx';
import type { TurtleEvent, TurtleFrame } from '../../protocol';
import type CanvasRenderer from '../rendering/CanvasRenderer';
import { toPng, toSvg } from '../rendering/exports';
import type TurtleStore from '../stores/TurtleStore';
import Animation from './Animation';
import Scene from './Scene';

/** The turtle screen of one editor: receives the drawing, animates it and passes on events. */
export default class Screen {
    readonly id: string;
    readonly store: TurtleStore;
    // Not observable: the scene changes at animation rate and is drawn directly by the renderers.
    readonly scene = new Scene();
    private readonly animation = new Animation(this.scene);
    private readonly renderers = new Set<CanvasRenderer>();
    private frameRequest?: number;
    @observable accessor editorId: string | undefined = undefined;
    @observable accessor hasDrawing = false;
    @observable accessor isWindowOpen = false;
    @observable accessor width = this.scene.width;
    @observable accessor height = this.scene.height;
    @observable accessor title = this.scene.title;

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

    @action
    receive(editorId: string, frame: TurtleFrame) {
        if (frame.restart) {
            this.stopPreviousEditor(editorId);
            this.restart();
        }
        this.editorId = editorId;
        this.animation.enqueue(frame.commands);
        this.hasDrawing = true;
        this.requestFrame();
    }

    attachRenderer(renderer: CanvasRenderer): () => void {
        this.renderers.add(renderer);
        renderer.draw(this.scene);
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
        this.scene.apply({ type: 'reset' });
        this.editorId = undefined;
        this.hasDrawing = false;
        this.isWindowOpen = false;
    }

    /** Stops the animation, once no component shows the screen anymore. */
    dispose() {
        if (this.frameRequest !== undefined) {
            cancelAnimationFrame(this.frameRequest);
            this.frameRequest = undefined;
        }
        this.animation.clear();
    }

    /** Emits a click at a position relative to the displayed canvas, from 0 to 1 in both directions. */
    handleClick(left: number, top: number, button: number) {
        const x = (left - 0.5) * this.scene.width;
        const y = (0.5 - top) * this.scene.height;
        this.emit({ type: 'click', payload: { x, y, button } });
    }

    handleKey(type: 'keypress' | 'keyrelease', key: string) {
        this.emit({ type, payload: { key } });
    }

    downloadSvg() {
        saveAs(new Blob([toSvg(this.scene)], { type: 'image/svg+xml' }), `${this.fileName}.svg`);
    }

    async downloadPng() {
        saveAs(await toPng(this.scene), `${this.fileName}.png`);
    }

    private get fileName(): string {
        return (this.scene.title || 'turtle').replace(/[^\w-]+/g, '_');
    }

    /** Editors of the same document root share this screen, e.g. the files of a directory: the newest code gets it. */
    private stopPreviousEditor(editorId: string) {
        if (this.editorId && this.editorId !== editorId) {
            // Only this browser runs the new code: a presentation of the previous code goes on for the others.
            this.store.stopExecution(this.editorId, true);
        }
    }

    private restart() {
        this.animation.clear();
        this.scene.apply({ type: 'reset' });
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
        const applied = this.animation.advance(performance.now());
        if (applied.some((command) => command.type === 'focus')) {
            this.focus();
        }
        if (applied.some((command) => command.type === 'screen' || command.type === 'reset')) {
            this.syncScreen();
        }
        for (const renderer of this.renderers) {
            renderer.draw(this.scene);
        }
        if (!this.animation.isIdle) {
            this.requestFrame();
        }
    };

    @action
    private syncScreen() {
        this.width = this.scene.width;
        this.height = this.scene.height;
        this.title = this.scene.title;
    }

    private focus() {
        const [renderer] = this.renderers;
        renderer?.canvas.focus({ preventScroll: true });
    }
}
