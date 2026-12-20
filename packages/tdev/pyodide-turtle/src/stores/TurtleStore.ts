import type { ClientContext } from '@tdev/pyodide-code/extensions';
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

    constructor(context: ClientContext) {
        this.context = context;
    }

    @action
    useScreen(id: string): Screen {
        const existingScreen = this.screens.get(id);
        if (existingScreen) {
            return existingScreen;
        }
        const screen = new Screen(id, this);
        this.screens.set(id, screen);
        return screen;
    }

    isPlaced(id: string): boolean {
        return this.placedScreens.has(id);
    }

    @action
    place(id: string): () => void {
        this.placedScreens.set(id, (this.placedScreens.get(id) ?? 0) + 1);
        return action(() => {
            const count = (this.placedScreens.get(id) ?? 1) - 1;
            if (count > 0) {
                this.placedScreens.set(id, count);
            } else {
                this.placedScreens.delete(id);
            }
        });
    }
}
