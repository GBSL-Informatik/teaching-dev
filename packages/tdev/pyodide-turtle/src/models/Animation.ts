import type { TurtleCommand } from '../../protocol';
import type Scene from './Scene';
import type { AnimatedCommand } from './Scene';

// A page that cannot keep up (e.g. a hidden tab) skips the animation until it caught up.
const MAX_BACKLOG_MS = 1000;
const CAUGHT_UP_BACKLOG_MS = 200;

const durationOf = (command: TurtleCommand): number =>
    command.type === 'move' || command.type === 'turn' ? command.duration : 0;

/** Plays the commands of a scene in order, animating moves and turns by their duration. */
export default class Animation {
    private readonly scene: Scene;
    private queue: TurtleCommand[] = [];
    private backlogMs = 0;
    private isCatchingUp = false;
    /** When the first queued command started, or undefined while nothing is animated. */
    private commandStart?: number;

    constructor(scene: Scene) {
        this.scene = scene;
    }

    get isIdle(): boolean {
        return this.queue.length === 0;
    }

    enqueue(commands: readonly TurtleCommand[]) {
        for (const command of commands) {
            this.queue.push(command);
            this.backlogMs += durationOf(command);
        }
    }

    clear() {
        this.queue = [];
        this.backlogMs = 0;
        this.commandStart = undefined;
        this.scene.hidePreview();
    }

    /** Applies all commands due at `now`; returns the commands applied, e.g. to react to focus. */
    advance(now: number): TurtleCommand[] {
        this.updateCatchingUp();
        const applied: TurtleCommand[] = [];
        let index = 0;
        while (index < this.queue.length) {
            const command = this.queue[index];
            const duration = this.isCatchingUp ? 0 : durationOf(command);
            if (duration > 0) {
                this.commandStart ??= now;
                const progress = (now - this.commandStart) / duration;
                if (progress < 1) {
                    this.scene.showPreview(command as AnimatedCommand, progress);
                    break;
                }
                // The next command starts where this one ended, even if the frame came late.
                this.commandStart += duration;
            }
            this.scene.apply(command);
            this.backlogMs -= durationOf(command);
            applied.push(command);
            index += 1;
        }
        this.queue = this.queue.slice(index);
        if (this.queue.length === 0) {
            this.commandStart = undefined;
            this.scene.hidePreview();
        }
        return applied;
    }

    private updateCatchingUp() {
        if (this.backlogMs > MAX_BACKLOG_MS) {
            this.isCatchingUp = true;
            this.commandStart = undefined;
        } else if (this.backlogMs <= CAUGHT_UP_BACKLOG_MS) {
            this.isCatchingUp = false;
        }
    }
}
