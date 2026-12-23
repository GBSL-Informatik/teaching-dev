import type { TurtleCommand } from '../../protocol';
import type Scene from './Scene';
import type { AnimatedCommand } from './Scene';

const durationOf = (command: TurtleCommand): number =>
    command.type === 'move' || command.type === 'turn' ? command.duration : 0;

/**
 * Plays the commands of a scene in order, animating moves and turns by their duration.
 * The timeline follows the clock, so a page that falls behind (e.g. a hidden tab) skips ahead.
 */
export default class Animation {
    private readonly scene: Scene;
    private queue: TurtleCommand[] = [];
    /** When the first queued command started, or undefined while nothing is queued. */
    private commandStart?: number;

    constructor(scene: Scene) {
        this.scene = scene;
    }

    get isIdle(): boolean {
        return this.queue.length === 0;
    }

    enqueue(commands: readonly TurtleCommand[]) {
        // Starts when the commands arrive, not with the next frame, which a hidden tab delays.
        this.commandStart ??= performance.now();
        this.queue.push(...commands);
    }

    clear() {
        this.queue = [];
        this.commandStart = undefined;
        this.scene.hidePreview();
    }

    /** Applies all queued commands at once. */
    finish() {
        this.advance(Infinity);
    }

    /** Applies all commands due at `now`; returns the commands applied, e.g. to react to focus. */
    advance(now: number): TurtleCommand[] {
        const applied: TurtleCommand[] = [];
        let index = 0;
        while (index < this.queue.length) {
            const command = this.queue[index];
            const duration = durationOf(command);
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
}
