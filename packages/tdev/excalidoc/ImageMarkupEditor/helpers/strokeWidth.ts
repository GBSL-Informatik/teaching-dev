const roundedWidth = (num: number) => {
    const width = Math.round(num * 10000000000) / 10000000000;
    return Math.max(0.1, width);
};

export const updatedStrokeWidth = (current: number, direction: 'increase' | 'decrease') => {
    let dt = 0; // Change in stroke width
    const abs = Math.abs(current);
    if (abs <= 1) {
        if (direction === 'increase' && abs === 1) {
            dt = 1;
        } else {
            dt = abs / (direction === 'increase' ? 5 : 6);
        }
    } else if (abs < 5) {
        dt = 1;
    } else {
        dt = 2;
    }
    return roundedWidth(direction === 'increase' ? current + dt : current - dt);
};
