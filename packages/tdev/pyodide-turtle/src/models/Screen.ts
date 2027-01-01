import saveAs from '@tdev-components/utils/saveAs';
import type { EventSource } from '@tdev/pyodide-code/events';
import { action, computed, observable } from 'mobx';
import type { TurtleCommand, TurtleEvent, TurtleFrame } from '../../protocol';
import type CanvasRenderer from '../rendering/CanvasRenderer';
import { toPng, toSvg } from '../rendering/exports';
import type { Picture } from '../rendering/Picture';
import type TurtleStore from '../stores/TurtleStore';
import type { CommandMessage } from '../streaming/messages';
import Drawing from './Drawing';
import RemoteDrawing from './RemoteDrawing';
import type Scene from './Scene';

/** The turtle screen of one editor: receives the drawing, animates it and passes on events. */
export default class Screen {
    readonly id: string;
    readonly store: TurtleStore;
    /** What the code of this page draws. */
    private readonly drawing = new Drawing();
    /** What others show on this screen while it is open, by user id. */
    readonly remoteDrawings = observable.map<string, RemoteDrawing>([], { deep: false });
    private readonly renderers = new Set<CanvasRenderer>();
    private frameRequest?: number;
    @observable accessor editorId: string | undefined = undefined;
    @observable accessor isWindowOpen = false;
    /** Keeps the drawings as they are, while the programs go on. Only removing them still has an effect. */
    @observable accessor isFrozen = false;
    /** The person whose drawing stands out from the others. */
    @observable accessor highlightedUserId: string | undefined = undefined;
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

    /** The people whose drawings are on the screen. */
    @computed
    get visibleRemoteDrawings(): RemoteDrawing[] {
        return [...this.remoteDrawings.values()].filter((drawing) => drawing.isVisible);
    }

    @action
    receive(editorId: string, frame: TurtleFrame) {
        if (frame.restart) {
            this.stopPreviousEditor(editorId);
            this.restart(editorId);
        }
        this.editorId = editorId;
        if (this.isFrozen) {
            return;
        }
        this.drawing.draw(editorId, frame.commands);
        this.requestFrame();
    }

    /**
     * Draws the message of another person. Their screen size, background and focus() do not affect this screen.
     * Returns false if an earlier message is missing.
     */
    @action
    receiveRemote(userId: string, message: CommandMessage): boolean {
        if (this.isFrozen) {
            return true;
        }
        const drawing = this.remoteDrawings.get(userId) ?? new RemoteDrawing(userId);
        this.remoteDrawings.set(userId, drawing);
        const isGapless = drawing.receive(message);
        this.requestFrame();
        return isGapless;
    }

    @action
    freeze() {
        this.isFrozen = true;
        this.drawing.interrupt();
        this.remoteDrawings.forEach((drawing) => drawing.stopStream());
        this.requestFrame();
    }

    /** Shows the current picture of the own program. The others send theirs again. */
    @action
    unfreeze(ownPicture: TurtleCommand[]) {
        this.isFrozen = false;
        if (this.editorId && ownPicture.length > 0) {
            this.drawing.start(this.editorId);
            this.drawing.draw(this.editorId, ownPicture);
        }
        this.removeEndedDrawings();
        this.requestFrame();
    }

    @action
    toggleHighlight(userId: string) {
        this.highlightedUserId = this.highlightedUserId === userId ? undefined : userId;
        this.requestFrame();
    }

    /** Removes all drawings; the own program goes on drawing. */
    @action
    wipe() {
        this.drawing.wipe();
        // Wiping applies queued commands at once, which may include the screen size.
        this.syncScreen();
        this.removeRemoteDrawings();
    }

    /** A person no longer shows their drawing. It stays on a frozen screen. */
    endRemoteDrawing(userId: string) {
        const drawing = this.remoteDrawings.get(userId);
        if (drawing) {
            drawing.hasEnded = true;
            this.removeEndedDrawings();
        }
    }

    markRemoteDrawingsEnded() {
        this.remoteDrawings.forEach((drawing) => (drawing.hasEnded = true));
    }

    removeEndedDrawings() {
        if (this.isFrozen) {
            return;
        }
        [...this.remoteDrawings.values()]
            .filter((drawing) => drawing.hasEnded)
            .forEach((drawing) => this.removeRemoteDrawing(drawing.userId));
    }

    @action
    removeRemoteDrawing(userId: string) {
        this.remoteDrawings.delete(userId);
        if (this.highlightedUserId === userId) {
            this.highlightedUserId = undefined;
        }
        this.requestFrame();
    }

    @action
    removeRemoteDrawings() {
        this.remoteDrawings.clear();
        this.highlightedUserId = undefined;
        this.requestFrame();
    }

    attachRenderer(renderer: CanvasRenderer): () => void {
        this.renderers.add(renderer);
        renderer.draw(this.picture, this.highlightedScene);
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
        this.drawing.reset();
        this.syncScreen();
        this.editorId = undefined;
        this.isWindowOpen = false;
        this.requestFrame();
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
        const { width, height, background } = this.drawing.scene;
        const scenes = this.drawings.filter((drawing) => drawing.isVisible).map((drawing) => drawing.scene);
        return { width, height, background, scenes };
    }

    private get drawings(): Drawing[] {
        return [this.drawing, ...this.remoteDrawings.values()];
    }

    private get highlightedScene(): Scene | undefined {
        const drawing = this.highlightedUserId && this.remoteDrawings.get(this.highlightedUserId);
        return drawing && drawing.isVisible ? drawing.scene : undefined;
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
        if (!this.isFrozen) {
            this.drawing.start(editorId);
        }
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
        const now = performance.now();
        const applied = this.drawing.advance(now);
        this.remoteDrawings.forEach((drawing) => drawing.advance(now));
        if (applied.some((command) => command.type === 'focus')) {
            this.focus();
        }
        if (applied.some((command) => command.type === 'screen' || command.type === 'reset')) {
            this.syncScreen();
        }
        for (const renderer of this.renderers) {
            renderer.draw(this.picture, this.highlightedScene);
        }
        if (this.drawings.some((drawing) => drawing.isAnimating)) {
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
