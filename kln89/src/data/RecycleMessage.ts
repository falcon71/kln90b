/**
 * `Recycle Power to Use` / `Valid Data Base Data` (B-5), the text as the KLN 89 trainer's program has it (design of
 * session 17, section 8)
 */
export const RECYCLE_POWER_TEXT: readonly string[] = ['Recycle Power to Use', 'Valid Data Base Data'];

/**
 * Whether a date or time entered on SET 2 posts `Recycle Power to Use` (B-5; design of session 17, section 9): the
 * entry takes the date from the side of the data base's effective date on which the date of the power-on lay to the
 * other side, in both directions (B-5). An entry back to the side of the power-on posts nothing, and
 * neither does one that stays on its side.
 * @param atPowerOn whether the data base was effective at the date of the power-on (`memory.dbEffectiveAtPowerOn`)
 * @param before whether it was effective at the date just before the entry
 * @param after whether it is effective at the date just after the entry
 */
export function recycleMessageNeeded(atPowerOn: boolean, before: boolean, after: boolean): boolean {
    return before === atPowerOn && after !== atPowerOn;
}
