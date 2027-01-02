import { action, computed, observable } from 'mobx';
import type { CommandMessage } from '../streaming/messages';
import RemoteDrawing from './RemoteDrawing';
import type Scene from './Scene';
import type Screen from './Screen';

/** What others show on a screen while it is open, by user id. Only turtle activities receive any. */
export default class RemoteDrawings {
    private readonly screen: Pick<Screen, 'isFrozen' | 'requestFrame'>;
    private readonly drawings = observable.map<string, RemoteDrawing>([], { deep: false });
    /** The person whose drawing stands out from the others. */
    @observable accessor highlightedUserId: string | undefined = undefined;

    constructor(screen: Pick<Screen, 'isFrozen' | 'requestFrame'>) {
        this.screen = screen;
    }

    /** The people whose drawings are on the screen. */
    @computed
    get visible(): RemoteDrawing[] {
        return this.all.filter((drawing) => drawing.isVisible);
    }

    get all(): RemoteDrawing[] {
        return [...this.drawings.values()];
    }

    get highlightedScene(): Scene | undefined {
        const drawing = this.highlightedUserId && this.drawings.get(this.highlightedUserId);
        return drawing && drawing.isVisible ? drawing.scene : undefined;
    }

    /**
     * Draws the message of another person. Their screen size, background and focus() do not affect the screen.
     * Returns false if an earlier message is missing.
     */
    @action
    receive(userId: string, message: CommandMessage): boolean {
        if (this.screen.isFrozen) {
            return true;
        }
        const drawing = this.drawings.get(userId) ?? new RemoteDrawing(userId);
        this.drawings.set(userId, drawing);
        const isGapless = drawing.receive(message);
        this.screen.requestFrame();
        return isGapless;
    }

    /** Keeps what is drawn so far, e.g. while the screen is frozen. */
    stopStreams() {
        this.drawings.forEach((drawing) => drawing.stopStream());
    }

    @action
    toggleHighlight(userId: string) {
        this.highlightedUserId = this.highlightedUserId === userId ? undefined : userId;
        this.screen.requestFrame();
    }

    /** A person no longer shows their drawing. It stays on a frozen screen. */
    end(userId: string) {
        const drawing = this.drawings.get(userId);
        if (drawing) {
            drawing.markEnded();
            this.removeEnded();
        }
    }

    markAllEnded() {
        this.drawings.forEach((drawing) => drawing.markEnded());
    }

    removeEnded() {
        if (this.screen.isFrozen) {
            return;
        }
        this.all.filter((drawing) => drawing.hasEnded).forEach((drawing) => this.remove(drawing.userId));
    }

    @action
    remove(userId: string) {
        this.drawings.delete(userId);
        if (this.highlightedUserId === userId) {
            this.highlightedUserId = undefined;
        }
        this.screen.requestFrame();
    }

    @action
    clear() {
        this.drawings.clear();
        this.highlightedUserId = undefined;
        this.screen.requestFrame();
    }
}
