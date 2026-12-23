import type Scene from '../models/Scene';

/** What a screen shows: scenes on top of each other, all with the size and background of the screen. */
export interface Picture {
    width: number;
    height: number;
    background: string;
    scenes: Scene[];
}
