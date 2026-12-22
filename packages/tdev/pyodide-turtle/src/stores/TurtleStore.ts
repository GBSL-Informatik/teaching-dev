import type { ClientContext } from '@tdev/pyodide-code/extensions';
import type PyodideCode from '@tdev/pyodide-code/models/PyodideCode';
import { action, observable } from 'mobx';
import Screen from '../models/Screen';

/** Holds one turtle screen per editor, keyed by the editor's document root id. */
export default class TurtleStore {
    readonly context: ClientContext;
    readonly screens = observable.map<string, Screen>([], { deep: false });
    /**
     * Editors whose screen is placed on the page explicitly, so no window is opened for them.
     * Counted, since a page may place the same screen twice (e.g. fixed and floating).
     */
    private readonly placedScreens = observable.map<string, number>();
    /** Number of mounted components that show each screen, see retain(). */
    private readonly viewers = new Map<string, number>();
    /** The mounted editors by their id, to stop the code that drew on a screen when its window is closed. */
    private readonly editors = new Map<string, PyodideCode>();

    constructor(context: ClientContext) {
        this.context = context;
    }

    @action
    ensureScreen(id: string): Screen {
        const existingScreen = this.screens.get(id);
        if (existingScreen) {
            return existingScreen;
        }
        const screen = new Screen(id, this);
        this.screens.set(id, screen);
        return screen;
    }

    /** Keeps the screen of an editor while the editor is shown, see retain(). */
    showEditor(code: PyodideCode): () => void {
        this.editors.set(code.id, code);
        const release = this.retain(code.documentRootId);
        return () => {
            if (this.editors.get(code.id) === code) {
                this.editors.delete(code.id);
            }
            release();
        };
    }

    stopExecution(editorId: string) {
        this.editors.get(editorId)?.stopExecution();
    }

    /**
     * Keeps a screen while a component shows it. Once the last one unmounts, e.g. when leaving
     * the page, the screen and its drawing are released.
     */
    retain(id: string): () => void {
        this.viewers.set(id, (this.viewers.get(id) ?? 0) + 1);
        return () => {
            const count = (this.viewers.get(id) ?? 1) - 1;
            if (count > 0) {
                this.viewers.set(id, count);
                return;
            }
            this.viewers.delete(id);
            // React may remount a component right away (e.g. in StrictMode): keep the screen then.
            setTimeout(() => {
                if (!this.viewers.has(id)) {
                    this.release(id);
                }
            }, 0);
        };
    }

    isPlaced(id: string): boolean {
        return this.placedScreens.has(id);
    }

    @action
    place(id: string): () => void {
        this.ensureScreen(id);
        this.placedScreens.set(id, (this.placedScreens.get(id) ?? 0) + 1);
        const release = this.retain(id);
        return action(() => {
            release();
            const count = (this.placedScreens.get(id) ?? 1) - 1;
            if (count > 0) {
                this.placedScreens.set(id, count);
            } else {
                this.placedScreens.delete(id);
            }
        });
    }

    @action
    private release(id: string) {
        this.screens.get(id)?.dispose();
        this.screens.delete(id);
    }
}
