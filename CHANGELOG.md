# Changelog

## 2027-01-01 — Claude (no white bars in the animation)

- `animation.gif`: when the shots have different shapes, the space beside a shot shows a blurred, darker copy of that shot instead of white. The whole shot is still shown.

## 2027-01-01 — Claude (Drive uploads several files at once)

- The visit's photos go to Google Drive up to 4 at a time, so the result link is ready sooner.
- A retry still sends only the files Drive did not confirm.

## 2027-01-01 — Claude (soft screen changes, timing in the log)

- The waiting scene and the result page fade in instead of appearing at once after a blank screen.
- The log records how long rendering and the Drive upload take (`render:` and `drive:` lines).

## 2027-01-01 — Claude (stale backend tests, notice asset id)

- The participant menu no longer sends the asset id of the Start-screen notice image; it sends only the image URL.
- Four backend tests expected the older start-screen fields, shot slots and database revision; they match the app again.

## 2027-01-01 — Claude (Drive upload continues after a failure)

- A retried Drive upload sends only the photos Google has not confirmed yet, into the same folder.
- Sending a photo may now stall up to 60 seconds before it fails (was 12); other Drive calls keep 12.
- The booth loads a saved photo before changing screens, so the review picture no longer flashes blank,
  and "Getting your photos…" only appears when loading takes longer than 0.4 s.

## 2027-01-01 — Claude (Removing frame categories)

- Frames page: ticked frames have a "Remove from category" button, and each category has its own
  Delete button. Deleting a category keeps every frame.

## 2027-01-01 — Claude (capture page: which photo, empty places)

- The header on the capture page now names the photo the button takes. After retaking photo 1 with photo 2 kept, it said "Photo 2 of 2" while the button said "Start photo 1".
- An empty place in the photo strip now has the same shape as the photo that will fill it.
- Checked with a fake camera and a mocked server at 1680x1050, 1080x1920 and 390x844: ready, countdown, after photo 1, review, retake, review again. Not tested: the booth camera.

## 2027-01-01 · Claude (Category tabs in the guest frame picker)

- The booth frame picker has one tab per frame category (for example **New Year**) next to the sizes; **All** still shows every frame.

## 2027-01-01 · Claude (Capture screen: preview at the top, Stop button back under the photos)

- The camera preview sits at the top of its area for every photo shape (the camera is above the screen), with the countdown near the top of the preview.
- The camera's white light no longer covers the title or the taken photos.
- **Stop and start over** is centred under the photos again.

## 2027-01-01 · Claude (Frame categories; several frames at once)

- A frame can be put into a category (typed or picked, e.g. New Year), at upload or later by ticking frames on the Frames page. Frames of one category show as one choice in the profile editor and stay together at the booth, even with different photo layouts. Christmas designs without a category stay under Christmas.
- **Add frame** accepts several PNG files at once; each is named after its file and reports its own result.
- Needs database migration `0028_frame_category` (run by the normal start).

## 2027-01-01 · Claude (Frames with white photo boxes; photo on the gift box card)

- The camera preview takes the shape of the photo area being filled (wide or tall). The photos shown, sent to Google Drive and put in the GIF are cut the same way (Drive and GIF mirrored like the preview); the stored originals are unchanged.
- **Any size** upload now accepts a PNG without transparency: its plain white photo boxes (at least 4% of the picture) are cut out and become the photos.
- Gift box waiting screen: the guest's photo card shows the picture as an image instead of a canvas copy, which came out blank white on a booth screen. On Android (the booth TV) the scene uses fewer GPU layers and no large light flashes (`?lite=1` to try it anywhere); not yet checked on the TV itself.
- On Android the booth plays the gift box scene as a pre-made video (`scripts/render_gift_video.py`) with one photo card on top; the event's own words above the box are laid over the video (same font, colour and frame, without the 3D lettering); events with their own years, wishes, greeting or pictures keep the live scene (`?video=0` turns the video off).

## 2026-12-28 · Gemini (Editable header above logo & notice text outline)

- Added editable **Header above logo** field per event profile (defaults to `Photobooth`, shown on both Admin preview and live `/booth` Start screen; both header above logo and Title are now optional so a profile can be created with just its name).
- Added optional **Text outline** color stroke for Start screen notice text (in addition to box border).

## 2026-12-28 · Gemini (Longer Start screen notice & scrolling ticker option)

- Increased Start screen notice text limit from 240 to 2,000 characters.
- Added an optional **Scroll text** toggle on the Start screen notice (GPU `transform` seamless marquee, respecting `prefers-reduced-motion`).

## 2026-12-28 · Gemini (Start screen notice styling, image & expanded preview)

- Added an **Expand** preview dialog in Event Profile editor so organizers can inspect the screen large and drag the Start screen notice accurately.
- Expanded Start screen notice customization: smaller/larger text (`6–64 px`), single-line-friendly auto width (removed `28em` cap) plus explicit box width (`10–100%`) and minimum height (`20–600 px`), background mode (`Auto contrast`, `Custom color`, `Transparent`), optional border color, and optional uploaded notice image (`/api/booth/start/notice`).

## 2026-12-28 · Gemini (Start screen title & multiline subtitle)

- Show the event profile's `Title` and `Subtitle` on both the Admin preview and the live `/booth` Start screen, preserving line breaks in `Subtitle`.
- Allow newlines (`\n`, `\r`) and tabs (`\t`) in `Subtitle` while still rejecting non-printable control characters.

## 2026-12-28 · Gemini & Codex (Start screen notice)

- Added an editable Start screen notice per event profile (defaulting to a small red "Research Data Notice" in the upper right, preserving line breaks, with high-contrast backing).
- Admin can edit the text, change text color, resize the font, drag the notice directly on the live preview or use keyboard-accessible position sliders, and save optional per-display-size overrides.
- Admin preview now shares the live booth's tall-kiosk zoom calculation so 4K portrait notices match the real booth, older PUT clients preserve saved notices when omitted, and Admin Test booth offsets the notice clear of the TEST / Exit test bar.

## 2026-12-25 · Claude (who is playing?)

- After Start, the booth can ask "Who is playing?": the guest taps their face among the people the camera sees at this booth's place, or skips. With no answer in time the closest face is used and marked as a guess.
- The face app switches this on or off per place and sets the waiting time. The booth needs its place chosen in Admin, Face Gate. When the face app is off, slow or has no places, the booth starts as before.
- The booth tells the face app when the visit starts and ends (codename ids only, no photos are stored by the booth).

## 2026-12-25 · Claude (file guard)

- The full backend tests pass again: the file guard now accepts the waiting-screen videos and the face model that are already in the project. It lists each file by name, so any new large or binary file is still refused.

## 2026-12-18 · Claude

- Fixed "The camera could not be started" after the countdown on the Hub-camera booth (every frame, not one): the booth server asked the Hub for its camera list again every few seconds and a photo that arrived during that slow answer waited past the 8 s limit. The list is now renewed in the background and an open camera stream is used without it. A full photo that hangs is dropped after 5 s and asked for again (up to 3 tries), and a photo that still does not come says "The camera is slow to answer. Try again." instead of a start-up error.

## 2026-12-15 · Antigravity

- A TV or phone booth no longer says "The camera was disconnected" after "Please wait" while the camera is fine: pictures may pause up to 20 s (was 3.5 s) while the booth PC saves a photo, and a photo that arrives counts as proof the camera is alive.
- The booth camera on a TV or phone no longer says "No camera is connected" at random: the booth waits up to 10 s for the first picture (was 5), keeps the camera open 2 minutes after the last picture (was 20 s), tries once more before giving up, and keeps the last good Hub camera list when the Hub is slow for a moment.

- Share the active booth palette with the MICE activity toolbar in embedded mode.
- Improve the Photobooth title contrast and keep the start screen within the viewport on portrait and landscape displays.
- Add the opt-in sideways camera turn (`?cameraTurn=90|180|270`) and the unit tests for the Hub cameras, so this repo matches ChocolateOwO/Photobooth.

## 2026-12-24 · Claude

- Admin → System → Face Gate has "Place of this booth": pick a place set up in the face app, and the booth only counts people seen at that place. A game at the same spot can pick the same place. "Every camera" (the default) works as before. A face service without places is reported as offline instead of letting in somebody seen elsewhere. Needs a face app and MICE Hub that know places.

## 2026-12-23 · Claude (Face Gate)

- Face Gate works from the kiosk and Admin again: saving settings, checking a face and the staff code were refused (403) because those screens did not send the device key or the admin header.
- Guests now see a registration QR code (and link) their phone can open: a `127.0.0.1` address is replaced by this PC's network address.
- Unregistered faces are counted from the faces app's totals, so group statistics are no longer 0.
- Admin → System → Face Gate shows the QR, the look-back seconds and a clear message when saving fails.

## 2026-12-06 · Claude

- Event Profiles choose how retakes are counted: per photo (each photo may be taken again that many times, as before) or for the whole visit (the photos share that many retakes; retaking every photo together counts once). Guests see how many are left either way. Existing events keep counting per photo (migration 0020).

## 2026-12-05 · Claude (logo area)

- The start page shows the client's logo ("a Place on earth .") when the event has no logo of its own, instead of the plain camera mark. An event can still upload its own logo.
- Every booth screen from choosing a frame on shows the client's mark in the band at the bottom (the space under the raised controls); the start page has its large logo instead. Each Event Profile chooses words (a wordmark, "a Place on earth ." by default), its own logo picture (fitted automatically, never cropped) or nothing, and the height as 4–16% of the screen (migration 0019).
- The studio's own name ("APOE PHOTOBOOTH" until changed) is set in Admin → System and shown on the start page, the Admin sign-in and the Admin header. It is kept in `app_meta`, so no migration.
- Logo pictures have no size limit (was 5 MB and 4096 px); they are fitted automatically. Only a picture with too many pixels to open in memory is refused, with a message. Admin picture and frame uploads are no longer stopped by the general 15 MB request cap (their routes check their own limits).

## 2026-12-05 · Claude (decorate layout)

- The decorate page places the photos beside the tools or above them. A landscape frame (wider than tall) always has the tools below it; a tall frame goes wherever it shows larger, so a strip sits on the left with the tools on its right, even on a 4K portrait TV. Each photo is drawn at its own shape, so the marked photo's outline is the photo itself.
- Beside the photos the tools take the width the photos leave (at least 160 px, at most 45 %): 2 to 4 stickers a row, and filters with room for their names (2 or more a row), scrolled for more.

## 2026-12-05 · Claude

- New Event Profiles start with the guest pressing Start for the first photo only (the others start by themselves) and 2 retakes per photo (changeable in Admin, 1–10). Existing profiles keep their settings.
- Event Profiles can ask guests to press Start for the first photo only; the other photos then start by themselves. When a photo is taken again, its Start button names that photo.
- Event Profiles choose how each photo starts (by itself, or the guest presses Start), the decorating time (default 300 s, 5 minutes, shown to guests and finishing by itself), retakes allowed per photo, and which frames the event shows (others stay in the library for other events).
- The review no longer lists one retake button per photo: guests tap a photo, then retake it, and see how many retakes are left.
- The camera preview has the shape of the frame's photo area, so what guests see is what the photo shows.
- One steady light around the preview from the first photo until the last, instead of a white flash for each photo.
- Done on the QR page asks "Have you got your photos?" before leaving.
- The decorate page has smaller tools and a larger photo on a tall kiosk, and shows progress messages while the photos are made; photos are decoded at their slot size, so they are made faster.
- Built-in frames can be renamed and replaced (not deleted). A frame of any size can be uploaded: its transparent holes become a new photo size.
- Christmas frames are event frames, no longer built-in; "(New)" is removed from their names and the seven original Christmas frames are deleted (migration 0018).
- Fixed the booth screen height so the frame picker is visible again.
- A paired booth or TV browser stays paired after the studio restarts (only hashes are kept, in `config/runtime/paired-devices.json`; delete it to unpair every browser).
- Frame and picture uploads in Admin are no longer stopped by the general 15 MB request cap, so a frame up to 25 MB uploads (their routes check their own limits).
- GitHub Actions CI (`.github/workflows/ci.yml`): `quick-qc` on every pull request in a few minutes (ruff, mypy, import rules, backend unit tests, OpenAPI and generated types, frontend types, eslint, vitest and build); `full` runs every backend test on Windows on a push to main or by hand.
- Tests check every packaged photo size (spec, blank, guide and sample photos), so a size added later is tested without editing the tests.

## 2026-12-05 · Codex

- Identify Photobooth on the participant start screen with a high-contrast heading.

- Use device-neutral camera and pairing labels for phones, tablets, computers and TVs.

## 2026-12-05 · Codex

- Production builds use the Main pairing identity by default. Admin recovers a stale pairing through MICE Hub. Renamed the isolated development instance to Sandbox.

- Keep saving a photo through a preview interruption and retry short camera interruptions at capture.

- Moved the camera, photo resolution and TV connection controls into a dedicated Admin page.

- Moved camera, photo resolution, and guest TV settings to their own Admin page.

- The Guest start page extends the event background behind its reserved back-button row.
- Admin can choose 1080p, 2K (2048 px), 1440p or 4K capture output for Photobooth APOE.

## 2026-12-04 · Codex

- Added 13 Christmas frames, including six Anniversary layouts. The seven original Christmas frames are hidden from the participant picker and retained for past sessions. Existing events can enable the new layouts under Photo sizes.

- Guest screens on MICE open directly over the LAN and keep their session when returning.
- Camera previews resize locally while a shot uses the full Hub frame before the layout crop.

- A bookmarked Admin page on a MICE installation can pair through the Hub automatically. APOE and the original booth keep independent browser cookies.

- Removed the environment badge from all booth screens.

- MICE-managed booths use the Hub's camera when no camera is selected in the booth. The Hub's mount setting applies to the preview and the saved photo.
- Manual Button and Text colours keep the chosen shade. Set a text outline and set the countdown number and its outline separately in each event profile.

- Added Google Drive setup under Admin → System. Choose or paste a Desktop OAuth JSON file, connect, change accounts, or disconnect.
- Assign a Drive folder per event. Connected guest sessions receive a Drive QR when upload succeeds. Admin test sessions and failed Drive uploads use local delivery.
- OAuth files stay in the booth's local configuration folder.

- Match navigation colors to the active event throughout the Guest booth.
