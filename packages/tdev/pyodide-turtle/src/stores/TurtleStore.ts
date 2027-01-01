import type Activity from '@tdev-models/Activity';
import type { ClientContext } from '@tdev/pyodide-code/extensions';
import type PyodideCode from '@tdev/pyodide-code/models/PyodideCode';
import { action, observable, reaction } from 'mobx';
import type { TurtleFrame } from '../../protocol';
import Screen from '../models/Screen';
import Session from '../models/Session';

/** Holds one turtle screen per editor, keyed by the editor's document root id. */
export default class TurtleStore {
    readonly context: ClientContext;
    readonly screens = observable.map<string, Screen>([], { deep: false });
    /**
     * Editors whose screen is placed on the page explicitly, so no window is opened for them.
     * Counted, since a page may place the same screen twice (e.g. fixed and floating).
     */
    private readonly placedScreens = observable.map<string, number>();
    /** Screens placed as a floating window, see showsWindow(). */
    private readonly floatingScreens = new Map<string, number>();
    /** Number of mounted components that show each screen, see retain(). */
    private readonly viewers = new Map<string, number>();
    /** The mounted editors, to stop the code that drew on a screen. Counted, since a page may show one twice. */
    private readonly editors = new Map<PyodideCode, number>();

    /** The open turtle activities by the id of their screen, which is the activity's id. */
    readonly sessions = observable.map<string, Session>([], { deep: false });

    constructor(context: ClientContext) {
        this.context = context;
        // A placed screen stays on the page when a teacher switches users: it must not show the previous user's drawing.
        reaction(
            () => context.root.userStore.viewedUserId,
            () => this.clearScreens()
        );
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

    receive(screenId: string, editorId: string, frame: TurtleFrame) {
        this.ensureScreen(screenId).receive(editorId, frame);
        this.sessions.get(screenId)?.send(frame);
    }

    /** Places the screen of a turtle activity and lets it take part in streaming until the page is left. */
    @action
    openSession(activity: Activity): () => void {
        const { id } = activity;
        const releaseScreen = this.place(id, false);
        const session = new Session(this.ensureScreen(id), activity, this.context.root);
        this.sessions.set(id, session);
        return action(() => {
            session.dispose();
            this.sessions.delete(id);
            releaseScreen();
        });
    }

    /** Keeps the screen of an editor while the editor is shown, see retain(). */
    showEditor(code: PyodideCode): () => void {
        const removeEditor = increment(this.editors, code);
        const release = this.retain(code.documentRootId);
        return () => {
            removeEditor();
            release();
        };
    }

    stopExecution(editorId: string, skipRemoteTrigger: boolean) {
        const editor = [...this.editors.keys()].find((code) => code.id === editorId);
        editor?.stopExecution(skipRemoteTrigger);
    }

    /** Stops the code of a screen, also if it has not drawn yet. Only in this browser. */
    stopEditorsOf(screenId: string) {
        [...this.editors.keys()]
            .filter((code) => code.documentRootId === screenId)
            .forEach((code) => code.stopExecution(true));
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

    /** Whether a screen is shown in a window: next to its editor, or placed as a floating window. */
    showsWindow(id: string): boolean {
        return !this.isPlaced(id) || this.floatingScreens.has(id);
    }

    @action
    place(id: string, floating: boolean): () => void {
        this.ensureScreen(id);
        const releasePlacement = increment(this.placedScreens, id);
        const releaseFloating = floating ? increment(this.floatingScreens, id) : undefined;
        const release = this.retain(id);
        return action(() => {
            release();
            releaseFloating?.();
            releasePlacement();
        });
    }

    /**
     * A page shows one turtle window at a time: closes the other open windows, which stops their code.
     * Screens placed as part of the page keep drawing, and so do presented programs in other browsers.
     */
    @action
    closeOtherWindows(screen: Screen) {
        this.screens.forEach((other) => {
            if (other !== screen && other.isWindowOpen && this.showsWindow(other.id)) {
                other.close(true);
            }
        });
    }

    @action
    private clearScreens() {
        this.screens.forEach((screen) => screen.clear());
    }

    @action
    private release(id: string) {
        this.screens.get(id)?.dispose();
        this.screens.delete(id);
    }
}

/** Counts a key up and returns the function that counts it down again. */
function increment<Key>(counts: Map<Key, number>, key: Key): () => void {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return () => {
        const count = (counts.get(key) ?? 1) - 1;
        if (count > 0) {
            counts.set(key, count);
        } else {
            counts.delete(key);
        }
    };
}
