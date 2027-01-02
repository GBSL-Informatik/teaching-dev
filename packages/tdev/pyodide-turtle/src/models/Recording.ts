import type { TurtleCommand, TurtleFrame } from '../../protocol';
import { dropAllDrawings } from '../streaming/dropErased';
import { toStill } from '../streaming/toStill';

/** More commands would take too long to send, e.g. of an endless loop with speed(0). */
export const MAX_COMMANDS = 50_000;

/** The commands of the running program, to draw its picture on a screen that missed them. */
export default class Recording {
    /** Unset until a run starts: commands build on the earlier ones. */
    private commands?: TurtleCommand[];
    /** Whether the picture of this run got too large to keep, until the next one starts. */
    isTooLarge = false;

    add(frame: TurtleFrame) {
        if (frame.restart) {
            this.commands = [];
            this.isTooLarge = false;
        }
        if (!this.commands) {
            return;
        }
        this.commands = this.commands.concat(frame.commands);
        if (this.commands.length > MAX_COMMANDS) {
            this.commands = toStill(this.commands);
        }
        if (this.commands.length > MAX_COMMANDS) {
            this.commands = undefined;
            this.isTooLarge = true;
        }
    }

    /** Draws what the run has drawn so far, at once. Empty without a run. */
    get picture(): TurtleCommand[] {
        return toStill(this.commands ?? []);
    }

    /** Removes what is drawn. A running program goes on from where its turtles are. */
    wipe() {
        this.commands = this.commands && dropAllDrawings(this.commands);
    }

    /** Removes the run, as if no code had drawn yet. */
    clear() {
        this.commands = undefined;
        this.isTooLarge = false;
    }
}
