import {AirportFacility, FacilityFrequencyType} from "@microsoft/msfs-sdk";
import {NearestWpt} from "@klncore/data/navdata/NearestList";
import {formatFrequency, isAfis} from "@klncore/data/navdata/Frequencies";
import {getCountry} from "@klncore/data/CountryMap";
import {convertTextToKLNCharset} from "@klncore/data/Text";

export type FssService = "FSS" | "RDO" | "INF";

/** A point of contact with a flight service station or an RDO or INF service, as OTH 1 shows it */
export interface FssContact {
    station: string,
    service: FssService,
    /** Formatted for display, 1 to 4 of them */
    frequencies: string[],
}

/** 3-52: one to four frequencies for a point of contact */
const MAX_FREQUENCIES = 4;
const LINE_LENGTH = 11;

/**
 * 3-52: the points of contact nearest to the aircraft, nearest first. The sim has no FSS facilities or remote outlets:
 * a point of contact is an airport frequency, either of the FSS type (the US flight service stations and the radio
 * services of Europe and Canada) or an AFIS Unicom. It is taken from the airports of the nearest airport list, so it
 * needs no search of its own (#534, docs/superpowers/specs/2026-11-27-oth1-nearest-fss-design.md). The entries with
 * the same name are one contact, which counts at the nearest airport that has it, with that airport's frequencies.
 */
export function nearestFssContacts(airports: NearestWpt<AirportFacility>[]): FssContact[] {
    const contacts: FssContact[] = [];
    const takenNames = new Set<string>();
    for (const wpt of airports) {
        const airport = wpt.facility;
        const atThisAirport = new Map<string, FssContact>();
        for (const freq of airport.frequencies) {
            if (freq.type !== FacilityFrequencyType.FSS && !isAfis(freq)) {
                continue;
            }
            let contact = atThisAirport.get(freq.name);
            if (contact === undefined) {
                if (takenNames.has(freq.name)) {
                    continue; //A nearer airport has it
                }
                contact = {...stationAndService(freq.name, airport), frequencies: []};
                atThisAirport.set(freq.name, contact);
                takenNames.add(freq.name);
                contacts.push(contact);
            }
            const text = formatFrequency(freq.freqMHz);
            if (contact.frequencies.length < MAX_FREQUENCIES && !contact.frequencies.includes(text)) {
                contact.frequencies.push(text);
            }
        }
    }
    return contacts;
}

/**
 * The sim's names are often just the place (COLUMBUS) or end in RADIO or INFORMATION. A bare name is an FSS in the
 * US and a radio service elsewhere, as the AIRAC types are (maintainer, #534)
 */
function stationAndService(rawName: string, airport: AirportFacility): { station: string, service: FssService } {
    const name = convertTextToKLNCharset(rawName); //Names like ST. X or VAL-D'OR have characters the unit cannot show
    if (name.endsWith(" RADIO")) {
        return {station: name.substring(0, name.length - " RADIO".length), service: "RDO"};
    } else if (name.endsWith(" INFORMATION")) {
        return {station: name.substring(0, name.length - " INFORMATION".length), service: "INF"};
    }
    return {station: name, service: getCountry(airport) === "USA" ? "FSS" : "RDO"};
}

/**
 * Figures 3-160 and 3-161: the station and the service type, wrapped word by word over lines 1 and 2. A name too long
 * for two lines loses the end of the station, so that the service type stays visible (#534, the design's choice)
 */
export function fssNameLines(contact: FssContact): [string, string] {
    const stationWords = contact.station.split(" ").filter(w => w.length > 0).map(w => w.substring(0, LINE_LENGTH));
    const lines = wrap([...stationWords, contact.service]);
    if (lines.length <= 2) {
        return [lines[0], lines[1] ?? ""];
    }

    const wordsOnLine1 = lines[0].split(" ").length;
    const rest = stationWords.slice(wordsOnLine1).join(" ").substring(0, LINE_LENGTH - 1 - contact.service.length).replace(/\s+$/, ""); //Coherent GT has no trimEnd (#560)
    return [lines[0], `${rest} ${contact.service}`];
}

function wrap(words: string[]): string[] {
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
        if (current === "") {
            current = word;
        } else if (current.length + 1 + word.length <= LINE_LENGTH) {
            current += ` ${word}`;
        } else {
            lines.push(current);
            current = word;
        }
    }
    lines.push(current);
    return lines;
}
