import {vi} from 'vitest';

/**
 * A window for the unit stage whose timers fire late, as Coherent GT's do: `lateMs` after they are due, and an interval counts its next period from
 * there. Read in the sim on 2026-12-30: the timer of 1000 ms came every 1009 ms at 60 fps, 1017 at 30 and 1026 at 20 (#704). The fake timers must be
 * running; `vi.unstubAllGlobals` ends it.
 */
export function stubLateTimers(lateMs: number): void {
    vi.stubGlobal('window', {
        setInterval: (handler: () => void, delay: number) => setInterval(handler, delay + lateMs),
        clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
        setTimeout: (handler: () => void, delay: number) => setTimeout(handler, delay + lateMs),
        clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    });
}
