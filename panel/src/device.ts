/** A phone or tablet: its main pointer is a finger. */
export const touch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
