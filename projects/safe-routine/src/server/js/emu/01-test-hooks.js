/* ------------------------- TEST-ONLY HOOKS (emu build only) -------------------------
   build.js adds src/server/js/emu/ to the EMU build only; a staging / prod build never has this file. The app lock
   (late/04-app-lock.js) also reads SRS.testHooks only when SRS.cfg.target is "emu".
   idleMs: a shorter "no use" time before the lock (a test sets it before the boot ends); null = the real 5 minutes.
   graceMs: the time away (page hidden) that still opens with no passcode; null = the real 30 seconds (0 = always lock).
   pinMaxMs: the time after a correct passcode when the passcode is needed again; null = the real 8 hours.
   clockOffsetMs: added to the clock of the passcode-per-day / 8-hour rule only (a fake clock); null = the real time. */
SRS.testHooks = {idleMs:null, graceMs:null, pinMaxMs:null, clockOffsetMs:null};
