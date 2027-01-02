import type { TurtleCommand } from '../../protocol';

type Command<Type extends TurtleCommand['type']> = Extract<TurtleCommand, { type: Type }>;
type TurtleDrawing = Command<'move' | 'turn' | 'beginFill' | 'dot' | 'text' | 'stamp' | 'clear'>;

const TURTLE_DRAWING_TYPES = new Set<TurtleCommand['type']>([
    'move',
    'turn',
    'beginFill',
    'dot',
    'text',
    'stamp',
    'clear'
]);

const isTurtleDrawing = (command: TurtleCommand): command is TurtleDrawing =>
    TURTLE_DRAWING_TYPES.has(command.type);

export const erasesDrawings = (commands: TurtleCommand[]): boolean =>
    commands.some((command) => command.type === 'reset' || command.type === 'clear');

/**
 * Drops the commands whose drawings a later command erases: everything before a reset (clearscreen()) and
 * what a turtle drew before its clear(). The screens then show the same drawing with fewer commands.
 */
export const dropErased = (commands: TurtleCommand[]): TurtleCommand[] => {
    const resetIndex = commands.map((command) => command.type).lastIndexOf('reset');
    return dropClearedByTurtles(commands.slice(Math.max(resetIndex, 0)));
};

/** Drops what clearing the screen erases after the commands: the drawings of every turtle, not their poses. */
export const dropAllDrawings = (commands: TurtleCommand[]): TurtleCommand[] => {
    const turtles = new Set(commands.filter(isTurtleDrawing).map((command) => command.turtle));
    const clears = [...turtles].map((turtle): TurtleCommand => ({ type: 'clear', turtle }));
    return dropErased(commands.concat(clears));
};

/** A turtle keeps its pose across clear(), so its dropped moves and turns are replaced by their result. */
const dropClearedByTurtles = (commands: TurtleCommand[]): TurtleCommand[] => {
    const lastClearIndex = new Map<number, number>();
    commands.forEach((command, index) => {
        if (command.type === 'clear') {
            lastClearIndex.set(command.turtle, index);
        }
    });
    const droppedMoves = new Map<number, Command<'move'>>();
    const droppedTurns = new Map<number, Command<'turn'>>();
    const remaining: TurtleCommand[] = [];
    commands.forEach((command, index) => {
        if (!isTurtleDrawing(command)) {
            remaining.push(command);
            return;
        }
        const { turtle } = command;
        if (index < (lastClearIndex.get(turtle) ?? -1)) {
            if (command.type === 'move') {
                droppedMoves.set(turtle, command);
            }
            if (command.type === 'turn') {
                droppedTurns.set(turtle, command);
            }
            return;
        }
        if (command.type === 'clear') {
            remaining.push(...poseCommands(droppedMoves.get(turtle), droppedTurns.get(turtle)));
        }
        remaining.push(command);
    });
    return remaining;
};

/** Puts the turtle where the last dropped move and turn left it, without drawing. */
const poseCommands = (move?: Command<'move'>, turn?: Command<'turn'>): TurtleCommand[] => {
    const pose: TurtleCommand[] = [];
    if (move) {
        pose.push({ type: 'move', turtle: move.turtle, x: move.x, y: move.y, duration: 0 });
    }
    if (turn) {
        pose.push({ type: 'turn', turtle: turn.turtle, heading: turn.heading, delta: 0, duration: 0 });
    }
    return pose;
};
