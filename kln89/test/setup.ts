import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {installCoreSimFakes} from '@klncore/testing/sim/install';
import {installFakeXhr} from '@klncore/testing/sim/FakeXhr';

installCoreSimFakes();
// The receiver loads its ephemeris and the emptied gps_sbas.json through coui:// URLs: the fake serves them from the
// unit's resources folder, found from this file, and generates the ephemeris from the frozen test sources
installFakeXhr({resourcesDir: resolve(dirname(fileURLToPath(import.meta.url)), '../resources')});
