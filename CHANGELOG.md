# Changelog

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
