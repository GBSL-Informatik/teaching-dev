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

    get isVisible(): boolean {
        return !this.isEmpty;
    }

    get isAnimating(): boolean {
        return !this.animation.isIdle;
    }

    /** Drops the drawing and follows a new run. */
    @action
    start(runId: string) {
        this.reset();
        this.runId = runId;
    }

    isFollowing(runId: string): boolean {
        return runId === this.runId;
    }

    /** Animates commands of the followed run; those of other runs are ignored. */
    @action
    draw(runId: string, commands: readonly TurtleCommand[]) {
        if (!this.isFollowing(runId)) {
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

    /** Removes what is drawn. A running program goes on from where its turtles are, which stay hidden until then. */
    @action
    wipe() {
        this.animation.finish();
        this.scene.clearItems();
        this.isEmpty = true;
    }

    @action
    reset() {
        this.interrupt();
        this.scene.apply({ type: 'reset' });
        this.isEmpty = true;
    }
}
