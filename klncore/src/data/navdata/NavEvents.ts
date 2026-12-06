/**
 * The navigation messages the engine reports without a text. The text, and whether it reaches the pilot at all, is the
 * unit's: each unit maps the event to its own status line message
 */
export type NavMessage = 'noApproach' | 'noActiveWaypoint';

export interface NavEvents {
    /** The navigation engine refused something and the unit says why: the approach cannot be armed, or OBS needs an active waypoint */
    navMessage: NavMessage;
}
