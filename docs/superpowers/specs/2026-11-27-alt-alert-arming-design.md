# Altitude alert arming: SEL 0 and ALERT OFF (#518, #519)

**Intent.** The altitude alert (3-55..3-57) gives nuisance tones in two cases the Pilot's Guide does not describe:
three tones right after a power-on at a low field, because SEL is reset to 0 while ALERT ON is kept (#518), and four
deviation tones when ALERT is switched on again, for a deviation that happened while it was off (#519). Neither trainer
has the 90B altitude alert, so the rules below are judgement, not evidence.

**Goals.**
- A selected altitude of 0 means "none": no tones while SEL is 0, whatever the indicated altitude. The power-on reset
  of SEL (#192) then silences the alert until the pilot selects an altitude, and so does ALERT ON with SEL still 0.
- ALERT OFF forgets the alert's progress: switching it on again starts armed, as after a new SEL. Switched on at SEL,
  that gives the two "reached" tones again, as a new SEL at the present altitude does.
- A lost altitude input keeps the alert's progress. A deviation during the loss gives the four tones when the input
  returns, and no repeated "reached" tones if the aircraft stayed at SEL. This deliberately departs from the fix
  suggested in #519.
- The alert's state (ARMED/REACHING/REACHED and the SEL it is armed for) moves out of the service into
  `VolatileMemory.navPage`, which resets it at power-on, as the project's rule for service state asks.

**Non-goals.** No settling time or cursor condition for a SEL entered digit by digit (#520, closed as not planned for
lack of evidence: the real unit may well beep the same). No change to the 1000 ft window, the 100 ft rounding, WARN,
the tones or the persisted ALERT and WARN settings (#259). No change to the power-on reset of SEL.

**Approaches.**
- *Chosen for #518:* treat SEL 0 as none in `AltAlert.tick`. It also covers ALERT ON with SEL never entered.
- *Rejected:* waiting for a pilot SEL entry after power-on: misses ALERT ON with SEL 0, and needs an entry flag.
- *Rejected:* keeping SEL over a power cycle: reopens the power-cycle design (#192) on the AVsoftech trainer's
  evidence, which is unreliable.
- *Chosen for #519:* reset the state to ARMED only on the ALERT OFF early return; the missing-input return keeps it.
- *Rejected:* the issue's reset on every early return: repeats "reached" after a short input loss and swallows a
  real deviation during it.
- *Chosen for the state:* fields in `NavPageState` (the alert reads NAV 4 SEL), reset in `VolatileMemory`'s power-on
  handler. The enum moves with them so that `AltAlert` imports it from the memory and no import cycle is added.

**Tests.** Unit tests in `test/unit/services/AltAlert.test.ts` (the rig's fake memory gains the state fields): SEL 0 at
0 ft and at 500 ft stays silent, and a later SEL arms normally; ALERT OFF after "reached", fly away, ALERT ON gives no
four tones, and the next approach to SEL gives its tones again; input loss after "reached" with a deviation gives the
four tones on return, and without one gives nothing. The power-on guard test in
`test/render/data/VolatileMemory.test.ts` gets the state fields.

**Commits.** One per issue: `fixes #518` (state into memory, SEL 0 is none) first, then `fixes #519`.
