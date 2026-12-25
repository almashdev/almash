# Kit 0.74.0: a faster live map, phone app headers, bug report pictures in the background, guide tables on a phone (REQ-112)

A brand that only takes the new version keeps its screens and its routes. The four parts below are independent. No package is added.

## 1. Live map (`live-map`, `live`, `native-app/LiveMap`)

At once with the version: the bundled map draws first and the streets come in under the pins when they answer (they are asked for again after 60 seconds, then less often); a lost graphics context goes on in canvas; the card follows its pin and stays, with a note, when the person leaves; an old answer says how old it is; one finger moves the map in full screen.

For pins a few seconds behind instead of 30:

1. Copy `src/sql/live-map-now.sql.tmpl` as the next numbered migration, after the brand's live map, with the same placeholders. A brand that changed `app.live_map(jsonb)` keeps its change and adds only the `part` line.
2. Add `app.live_map_now()` to the pinned list in `db/tests/02_security.sql`, write the change record, move the schema marker, make the types again.
3. Nothing in the route: `createLiveMapRoute` answers `?now=1` and `?since=` itself. Without the migration it gives the whole map, asked for every 30 seconds as before.
4. Phone app: the server's `map` block gets `live.ask: '/live-map'`, a route of the app's API that passes `now` and `since` to `map.GET` and answers `{ ok, data }`. When `map.GET` answers 403 the route answers the code `not_found`, so the phone takes the visitors off its screen.

## 2. Phone app headers (`native-app/bar`, `native-app/bar-map`)

Off until the app turns them on. An iPhone gets the system's own bar, Android one in the brand's colours.

1. Write the app's one button map: `src/bar-map.ts`, tabs by `portal:tab`, pages by path, and `tab` and `page` for the rest. In the brand's test: `assert.deepEqual(unnamed(map, everyTabAndPage), [])`.
2. In `App.tsx`, inside `ThemeProvider` and round the navigation: `<BarProvider bar={{ map, buttons: () => ({ alerts, account, search, help }), back: () => navRef.goBack(), canGoBack: () => navRef.canGoBack(), home: () => go('/') }}>`. `navRef` counts as ready only after the container is: `navRef.isReady() && navRef.canGoBack()`.
3. `phone` is the brand's line. A brand without one leaves it out, and no screen shows Call.
4. The `View` screen gets `headerShown: false`. Each hand-written page opened over the tabs goes in `<BarFrame at={{ path }} title="...">`; take away its own title and any space the app adds at the top for the clock.
5. `app.json` plugins: `"@almash/kit/native-app/bar-plugin"`. It changes one file of react-native-screens 4.30 on an iPhone build and stops the build when that file is another one. Without it the title shrinks in one step.
6. A page's own buttons: `useBarAct('primary', { label, onPress })`, or `bar: [{ key, label, to | act }]` in a ViewDoc. Pull actions stand in the menu by themselves.
7. Look at it on an iPhone and an Android phone before the build goes to the stores.

## 3. Report a bug (`bug-report`, `native-app/BugReport`)

Pictures (many from one pick) go out in the background and Send is done at once. No database change for the report. The brand needs the upload queue (`src/uploads/README.md`, `sql/uploads.sql.tmpl`).

1. Route: `createBugReportRoute({ ..., rpc, room })` from `@almash/kit/bug-report/route`; `room` is the brand's rate check for pictures, 60 an hour a person.
2. Queue module: the sender `bug-shot` and the finisher `bug-report` from `@almash/kit/bug-report/queue`.
3. `<BugReportButton uploads={uploads} ... />` beside the brand's `<UploadTray>`. Without `uploads` the button works as before.
4. Phone app: `BugReport` and the same two names in `createAppUploads`. The lines to copy are in `src/bug-report/README.md`.

## 4. Tables in guides and lessons (`guides/markdown`, `learn/learn.css`)

On a narrow page each row is a block with the heading beside every value, and a wide table scrolls with the keyboard too. **Every brand that takes this version and has a table in a guide runs `learn:build` and `learn:migration` in the same change**, or its `learn:check` fails. A stored page scrolls as before until then. Take the brand's own table rules out of its styles.

The Almash site itself reads the kit from this repo, so its stored guides are one step behind after the merge: `npm run learn:build` and `npm run learn:migration` in `site/` with its next release (`learn:check` says so until then).

## Photo picker

The picker and the line of files on their way first draw as the server drew them, so a button can not stay grey when the queue was read before the page. The person who is signed in is known before the first tap, so a photo picked right as a page opens is taken. Nothing for a brand to do; a brand's own guard for either (`useReady`) may go.
