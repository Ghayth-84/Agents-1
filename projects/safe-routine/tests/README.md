# SafeRoutine browser tests

These tests open the SafeRoutine app (`../index.html`) in a real browser (Chromium, through Playwright) and check what
it does, on a phone-size screen and a desktop-size screen.

The app needs no server. Each test reads the HTML file and gives it to the browser at the fake address
`http://sr.test`. Every other network request is blocked (the qrcode script gets an empty file). So the tests work
without internet, and they never talk to a real database.

## What you need

- Node.js 18 or newer (CI uses Node 22).
- Playwright and its Chromium browser:

```bash
cd projects/safe-routine/tests
npm install
npx playwright install --with-deps chromium
```

If Playwright and Chromium are already installed on the machine, you can skip this step.

## Run the tests

All commands run inside `projects/safe-routine/tests`.

| What | Command |
|---|---|
| Run every test (about 70-80 minutes) | `npm test` |
| Run one or more tests by name | `node run.js t5` or `node run.js t5 cr1e` |
| Run one test directly (only its own output) | `node suite/t5.js` |
| Run one part (shard) of the tests | `npm test -- --shard 1/4` |
| Show the test names | `node run.js --list` |
| Show the tests in one shard | `node run.js --shard 2/4 --list` |
| Change the time limit per test (default 900 seconds) | `node run.js --timeout 1200` |

A **shard** is one part of the test list. `--shard 2/4` means "split the tests into 4 parts with about the same run
time, and run part 2". The 4 parts together run every test exactly once.

The runner prints one line per test (PASS or FAIL, number of checks passed, seconds) and a summary at the end. It
exits with code 1 if any test fails, crashes or runs past the time limit. Each test also exits with code 1 by itself
if any of its checks fails.

## Test another HTML file: `SR_APP`

By default the tests use `projects/safe-routine/index.html`. To test another copy (for example a file made by a
build step), set `SR_APP` to its path:

```bash
SR_APP=../dist/index.html npm test
```

A relative path is read from the folder where you run the command.

## Where the output goes

- `out/logs/<test>.txt` - the full output of each test (written by the runner).
- `out/<test>/` - screenshots and other files a test writes.

The `out/` folder is not stored in git (see `.gitignore`). Set `SR_OUT=<folder>` to write somewhere else.

## Files

- `run.js` - the runner (all tests, by name, or by shard).
- `suite/*.js` - the tests. Each file is one test script with many checks.
- `suite/h.js`, `suite/h3.js` - shared helpers: open the app in a browser page. `h3.js` also makes the app's
  write time limit shorter (1.5 s instead of 20 s) so the "server is slow" checks run fast.
- `suite/paths.js` - where the app file is (`SR_APP`) and where output goes (`SR_OUT`).

## Continuous integration (CI)

The GitHub Actions workflow `.github/workflows/safe-routine-tests.yml` runs on every push and pull request that
changes a file under `projects/safe-routine/`. It:

1. uses Ubuntu and Node 22,
2. runs `npm install` and `npx playwright install --with-deps chromium` in this folder,
3. runs the tests in 4 shards at the same time (`npm test -- --shard N/4`), so each job takes about 20-25 minutes,
4. when a shard fails, uploads that shard's `out/` folder (logs and screenshots) as a build artifact.

It uses no secrets.

## Adding a test

1. Put the new file in `suite/`. Use `require('./h3')` (or `./h`) to open the app, or read the app path from
   `require('./paths').APP`. Write screenshots to `require('./paths').OUT`.
2. Print one `PASS ...` or `FAIL ...` line per check, a summary line (`TOTAL n, FAILED m` or `x/y passed`), and
   exit with code 1 when any check fails.
3. Add its name and an estimated run time (seconds) to the `TESTS` list in `run.js`.
