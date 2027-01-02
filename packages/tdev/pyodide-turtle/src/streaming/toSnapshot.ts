import type { TurtleCommand } from '../../protocol';
import { dropErased } from './dropErased';

/**
 * The commands that draw the same picture at once: without what was erased, without animation, and
 * without the poses in between, which would pile up e.g. in a clock that runs for an hour.
 */
export const toSnapshot = (commands: TurtleCommand[]): TurtleCommand[] => {
    const seen = new Set<string>();
    /** Going backwards, the first one of a turtle is the one that counts. */
    const isLatest = (key: string) => !seen.has(key) && !!seen.add(key);
    /** Turtles whose next move draws no line, so it does not matter where it starts. */
    const jumpsNext = new Set<number>();

    const still = [...dropErased(commands)].reverse().flatMap((command): TurtleCommand[] => {
        switch (command.type) {
            case 'focus':
                return [];
            case 'screen':
                return isLatest('screen') ? [command] : [];
            case 'sprite':
                return isLatest(`sprite-${command.turtle}`) ? [command] : [];
            case 'turn':
                return isLatest(`turn-${command.turtle}`) ? [{ ...command, delta: 0, duration: 0 }] : [];
            case 'move': {
                const isJump = !command.line;
                if (isJump && jumpsNext.has(command.turtle)) {
                    return [];
                }
                if (isJump) {
                    jumpsNext.add(command.turtle);
                } else {
                    jumpsNext.delete(command.turtle);
                }
                return [{ ...command, duration: 0 }];
            }
            default:
                return [command];
        }
    });
    return still.reverse();
};
