/// <reference types="node" />
// "npm run font:sheet": draws docs/font-glyphs.svg from the glyph tables. Run it in the project folder.
import {writeFileSync} from "node:fs";
import {glyphSheetSvg} from "./sheet.mts";

writeFileSync('docs/font-glyphs.svg', glyphSheetSvg());
