import fs from 'fs';
import path from 'path';

/**
 * Every `path:line` of a `.ts`/`.tsx` file under `srcDir` that calls `ICAO.valueEquals(` or `ICAO.getUid(` directly,
 * except in `WaypointIdentity.ts`, which defines the rule (#564). Waypoints are compared with `sameWaypoint` and keyed
 * with `waypointKey`, because the SDK's rule makes a user airport the same waypoint as the database airport of its ident.
 */
export function directIcaoComparisons(srcDir: string): string[] {
    const found: string[] = [];
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (/\.tsx?$/.test(entry.name) && entry.name !== 'WaypointIdentity.ts') {
                fs.readFileSync(full, 'utf8').split(/\r?\n/).forEach((line, i) => {
                    if (line.includes('ICAO.valueEquals(') || line.includes('ICAO.getUid(')) {
                        found.push(`${path.relative(srcDir, full).replace(/\\/g, '/')}:${i + 1}`);
                    }
                });
            }
        }
    };
    walk(srcDir);
    return found.sort();
}
