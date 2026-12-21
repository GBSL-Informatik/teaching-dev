import { useEffect, useState } from 'react';

/** A point in viewport coordinates, as `clientX` and `clientY`. */
export interface ViewportPoint {
    x: number;
    y: number;
}

/** The viewport position of the last pointer press inside the element with the given id. */
export const useLastPointerDown = (elementId: string): ViewportPoint | undefined => {
    const [point, setPoint] = useState<ViewportPoint>();

    useEffect(() => {
        const element = document.getElementById(elementId);
        if (!element) {
            return;
        }
        const handlePointerDown = (event: PointerEvent) => setPoint({ x: event.clientX, y: event.clientY });
        element.addEventListener('pointerdown', handlePointerDown);
        return () => element.removeEventListener('pointerdown', handlePointerDown);
    }, [elementId]);

    return point;
};
