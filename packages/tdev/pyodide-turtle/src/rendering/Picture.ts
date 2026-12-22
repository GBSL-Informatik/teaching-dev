import type Scene from '../models/Scene';

export interface Layer {
    scene: Scene;
    /** From 0 (transparent) to 1 (opaque). */
    opacity: number;
}

/** What a screen shows: scenes on top of each other, all with the size and background of the screen. */
export interface Picture {
    width: number;
    height: number;
    background: string;
    layers: Layer[];
}
