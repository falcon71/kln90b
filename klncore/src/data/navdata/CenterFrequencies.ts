import {BoundaryFacility, FacilityFrequency, LodBoundary} from "@microsoft/msfs-sdk";

/**
 * KLN 90B 3-52: the frequencies of the Centers (ARTCC) that cover the aircraft, once each and sorted by frequency.
 * The sim's boundary facilities carry the frequency, but the SDK's type lacks the field, so it is read untyped. Some
 * Centers share a frequency, and it is listed once (#251).
 */
export function centerFrequencies(centers: readonly LodBoundary[]): FacilityFrequency[] {
    const frequencies: FacilityFrequency[] = [];
    for (const center of centers) {
        const freq = getFrequency(center.facility);
        //There are actually some duplicate frequencies
        if (frequencies.findIndex(f => f.freqMHz === freq.freqMHz) === -1) {
            frequencies.push(freq);
        }
    }

    return frequencies.sort((a, b) => a.freqMHz - b.freqMHz);
}

/** This field somehow seems to be missing from the SDK's type */
function getFrequency(center: BoundaryFacility): FacilityFrequency {
    // @ts-ignore
    return center.frequency;
}
