/**
 * Gives a writable LVar that overrides a panel.xml value at runtime its start value, and keeps a value the aircraft or an
 * EFIS has already set (#706).
 *
 * The pages and gauges of an aircraft start in no fixed order, and an EFIS may set the LVar only once: 0.7 s before the
 * unit reads its panel.xml on one load, 1.5 s after it on the next (the sim, 2026-12-30). The sim clears the LVars when
 * another aircraft is loaded, so a value found here belongs to this one.
 *
 * An LVar that nobody has set reads 0. So an override to 0 cannot be told from none before the start, and a 0 of the
 * panel.xml needs no write: such a write takes effect only some 20 to 90 ms later and could still land on what an EFIS
 * sets in between.
 * Real unit: fictional, as the overrides are
 * @returns The value in force, for the unit's settings
 */
export function seedRuntimeOverride(lvar: string, unit: string, panelXmlValue: number): number {
    const current = Number(SimVar.GetSimVarValue(lvar, unit));
    if (current) { //Neither 0 nor NaN
        return current;
    }
    if (panelXmlValue !== 0) {
        SimVar.SetSimVarValue(lvar, unit, panelXmlValue);
    }
    return panelXmlValue;
}
