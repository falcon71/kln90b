import {FacilityFrequency, FacilityFrequencyType} from "@microsoft/msfs-sdk";
import {padFixed} from "@klncore/data/NumberFormat";

/**
 * 3-45, 3-52: HF frequencies (2000 to 30000 kHz) are shown in kHz without a decimal point, VHF frequencies in MHz
 */
export function formatFrequency(freqMHz: number): string {
    if (freqMHz <= 30) {
        return String(Math.round(freqMHz * 1000));
    }
    return padFixed(freqMHz, 3, 2);
}

/**
 * The sim delivers AFIS services as Unicom with a name ending in INFORMATION (sim check of 2026-11-25,
 * docs/superpowers/specs/2026-11-25-apt-page-fixes-design.md, #481)
 */
export function isAfis(freq: FacilityFrequency): boolean {
    return freq.type === FacilityFrequencyType.Unicom && freq.name.endsWith("INFORMATION");
}
