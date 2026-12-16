// PASS / FAIL lines and the closing "TOTAL n, FAILED m" line (the same summary format as the default tests).
'use strict';
let total = 0, failed = 0;
function check(name, ok, detail) {
  total++;
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail !== undefined ? '  -- ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''));
  return !!ok;
}
/* Run main(), print the total, exit 1 on any failure or crash. */
async function main(name, fn) {
  console.log('== ' + name);
  try { await fn(); }
  catch (e) { total++; failed++; console.log('FAIL ' + name + ' crashed: ' + (e && e.stack || e)); }
  try { await require('./browser').close(); } catch (e) { /* ignore */ }
  console.log('TOTAL ' + total + ', FAILED ' + failed);
  process.exit(failed ? 1 : 0);
}
module.exports = { check, main };
