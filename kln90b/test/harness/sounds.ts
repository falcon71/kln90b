import {recordSounds as recordGeneratorSounds, SoundRecorder} from '@klncore/testing/sounds';
import {HeadlessUnit} from './boot';

export type {SoundRecorder};

/**
 * Records the sound ids the unit requests from now on. The topic is not cached (SoundServerController publishes it
 * with isCached false), so a recorder installed after a sound played starts empty. Install it before the action that
 * sounds.
 */
export function recordSounds(unit: HeadlessUnit): SoundRecorder {
    return recordGeneratorSounds(unit.props.bus, unit.props.sensors.out.audioGenerator);
}
