# Todd transport fixes — 9 Dec 2026

Website and app. Nothing here was committed or deployed.

## 1. Office phone changes show as pending

Logging a change on Office Transport Changes used to mark it as already on the bus. Pickup, absence, nurse, and swim changes stay pending until someone approves them. Office changes now follow that same rule.

- Until **Done** is checked, or someone taps **Approve**, the change is pending.
- It shows on Transport Admin → Pending approval, and on Pending Changes, on the website and in the app.
- Approve sets Done. After that it is applied to the routes.
- The office camper picker on the website no longer lists campers already marked inactive.

Existing office logs for a date that were never marked Done will sit in Pending and will not change the bus list until they are approved.

## 2. Stop times were every two minutes

Road times from the routing service come back in seconds. When that call failed, the backup estimate was already in minutes, and the page divided it by 60. Drive time disappeared, so each stop was only the 2-minute wait.

- The backup is now converted to seconds before that divide.
- A saved result where every leg is under one minute is ignored, so an old bad cache does not stick.
- The app asks for the same road times. If they are missing or look collapsed, it keeps the normal driving estimate instead of a 2-minute gap.

Checked with `transportRouteLegDurations.test.ts` and the existing stop-time tests. Both passed.

## 3. Step-by-step directions

If OpenRouteService returns no turns, the page treated that as success and showed an empty list.

- The website and the app now ask OpenStreetMap (OSRM) for the turns when that happens.
- If both fail, the directions window says so instead of looking blank.
- The `route-optimizer` function does the same fallback, so it still works after that function is deployed.

## 4. Dropped campers and staff

CampMinder was keeping a person enrolled when the session list had no enrolled program (status 2). Children in that state were never marked inactive. Staff cleanup was also skipped whenever CampMinder returned 50–99 active people and that was smaller than the database, so day-camp drops did not run.

- A person whose session list is present and has no enrolled program is removed from the enrolled list, unless that would drop half or more of the roster (that looks like a bad response, so it is left alone).
- Staff who are not on the active CampMinder list are marked inactive again. The only skip is an empty list, or a list of 100+ that is under 85% of the people already stored.
- Inactive campers are hidden from the office change picker.

Asher is stored as **Asher Korngold**, North Shore Day Camp, person id `15965270`. The 2026 row is still **active**. The 2027 row is already inactive. No database update was run. The next CampMinder sync, after `sync-campminder` is deployed, will mark the 2026 row inactive if CampMinder no longer has an enrolled session for him.

## 5. Missing parent info

North Shore Day Camp, 2026, active campers: 749. All of them have a guardian email. 619 are missing a guardian name and 592 are missing a phone.

The sync was skipping parent lookups, so a relative with only an id never filled name or phone. It now reads contact details on the relative, and each sync fetches up to 80 parents who are still missing a name, email, or phone. A blank is not replaced with a blank, so a later sync cannot wipe a contact that was already saved. Contacts were not bulk-edited in the database.

## Still needs a deploy

These code changes are local until the site, the app, and these two functions are published:

- `route-optimizer` — road times and turn-by-turn when OpenRouteService is down
- `sync-campminder` — dropped campers, dropped staff, and the parent name/phone fill

Then run a CampMinder sync for North Shore. One sync fills 80 missing parent contacts. Asher’s 2026 row changes only if CampMinder reports that he is no longer enrolled.
