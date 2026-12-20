import type { TurtleCommand } from '../../protocol';
import type Scene from './Scene';
import type { AnimatedCommand } from './Scene';

interface QueuedCommand {
    command: TurtleCommand;
    /** When the command reached the page; it starts no earlier. */
    arrival: number;
}

const durationOf = (command: TurtleCommand): number =>
    command.type === 'move' || command.type === 'turn' ? command.duration : 0;

/**
 * Plays the commands of a scene, animating moves and turns by their duration. In parallel mode each
 * turtle has its own timeline; other commands, and all of them in sequential mode, wait for every
 * earlier command. The timelines follow the clock, so a page that falls behind (e.g. a hidden tab)
 * skips ahead. turtle.py schedules the same way to stay close to the page.
 */
export default class Animation {
    private readonly scene: Scene;
    private queue: QueuedCommand[] = [];
    /** When the last command of each turtle ends, since the last command that waited for all. */
    private readonly turtleEnds = new Map<number, number>();
    /** When the last command that waited for all ended. */
    private sharedEnd = 0;

    constructor(scene: Scene) {
        this.scene = scene;
    }

    get isIdle(): boolean {
        return this.queue.length === 0;
    }

    enqueue(commands: readonly TurtleCommand[]) {
        const arrival = performance.now();
        for (const command of commands) {
            this.queue.push({ command, arrival });
        }
    }

    clear() {
        this.queue = [];
        this.turtleEnds.clear();
        this.sharedEnd = 0;
        this.scene.hidePreviews();
    }

    /** Applies all commands due at `now`; returns the commands applied, e.g. to react to focus. */
    advance(now: number): TurtleCommand[] {
        this.scene.hidePreviews();
        const applied: TurtleCommand[] = [];
        let pending: QueuedCommand[] = [];
        const busyTurtles = new Set<number>();
        for (const [index, entry] of this.queue.entries()) {
            const { command } = entry;
            const turtle = this.ownTimeline(command);
            if (turtle === undefined && pending.length > 0) {
                // No later command may start before this one, which waits for the pending ones.
                pending = pending.concat(this.queue.slice(index));
                break;
            }
            if (turtle !== undefined && busyTurtles.has(turtle)) {
                pending.push(entry);
                continue;
            }
            const start = Math.max(entry.arrival, this.endBefore(turtle));
            const duration = durationOf(command);
            if (duration > 0 && now < start + duration) {
                this.scene.showPreview(command as AnimatedCommand, (now - start) / duration);
                if (turtle === undefined) {
                    pending = pending.concat(this.queue.slice(index));
                    break;
                }
                pending.push(entry);
                busyTurtles.add(turtle);
                continue;
            }
            this.scene.apply(command);
            applied.push(command);
            this.setEnd(turtle, start + duration);
        }
        this.queue = pending;
        return applied;
    }

    /** The turtle whose timeline the command is on, or undefined if it waits for all commands. */
    private ownTimeline(command: TurtleCommand): number | undefined {
        if (!this.scene.parallel || !('turtle' in command)) {
            return;
        }
        return command.turtle;
    }

    private endBefore(turtle: number | undefined): number {
        if (turtle === undefined) {
            return Math.max(this.sharedEnd, ...this.turtleEnds.values());
        }
        return Math.max(this.sharedEnd, this.turtleEnds.get(turtle) ?? 0);
    }

    private setEnd(turtle: number | undefined, end: number) {
        if (turtle !== undefined) {
            this.turtleEnds.set(turtle, end);
            return;
        }
        this.sharedEnd = end;
        this.turtleEnds.clear();
    }
}
