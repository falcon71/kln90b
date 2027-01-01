import {
    ArrayTaskQueue, BoundaryFacility, DefaultLodBoundaryCache, LodBoundary, ThrottledTaskQueueProcess,
} from "@microsoft/msfs-sdk";
import {cachedAreaKey} from "./AirspaceAreas";
import {BoundaryUtils} from "./BoundaryUtils";

/** #583: the time of one frame that the boundaries of an answer may take, in ms, as in the SDK's NearestLodBoundarySearchSession */
const FRAME_BUDGET_MS = 0.5;

/**
 * #583: the boundaries of the facilities of a search's answer that `keep` accepts, in the answer's order, from the SDK's LOD
 * boundary cache, which every user of boundaries shares. The SDK's NearestLodBoundarySearchSession builds the LOD
 * boundary of every facility of an answer, which with the sim's LODs takes about 1 ms for a Class E of 6200 vectors that
 * the caller drops (the benchmark of session 17, task 17, 2026-12-10): a facility that keep drops is never built here. Each kept
 * boundary takes three tasks of the frame budget, its LOD boundary, its area key (cachedAreaKey) and its rings
 * (BoundaryUtils.rings), so that the caller's work after the answer, a grouping or the alert's check, finds them built and
 * costs a fraction of what building them would (two toFixed per vector for the key). The promise resolves in the frame
 * after the last task, so that this work does not run in the frame of a task; that is at most a frame later than the SDK's
 * session. A task that throws aborts the queue and rejects the promise: in a later frame it runs inside
 * requestAnimationFrame, where its error would otherwise reach no one and the promise would never settle, leaving the
 * search waiting for good.
 */
export function buildBoundaries(facilities: readonly BoundaryFacility[], keep: (facility: BoundaryFacility) => boolean): Promise<LodBoundary[]> {
    const cache = DefaultLodBoundaryCache.getCache();
    const boundaries: LodBoundary[] = [];
    const tasks: (() => void)[] = [];
    for (let i = 0; i < facilities.length; i++) {
        const facility = facilities[i];
        if (!keep(facility)) {
            continue;
        }
        const index = boundaries.length;
        boundaries.push(undefined as unknown as LodBoundary);
        tasks.push(
            () => {
                boundaries[index] = cache.get(facility);
            },
            //The cache answers by id, so its boundary may hold an earlier facility object of the same id: the key is the one
            //of the facility that the grouping reads
            () => cachedAreaKey(boundaries[index].facility),
            () => BoundaryUtils.rings(boundaries[index]),
        );
    }
    return new Promise<LodBoundary[]>((resolve, reject) => {
        const guarded = tasks.map(task => () => {
            try {
                task();
            } catch (error) {
                queue.abort();
                reject(error);
            }
        });
        const queue = new ThrottledTaskQueueProcess(new ArrayTaskQueue(guarded), {
            onStarted: () => undefined,
            canContinue: (_frames: number, _dispatched: number, elapsedMs: number) => elapsedMs < FRAME_BUDGET_MS,
            onPaused: () => undefined,
            onFinished: () => {
                nextFrame().then(() => resolve(boundaries));
            },
            onAborted: () => undefined,
        });
        queue.start();
    });
}

/** #583: resolves in the next frame */
export function nextFrame(): Promise<void> {
    return new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}
