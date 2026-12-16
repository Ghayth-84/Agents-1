/* ------------------------- TEST-ONLY HOOKS (emu build only) -------------------------
   build.js adds src/server/js/emu/ to the EMU build only; a staging / prod build never has this file. The app lock
   (late/04-app-lock.js) also reads SRS.testHooks only when SRS.cfg.target is "emu".
   idleMs: a shorter "no use" time before the lock (a test sets it before the boot ends); null = the real 5 minutes. */
SRS.testHooks = {idleMs:null};
