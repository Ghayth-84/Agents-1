// Shared paths for the SafeRoutine browser tests.
// APP: the HTML file under test. Default: projects/safe-routine/index.html.
//      Set SR_APP=<file> to test another file (for example a built copy).
// OUT: where a test writes screenshots / JSON. One folder per test: tests/out/<test name>/ (git-ignored).
//      Set SR_OUT=<folder> to change the base folder.
const path = require('path');
const fs = require('fs');
const APP = process.env.SR_APP ? path.resolve(process.env.SR_APP) : path.resolve(__dirname, '..', '..', 'index.html');
const main = (require.main && require.main.filename) || process.argv[1] || 'test';
const OUT = path.join(path.resolve(process.env.SR_OUT || path.join(__dirname, '..', 'out')), path.basename(main, '.js'));
fs.mkdirSync(OUT, { recursive: true });
module.exports = { APP, OUT };
