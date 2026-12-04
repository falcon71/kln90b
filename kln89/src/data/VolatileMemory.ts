import {PowerEventData} from "@klncore/PowerEvent";

/**
 * State that survives a page change but not a power cycle. Pages are recreated on every knob step, so what must
 * outlive a page lives here. A power-on resets it in place, so that every holder of a reference sees the reset.
 *
 * The pattern for the state of an engine class (a class of the core that does the unit's calculations): the engine
 * declares the state it keeps as a type of its own, together with the rule for what a power-on does to it, and takes
 * that state object in its constructor, so that it keeps no state itself. The unit's VolatileMemory holds these state
 * objects beside the state of its pages and resets all of them at a power-on. So an engine never imports a unit's
 * memory, and this class stays the one place that holds everything a power-on forgets. State the unit keeps over a
 * power cycle is a user setting instead.
 */
export class VolatileMemory {

    /** The choice of each placeholder page's cyclic field, by its page id */
    public readonly placeholderChoice: Map<string, number> = new Map();

    /** Forgets everything, in place */
    public reset(_evt: PowerEventData): void {
        this.placeholderChoice.clear();
    }

}
