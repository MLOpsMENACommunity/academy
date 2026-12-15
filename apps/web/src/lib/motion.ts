import type { CSSProperties } from 'react';

/** `--i` for staggered animations (see the Motion block in globals.css). */
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties;
