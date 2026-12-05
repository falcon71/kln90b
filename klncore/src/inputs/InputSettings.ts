/**
 * The plane settings that the air data and the indicator inputs read, and nothing else. The settings of a unit satisfy
 * it structurally
 */
export interface InputSettings {
    input: {
        altimeterInterfaced: boolean;
        airdata: { isInterfaced: boolean; baroSource: number };
        obsSource: number;
        headingInput: boolean;
        headingSimVar: string;
    };
}
