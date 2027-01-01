export const GESTURES = ['¡Mía!', '¡Tuya!', '¡Buena!', '¡Vamos!', '¡Perdón!', '¡Qué punto!'];
export const GESTURE_REST = 1.2;
export const isGesture = value => Number.isInteger(value) && value >= 0 && value < GESTURES.length;
