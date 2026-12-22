import { action, observable } from 'mobx';
import type { TurtleCommand } from '../../protocol';
import Animation from './Animation';
import Scene from './Scene';

/**
 * What the turtles of one person draw. It follows one run of a program from its start: commands build
 * on the earlier ones, so after a gap a turtle would draw from the wrong place.
 */
export default class Drawing {
    // Not observable: the scene changes at animation rate and is drawn directly by the renderers.
    readonly scene = new Scene();
    private readonly animation = new Animation(this.scene);
    private runId?: string;
    @observable accessor isEmpty = true;

    get isAnimating(): boolean {
        return !this.animation.isIdle;
    }

    /** Drops the drawing and follows a new run. */
    @action
    start(runId: string) {
        this.reset();
        this.runId = runId;
    }

    /** Animates commands of the followed run; those of other runs are ignored. */
    @action
    draw(runId: string, commands: readonly TurtleCommand[]) {
        if (runId !== this.runId) {
            return;
        }
        this.animation.enqueue(commands);
        this.isEmpty = false;
    }

    advance(now: number): TurtleCommand[] {
        return this.animation.advance(now);
    }

    /** Stops following the run and keeps what is drawn so far. */
    interrupt() {
        this.runId = undefined;
        this.animation.clear();
    }

    @action
    reset() {
        this.interrupt();
        this.scene.apply({ type: 'reset' });
        this.isEmpty = true;
    }
}
