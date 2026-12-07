# Todd app notes — 7 Dec 2026

Mobile app only (`Camp-Database-mobile-app`). Each item is what was actually changed, or why it was left alone.

## 1. Airplane mode / the app would not open

**Done.** Opening the app called the network to decide staff vs parent (`resolveSessionHome`) and to load the camp (`supabase.auth.getUser()`). With no signal those calls never finished, so the first screen stayed blank.

- `src/lib/sessionHome.ts` — if role lookup times out, use the last known home (or staff).
- `src/contexts/CompanyContext.tsx` — read the saved login session locally. If the camp list cannot load, restore the last camp that opened and show “Offline. Showing the last camp you opened.”

**Messages offline:** inbox, sent, and groups are already saved on the phone after they have loaded once (`src/api/messages.ts`). They open from that cache when the network fails. They cannot appear the first time if they were never loaded online. Sending still waits until the phone is online, then the offline queue syncs.

## 2. App does not update by itself

**Already built. Not a new code change.** Production builds check for an Expo update on launch and when the app comes back to the foreground, then reload (`src/hooks/useAppUpdatePrompt.ts`). That only runs in a store/TestFlight build, not in Expo Go or a dev server. A new App Store or Play binary still needs a store release. An over-the-air update only exists after `npm run update:production` is published to the production channel.

## 3. UK, Ireland, and France downloads

**Not a code change.** Country availability is set in App Store Connect (Pricing and Availability) and Google Play Console (Countries/regions). The app package cannot add those countries.

## 4. Parent portal gray text

**Done.** Main parent-portal writing is bold black. The old gray (`#64748B` / `#94A3B8`) is now near-black and stays regular weight (captions), so it is readable without looking like a heading.

- `src/lib/parentPortalTheme.ts`
- `src/lib/parentPortalUi.ts`

## 5. All children under max@camptlc.com

**Done in the database, not in the screen.** The family “Probe Family” (`max@camptlc.com`) was linked to 791 campers. None of those campers have that guardian email. A second probe family (`sweep…@example.com`, name “probe”) had 253 links. Those links were removed. Both families now show 0 children. Real families were not changed.

## 6. Sandbox

**Done for the app UI.** The training-sandbox card is gone from the dashboard, and the sandbox camp is no longer in the camp switcher. The sandbox code is still in the project so nothing else breaks.

## 7. App closed on a camper profile

**Partial.** A failed camper load used to throw inside the screen. It now logs the error and leaves the profile empty instead of crashing (`CamperDetailScreen.tsx`). There was no crash log from Todd’s phone, so if it still closes, we need the exact camper and whether it was from the roster or from search.

## 8. Owl Time QR when staff are hired

**Done for new and existing staff missing a code.**

- A new staff row gets a QR token as soon as it is saved.
- The first time a camp’s staff list loads online, up to 100 staff who have no `qr_token` get one. Opening Staff again continues the rest.

Files: `src/lib/staffTimeClock.ts`, `src/api/staff.ts`.

## 9. Front Office had no way back

**Done.** The Front Office screen now has the menu icon, same as the other screens (`FrontOfficeDashboardScreen.tsx`). Force-close is no longer the way out.

## 10. Schedule search

**Done.** Schedules had date, time, and chips, but no search box. There is now a search field for group, activity, place, or camper. A search looks through the saved schedule, not only the current minute (`GroupSchedulesScreen.tsx`).

## 11. Swim lesson camper picker

**Done.** Scheduling and phone requests only showed the first 20 names in a sideways scroll. Both now have a name search (`SwimLessonsScreen.tsx`).

## 12 and 15. Bus location

**Done.**

- Counselors do not need the whole Transportation page to share a location. A **Bus location** item is in the day-camp menu. Bus counselors can open it (with bus attendance). Admins and transport staff can open it too.
- On that screen a counselor only gets their assigned bus. An admin sees every bus that is currently sharing, plus coordinates.
- The share control was removed from the full Transportation page for people who can see every bus. Live pins on the route map are unchanged. A counselor who does open Transportation only sees their own bus in the share control.

Files: `src/screens/BusLocationScreen.tsx`, `src/constants/dayCampMenu.ts`, `src/lib/transportBusCounselor.ts`, `src/hooks/useMenuAccess.ts`, `src/screens/DayCampTransportScreen.tsx`, `src/navigation/AppNavigator.tsx`.

## 13. Swim progress sheets

**Explained in the app.** On the skill checklist, the hint now says these are the Red Cross progress sheets: pick a level, mark each skill, then send the progress email. The sheets themselves (levels, skills, PDF, email) were already there.

## 14. Admin-editable fields on Swim and Sunshine

**Done on the app, for admins.**

- Sunshine: open Sports, Activities, or Lunch on a camper. An admin can add a new choice or rename one. It is saved on `sunshine_tag_options`, so it shows up the next time that list opens. Renaming also updates that day’s loaded reports.
- Swim: on the skill checklist, an admin can add a camp field and rename it. Staff mark it A / W / — on the camper’s level sheet. These fields are stored in `swim_extra_fields` and `swim_extra_marks`. They are not written into the Red Cross skill arrays, and they are not attached to the progress email.

The website swim page does not show the extra swim fields yet. Sunshine choices added here do show on the website, because that page already reads `sunshine_tag_options`.

## 16. Parent email, name, and phone missing

**Not an app bug.** Active camper rows in the database: about 7,089. Missing guardian email about 3,511, missing guardian name about 5,198, missing phone about 4,076. The app shows what CampMinder sync stored. Filling those in means a CampMinder field mapping check, not a parent-portal color or layout change.

## 17. Spam-looking rows on User Approvals

**Done.** The app was listing every profile that was not explicitly approved, including rows that never asked to join (`approved` empty). It now matches the website: only `approved = false`. People who actually requested access still show. Leftover signups that really did request access can still be rejected from that screen.

File: `src/api/admin.ts`.
