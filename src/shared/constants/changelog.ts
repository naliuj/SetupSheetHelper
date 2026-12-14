// The "What's New" changelog shown to users after an app upgrade (see whatsNewStore.ts) and
// reachable anytime via the "What's New…" menu item. Both show this list in full, so a version
// without an entry here is simply a version nobody is told about. Give every bump one, even
// minimal or internal-only ones.

export interface ChangelogEntry {
  version: string
  /** YYYY-MM-DD, from the version-bump commit's date. Optional — purely cosmetic. */
  date?: string
  /** 1-4 short, user-facing bullets. Plain language, not raw commit messages. */
  highlights: string[]
}

// Oldest → newest. WhatsNewModal reverses this for display, so the newest release is what the
// user reads first.
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '0.1.0',
    date: '2026-07-08',
    highlights: ['Initial release.']
  },
  {
    version: '1.0.0',
    date: '2026-07-09',
    highlights: [
      'Added undo/redo for both Table Mode and Layout Mode.',
      'You can now upload a room layout file and lay out gear visually in Layout Mode.',
      'Added a per-setup Setup Settings screen with faculty reserve gear controls.',
      'Added a dark/light theme toggle in Settings.',
      'Fixed PDF export sometimes leaving out the room layout page.',
      'Renamed the app to "Setup Sheet Helper".'
    ]
  },
  {
    version: '1.1.0',
    date: '2026-07-10',
    highlights: [
      'Added Layout Mode power tools for faster room-layout editing.',
      "Berklee's built-in studios and gear are now optional — hide or disable them entirely from Settings.",
      'Added the ability to remove an outboard column from the setup sheet.',
      'Various bug fixes and cleanup.'
    ]
  },
  {
    version: '1.2.0',
    date: '2026-07-11',
    highlights: ['Redesigned the Layout Palette editor with a grouped, collapsible layout.']
  },
  {
    version: '1.3.0',
    date: '2026-07-11',
    highlights: ['Decluttered Table Mode with a cleaner toolbar and a selection bar that only appears when you need it.']
  },
  {
    version: '1.4.0',
    date: '2026-07-11',
    highlights: ['More keyboard shortcuts are now reflected in the menu bar.']
  },
  {
    version: '1.5.0',
    date: '2026-07-11',
    highlights: ['General usability polish across the app.']
  },
  {
    version: '1.6.0',
    date: '2026-07-11',
    highlights: [
      'Fixed dragging multiple rows at once in Table Mode.',
      'Fixed a Layout Mode zoom boundary bug.',
      'Fixed auto-selection behavior when adding a new source.'
    ]
  },
  {
    version: '1.7.0',
    date: '2026-07-11',
    highlights: ['Added a dedicated Channel Preset manager with folders, reordering, and editing.']
  },
  {
    version: '1.7.1',
    date: '2026-07-11',
    highlights: ["Refreshed the app's visual style with a flatter, sharper look and more compact palette blocks."]
  },
  {
    version: '1.7.2',
    date: '2026-07-11',
    highlights: ['Added a unified color picker, and the ability to color individual rows in Table Mode.']
  },
  {
    version: '1.7.3',
    date: '2026-07-11',
    highlights: ['Polished row colors and the selection bar for better visibility.']
  },
  {
    version: '1.7.4',
    date: '2026-07-11',
    highlights: [
      'PDF export: long content now wraps, columns auto-fit, and you can choose orientation and density.',
      'Fixed washed-out row colors in light mode.'
    ]
  },
  {
    version: '1.7.5',
    date: '2026-07-11',
    highlights: [
      'Fixed a PDF export overflow bug.',
      'Added standard copy/paste menu items.',
      "Channel Presets now export with their assigned color."
    ]
  },
  {
    version: '1.7.6',
    date: '2026-07-11',
    highlights: ['Restyled form controls across the app: themed inputs, toggles, chips, and checkboxes.']
  },
  {
    version: '1.7.7',
    date: '2026-07-11',
    highlights: ['Added per-column visibility (a global default plus per-setup control) and a 48V column.']
  },
  {
    version: '1.7.8',
    date: '2026-07-11',
    highlights: ['Performance improvements: faster undo, smoother rendering, and quicker loading.']
  },
  {
    version: '1.8.0',
    date: '2026-07-12',
    highlights: ['Added PDF layout style settings: grid lines, zebra striping, header shading, and an accent color.']
  },
  {
    version: '1.8.1',
    date: '2026-07-12',
    highlights: ['UI polish: fixed an empty-tab bug, added a save confirmation, and improved focus indicators.']
  },
  {
    version: '1.8.2',
    date: '2026-07-12',
    highlights: [
      'Added table-mode row hotkeys, an Escape shortcut to clear selection, and Layout Mode nudge keys.',
      'Fixed a Layout Mode resize boundary bug.'
    ]
  },
  {
    version: '1.8.3',
    date: '2026-07-12',
    highlights: ['Added a customizable keybind system — rebind shortcuts in Settings → Keybinds, with conflict warnings.']
  },
  {
    version: '1.8.4',
    date: '2026-07-12',
    highlights: ['Added undo toasts, clearer export warnings, and on-screen shortcut hints.']
  },
  {
    version: '1.8.5',
    date: '2026-07-12',
    highlights: [
      'Studios and setups now live in separate folder trees, with an inline folder picker.',
      'Added selectable home-screen layouts (Settings → General).'
    ]
  },
  {
    version: '1.8.6',
    date: '2026-07-12',
    highlights: [
      'Berklee studios now appear as an inline folder subtree in every home-screen layout.',
      'File tree folders can now be toggled by clicking anywhere on their row.'
    ]
  },
  {
    version: '1.8.7',
    date: '2026-07-12',
    highlights: ['Replaced emoji icons across the app with a consistent icon set, including on the home screen.']
  },
  {
    version: '1.8.8',
    date: '2026-07-13',
    highlights: ['Added a Close button to Setup Settings, and Escape now closes it too.']
  },
  {
    version: '1.8.9',
    date: '2026-07-14',
    highlights: [
      'Added stereo-pair mic linking in Table Mode — link two rows and their mic, outboard, 48V, and channel settings stay in sync.',
      'Added a session notes field, and musician names on Layout Mode blocks.',
      'Mic/outboard/preamp pickers gained a "No Mic"/"No Outboard"/"No Preamp" clear option.'
    ]
  },
  {
    version: '1.8.10',
    date: '2026-07-15',
    highlights: ['Added credits to the General settings tab, and renamed "Columns (new setup default)" to just "Columns".']
  },
  {
    version: '1.8.11',
    date: '2026-07-15',
    highlights: ['Fixed "Check for Updates" failing with a 404 — it now checks the public releases feed instead of the private source repo.']
  },
  {
    version: '1.8.12',
    date: '2026-07-15',
    highlights: ['Added an Intel Mac build alongside the Apple Silicon build.']
  },
  {
    version: '1.8.13',
    date: '2026-07-15',
    highlights: [
      'Added a new app icon.',
      'Fixed Cmd/Ctrl+A not selecting text in most text fields.',
      'Added a "Donate (If you want)" link to the credits in General settings.'
    ]
  },
  {
    version: '1.8.14',
    date: '2026-07-16',
    highlights: [
      'Added an in-app feedback form (Settings → Feedback) for Feature Requests, Bug Reports, and Other.',
      'Layout Mode: if a studio has no room layout, you can now continue with a blank sheet instead of only uploading one.',
      'Uploading a room layout from Layout Mode now asks whether to save it to the studio (shared) or just this setup.'
    ]
  },
  {
    version: '1.8.15',
    date: '2026-07-16',
    highlights: [
      'The home screen now leads with studio templates instead of Quick Setup, to make reusable studios easier to find.',
      "Quick Setup's mic/outboard/preamp fields are now plain text boxes with type-ahead suggestions, not a dropdown.",
      'PDF export now only offers a "Room layout" option when there\'s actually a layout to include.'
    ]
  },
  {
    version: '1.8.16',
    date: '2026-07-16',
    highlights: [
      'Stereo linking now works on any two adjacent rows — including a pair that lands on an even row, which couldn\'t be linked before.',
      'The app now re-checks for updates every couple of hours while it\'s open, so leaving it running for days no longer means missing an update.'
    ]
  },
  {
    version: '1.8.17',
    date: '2026-07-18',
    highlights: [
      'Fixed the app icon\'s corners getting clipped by macOS\'s rounded-icon mask.',
      'Refreshed the Studio A, B, and E room-layout PDFs to the updated floor plans for installs that had already loaded the old ones.',
      'PDF export\'s "Colored" option now also applies to Layout Mode — turn it off for a black-and-white room layout with lightly shaded blocks.',
      'Redesigned the Layout Palette editor in Settings with categories on one side and that category\'s blocks on the other, plus an easy way to remove blocks and whole categories.',
      'Added a built-in "Gobo" block to the Utility category.',
      'Dragging multiple selected blocks in Layout Mode now moves them together smoothly instead of the rest snapping into place at the end.'
    ]
  },
  {
    version: '1.9.0',
    date: '2026-07-19',
    highlights: [
      'Added a "PDF style settings" link to the Export to PDF dialog, jumping straight to Settings.',
      'Added a session date format setting to PDF Layout settings (MM/DD/YYYY, Month D YYYY, YYYY-MM-DD, or DD/MM/YYYY).',
      'Added the app icon next to the title in the top bar.'
    ]
  },
  {
    version: '1.10.0',
    date: '2026-07-22',
    highlights: [
      'Added a faculty reserve toggle to the New Setup dialog, and reordered Setup Settings tabs so General comes first.',
      'Studio export now includes the room layout file, so importing a studio restores its floor plan too.',
      'Manage Studios, Manage Setups, and Manage channel presets now support selecting multiple items and deleting them all at once.'
    ]
  },
  {
    version: '1.10.1',
    date: '2026-07-24',
    highlights: [
      'Layout Mode: multi-selected blocks can now be resized and rotated together, live, with each block keeping its own handles.',
      'Fixed several Layout Mode resize bugs: stale handles after resizing, a side-handle nudge, and hard-to-grab handles (now bigger).',
      'Right-click Delete on a multi-selected block now removes the whole selection, not just the one you clicked.',
      "Layout Mode's right-click menu: Rename and Change Color are now one Edit item, plus a new Duplicate item."
    ]
  },
  {
    version: '1.11.0',
    date: '2026-07-31',
    highlights: [
      'Layout Mode can now pop out into its own window, so you can edit the room layout on a second monitor while the setup sheet stays open on the first.',
      'Manage Setups and Manage Studios: drag a multi-selected group of rows to move them all into a folder together.'
    ]
  },
  {
    version: '1.12.0',
    date: '2026-08-07',
    highlights: [
      'Added Export Spreadsheet (XLSX) alongside the existing PDF export, from the File menu.',
      'Added Split View — open two setups side by side, each fully independent, from any studio.'
    ]
  },
  {
    version: '1.13.0',
    date: '2026-08-10',
    highlights: [
      'You can now drag to reorder the setup sheet columns — open the Columns menu above the table and drag a column into place.',
      'Set your preferred column order for new setups in Settings → Columns.',
      'PDF and spreadsheet exports follow your column order too.'
    ]
  },
  {
    version: '1.13.1',
    date: '2026-08-24',
    highlights: [
      'Added a "Custom…" option to the mic, preamp, and outboard pickers — type any gear name that isn\'t in the studio\'s list.',
      'Updated the default mic lists for Studios 1, 2, 3, B, and E.',
      'Removing gear from a studio no longer blanks it out on setups that used it — the name stays on the sheet.'
    ]
  },
  {
    version: '1.14.0',
    date: '2026-08-29',
    highlights: [
      'The cue box now accepts any text, so stereo cues like "1-2" stick instead of clearing when you edit the rest of the row.',
      'Choose exactly which columns go on an export — PDF and spreadsheet both open with a set of column chips, and each setup remembers your picks.',
      'Empty and hidden columns start switched off, and one click puts any of them back on the export.',
      'Hiding a column now sticks: it stays hidden when you save a setup, and studio templates keep your column layout.'
    ]
  },
  {
    version: '1.15.0',
    date: '2026-09-06',
    highlights: [
      'Berklee studios now have preamp lists. The Preamp column had nothing to offer in those rooms because every preamp was filed under Outboard \u2014 Neve 1073s and 1084s, API 512c, GML 2020 and the TRUE Precision8 have moved across.',
      'Units that are both a preamp and a compressor \u2014 the UA 6176 and Millennia STT-1 \u2014 stay in both lists, and the two share one count, so two 6176s can\'t turn into four. Patching one as a channel\'s preamp already gives you its compressor, so it\'s recorded once per row.',
      'Gear stocked in more than one place now shows as a single entry when you search \u2014 an SM-57 in both your studio and the building office reads "0/6 in use", and your studio\'s own copies get used first.',
      'Session gear now appears in the mic, outboard and preamp menus as soon as you add it, instead of only after reopening the setup.',
      'Cleaned up gear names across Berklee\'s lists \u2014 no more "API API 2500", no more the same mic spelled two ways, and corrected manufacturers (Lexicon, Summit Audio, Chandler Limited, Bricasti Design, Tech 21).',
      'Quick Setup\'s mic suggestions no longer list the same model twice, and picking one fills in just the model rather than repeating the brand.'
    ]
  },
  {
    version: '1.16.0',
    date: '2026-09-07',
    highlights: [
      'Browse and import studios shared by other engineers, straight from Settings, Import/Export. No downloading a file first, and you can search by name, city, or the gear in the room.',
      'Import/Export now says what it is actually doing: what a studio or setup file contains, how many you have, and which studios landed after an import. A studio you already have is flagged instead of silently duplicated, and you choose whether to bring it in as a copy.',
      '"Import gear from another studio" brings the preamps too. It was quietly leaving the preamp locker behind.',
      'The studio editor puts mics, outboard and preamps behind tabs with counts, so preamps are not sixty rows down the page. The folder and room layout move to a side rail.',
      'Imported gear arrives filed alphabetically by manufacturer, then model, instead of in the source room\'s order.',
      'Adding a mic from the catalog that the studio already lists jumps to that row and flashes it, instead of adding a second row for the same box.',
      'Fixed a new studio\'s first room layout appearing not to upload. The file was imported but never shown, so picking a second one replaced it.',
      'Deleting a folder now counts every setup it will delete, including ones filed elsewhere that belong to a studio inside it.',
      'The Layout Palette can be reset to defaults, and its color picker no longer opens off the edge of the window.'
    ]
  },
  {
    version: '1.16.1',
    date: '2026-09-07',
    highlights: [
      'Fixed resizing a block in Layout Mode right after placing it. The resize handles could come loose from the block and scatter across the room, and a resize begun within a second of placing would snap back to the original size.',
      'This window now shows the full release history, and scrolls instead of stretching past the bottom of the screen.'
    ]
  },
  {
    version: '1.16.2',
    date: '2026-09-11',
    highlights: [
      'Quitting now saves your work first. Autosave waits for a pause in typing, so quitting mid-edit could drop whatever was still pending \u2014 and a long unbroken stretch of typing could go unsaved the whole time.',
      'Edits made while a save was still finishing are no longer lost. Typing, or moving a block, in that moment could leave the work unwritten while the toolbar read "Saved", and in Layout Mode it could undo itself on screen as well.',
      'Fixed Layout Mode getting permanently stuck on "Unsaved changes". A drag or resize interrupted partway through \u2014 by switching modes, or closing Split View \u2014 could leave the room layout unable to save for the rest of the session.',
      'Undo after deleting rows or blocks now sticks. Clicking Undo in the "Deleted 1 row" message brought them back on screen but never saved them, so they were gone again the next time you opened the setup.',
      'The app now tells you when a save fails and keeps retrying until it works. A failed save used to be completely silent.',
      'Only one copy of the app runs at a time. Two windows open on the same data could each delete what the other had just added.',
      'Duplicating a setup now copies its floor plan instead of sharing it. Uploading a new layout to either setup used to change, or erase, the other one\u2019s.',
      'Saving a studio, and importing studios or setups, are now all or nothing. Two pieces of gear with the same name used to fail partway through \u2014 removing what you had deleted, saving some of what you added and dropping the rest, with no message at all.',
      'Your data is backed up before an update changes the database, and the app explains itself instead of going blank if something does go wrong.',
      'The app icon is now properly rounded on the Dock.'
    ]
  },
  {
    version: '1.17.0',
    date: '2026-09-16',
    highlights: [
      "Fixed PDF export failing completely and writing no file at all. Duplicating a row that had a tie line was enough to break it every time, and so were an arrow or emoji pasted into a note, an accented name in the Engineer or Artist field, and a row color from an imported setup. There was no message \u2014 the save dialog simply never appeared.",
      'Long session notes no longer blank out the first page of the PDF. Past the bottom of the page they were still being written, invisibly, and took the table\u2019s column headers down with them. Notes now carry onto the next page, the setup name and the Engineer and Artist fields wrap instead of running off the edge, and a row too tall for a page is trimmed with an ellipsis rather than drawn off the bottom where nothing could show it.',
      'Fixed the PDF\u2019s room layout page coming out at the wrong size \u2014 up to 44 by 34 inches \u2014 for a setup with its own floor plan inside a studio that has none. The table also no longer ends with an empty ruled row underneath the last one.',
      'Appearance is now Light, Dark, or Follow OS, in Settings. A pop-out Layout window follows a change straight away instead of staying on the theme it started with, and light mode no longer flashes dark for a moment while the app opens.',
      'Light mode is properly readable. Colored rows were painted at full strength with dark text on top, so any of the darker swatches came out close to black on black, taking the drag handle, warnings and row dividers with it. Buttons, cards and dropdowns had no separation from the page behind them, and a room layout with nothing on it was invisible against its own canvas.',
      'The spreadsheet export now includes the room layout, on its own sheet after the setup. An imported setup with an unrecognized row color could also make Excel offer to repair the file.',
      'Linked stereo pairs are marked with a curly brace on an uncolored strip down the left, so it reads the same on every row color and matches what prints in the PDF.',
      'Long studio, setup, folder and preset names stay inside their cards, rows, menus and sidebars instead of running past the edge or being cut off mid-word, and hovering one shows it in full. A long "Exported to \u2026" path no longer pushes Setup settings, Layout Mode and Split View off the toolbar.',
      'A Layout Mode block label typed as a single long word now shrinks to fit its block instead of being clipped at full size.'
    ]
  },
  {
    version: '1.18.0',
    date: '2026-09-27',
    highlights: [
      "Layout Mode blocks can have their own text color: Auto, White, Black or any swatch, set from the block's Edit dialog. Items in the Layout Palette can carry a default text color that new blocks pick up when you drop them.",
      'Selected rows show their blue bar again. It went missing when the stereo pairing brace changed, and it now runs along the left edge of the window.',
      'Undo in Layout Mode now works after a pause. If you waited more than a second before pressing Cmd+Z, the first press did nothing and pressing again never got further, and the Undo button on the "Deleted blocks" message didn\u2019t bring the blocks back.',
      'Berklee mic names are now spelled the same way in every room, so one mic no longer shows up twice in lists that span studios \u2014 "VMA Tube" beside "VMA Tube Microphone", say, or "AT-4050" beside "AT4041". Channel presets and setup files saved with the old names still find the right mic.',
      'Studio 2 now lists four Schoeps CMC6 Mk4s, up from two.'
    ]
  },
  {
    version: '1.19.0',
    date: '2026-09-29',
    highlights: [
      'Type notes straight onto the Layout Mode floor plan. Drag "Text" or "Sticky note" from the new Notes section of the palette, right-click and choose "Add text here", or press Cmd+Shift+T, then just type. Double-click a note to edit it, and use the bar under it for size, bold, fill and text color. Notes print in the PDF and spreadsheet exports.',
      'Blocks and notes snap into line as you drag them: to the edges and centers of other blocks and to the middle of the room, with a guide showing what they lined up with. Rotating snaps to every 45\u00b0. Hold \u2318 while dragging to move freely, or turn snapping off with the new Snap checkbox. Pinching the trackpad now zooms smoothly and pauses at 100%.',
      'On a Mac with a Force Touch trackpad, you feel a light tap when something snaps into place, when a dragged row passes each slot, and when a pinch reaches 100% or the zoom limit. Turn it off in Settings \u2192 Accessibility.',
      'New Settings \u2192 Accessibility section, with an interface size setting and stronger borders. Every list you can drag to reorder now also works from the keyboard, rows and Layout Mode blocks can be selected from the keyboard, every control shows a focus ring, and dialogs keep focus inside them until closed. Block text picks black or white more readably on 13 more swatches, and a chosen text color that is hard to read on its block now shows a warning.',
      'Fixed stretching a Layout Mode block to the edge of the floor plan thinning it out, circles sliding sideways instead of widening, a corner handle switching to another corner, and extreme rotates or stretches pushing a block outside the plan.',
      'Fixed the Faculty Reserve factory reset blanking the mic on every sheet that used a faculty reserve mic, and the spreadsheet export putting black text on dark row colors, where it could barely be read.'
    ]
  },
  {
    version: '1.20.0',
    date: '2026-09-29',
    highlights: [
      'Draw on the Layout Mode floor plan with a drawing tablet, mouse or trackpad. Click Markup or press Cmd+Shift+M for a pen that responds to pressure, a highlighter, lines, arrows, circles and boxes, in five colors and three sizes. The eraser rubs out only what it passes over \u2014 pick it from the toolbar, flip your pen over, or hold down the right mouse button. Drag the toolbar anywhere by its handle, or switch it to a vertical strip. The eye button hides all markup, and markup prints in exports while it\u2019s shown. Each tool has a single-letter key you can change in Settings \u2192 Keybinds, where you can also give Snap and showing or hiding markup a shortcut of their own.',
      'Import a studio\u2019s gear from a spreadsheet. In the studio editor, choose "Import from a spreadsheet\u2026" and pick or drag in a CSV file, or paste cells straight from Excel, Numbers or Google Sheets. Match each column to what it holds, then review what\u2019s new, what adds to gear already listed and what gets skipped before anything is added. There\u2019s a template to download if you\u2019re starting from scratch.',
      'Room layouts uploaded as images are now sized to a Letter page. A small image used to print as a tiny floor plan with oversized blocks, and a phone photo came out poster-sized. Blocks on existing setups are moved and resized to match. The upload card also now lists which file types it accepts.',
      'Dragging an item from the Layout palette now shows the block itself under the cursor from the moment you pick it up, at the size it will land, snapping into line with the blocks around it before you let go.',
      'A room layout\u2019s "Imported" time now shows in your own time zone instead of UTC, and in Settings \u2192 Browse studios a click anywhere on a studio\u2019s row selects it, not just its checkbox.'
    ]
  },
  {
    version: '1.21.0',
    date: '2026-10-18',
    highlights: [
      'Change a setup\u2019s room layout at any time in Setup Settings \u203a Room Layout. You can upload a different file just for that setup, switch to a blank sheet, or go back to the studio\u2019s layout. Blocks, notes and markup stay where they are, and a pop-out window or Split View redraws straight away.',
      'Tie lines can now be labeled as well as numbered, so a patch bay\u2019s "PB1" fits. Linked stereo pairs count up from the label\u2019s number ("PB1" and "PB2"), and the duplicate warning ignores capitals and spaces.',
      'Source name can now be moved and hidden like any other column, in a setup\u2019s Columns menu and in Settings \u203a Columns. Exports follow its place, and it has its own chip in the export dialogs.',
      'The new user manual is a step-by-step guide to everything the app does, with screenshots. Open it from Help \u203a Setup Sheet Helper Manual. "Manage palette\u2026" in the Layout palette now opens Settings \u203a Layout Palette.'
    ]
  },
  {
    version: '1.22.0',
    date: '2026-10-31',
    highlights: [
      'New Patchbay Mode, next to Table and Layout in the editor\u2019s toolbar. Draw colored patch cables between the jacks on the studio\u2019s patchbay drawing. Cables snap onto the jacks, and hovering a cable shows where it goes. Berklee rooms come with their patchbay drawings (all but Studio A76), and you can upload one for your own studios.',
      'PDF and spreadsheet exports can include the patchbay: the drawing with your cables on it, and a list of every cable with where it starts, where it ends and its color.',
      'Studio files and online studios now bring the patchbay drawing along, and setup files bring their patch cables. In the studio editor you can replace or remove a patchbay drawing without losing any cables.'
    ]
  },
  {
    version: '1.22.1',
    date: '2026-11-06',
    highlights: [
      'Patch cables now ring each jack instead of covering it, so the jack\u2019s label stays readable, and each cable meets its ring on the side it comes from. To go back to the old look, pick Solid in the new Rings | Solid switch on the Patchbay toolbar. It applies to every cable, on screen and in exports.',
      'Patchbay drawings now stay sharp as you zoom in, even dense ones like Studio 3\u2019s.',
      'Setup files now bring the floor plan\u2019s blocks, notes and markup along, and a setup that uses a blank sheet stays blank when it\u2019s imported.',
      'Fixes: undo no longer steps back into the setup you had open before, text typed into a new row is no longer lost, and closing the window saves any edits that hadn\u2019t been saved yet.'
    ]
  },
  {
    version: '1.23.0',
    date: '2026-11-13',
    highlights: [
      'Starting a setup is easier to find. The new + New setup button on the home screen lists every studio you can start from, with a search box, your recent studios at the top and Quick setup at the bottom. The studio section is now called "Start a new setup: pick a studio", "+ New studio" is now "Add your own studio", and after pre-loading Berklee a short note shows where its studios are.',
      'Channel presets now keep stereo pairs linked. Picking a mic for one row of a pair also clears the "Preset expected" note on its partner. Presets saved before this update need saving again to remember their pairs.',
      'The cable list in PDF and spreadsheet exports now reads each cable from its higher end, whichever end you dragged from, so a cable from G2 up to A2 lists as A2 \u2192 G2, right after A1 \u2192 G1.',
      'Fixes: the editor\u2019s toolbar moves its buttons to a second row in narrow windows and Split View instead of cutting them off, tie lines and cue boxes keep exactly what you type (such as "01"), and an edit still being typed is included when you export. The app also runs on a newer, supported version of Electron with current security fixes.'
    ]
  },
  {
    version: '1.24.0',
    date: '2026-11-23',
    highlights: [
      'Setup sheets can now hold several bands. Open the new bands menu from the stack icon in the Table Mode toolbar (or press \u2318B) and add a band, either as a copy of another band or blank. Each band starts with a divider row for its name, start time and notes, and you can fold a band away when you\u2019re not working on it.',
      'Each band shows what changed from the band before it. A changed cell is tinted amber with its old value struck through underneath, a new row gets a + before its name, and the band\u2019s divider counts the changes. Click that count, or Changeover\u2026 in the band\u2019s \u22ef menu, for a list of what to re-patch, add and remove, and print it as a one-page PDF.',
      'PDF and spreadsheet exports print the bands one after another or start a new page (or sheet) for each band, and they can mark the changes between bands too.',
      'Typing a letter on a gear dropdown now opens it with a search for that letter, and the gear lists are sorted by model number (KM 84 before KM 184). The add-source row stays at the top of the sheet while you scroll. Stereo mics such as the Royer SF-24 now count as 2 in the Berklee inventories, Studio 1 now lists its Neve 1073 and 1084 preamps, and Studio 3\u2019s Neve 1084 counts as 2 channels. Fixes: setups made in the evening get that day\u2019s date instead of the next day\u2019s, multi-line notes keep their line breaks in the PDF, duplicating or dragging rows keeps stereo pairs together, and choosing Later on an update prompt stops it from coming back every two hours.'
    ]
  },
  {
    version: '1.24.1',
    date: '2026-11-28',
    highlights: [
      '\u2318L now steps through Table, Layout and Patchbay Mode in turn, instead of only switching between two of them. It skips Layout Mode when the room has no floor plan or the floor plan is in its own window.',
      'Gear dropdowns work fully from the keyboard: press \u2193 to open one, use the arrow keys to move through the list or your search results (including No Mic and Custom\u2026), and press Return to pick. Escape closes the dropdown and leaves you on it, and VoiceOver now reads each choice as you move.'
    ]
  },
  {
    version: '1.25.0',
    date: '2026-12-08',
    highlights: [
      'Notes can now be formatted. In a row’s Notes cell, ⌘B, ⌘I, ⌘U and ⌘⇧X make the selected text bold, italic, underlined or struck through. Session notes open in a larger editor with a toolbar for headings, lists, checklists, quotes, links and tables, markdown you paste in is formatted for you, and links open in your browser. PDF and spreadsheet exports print the formatting, and the spreadsheet puts session notes under the table instead of on their own sheet.',
      'Save session notes you use often as templates. The notes editor’s Templates menu inserts one at the cursor or saves your notes as a new one, and Settings › Note Templates lets you add, rename, edit and delete them.',
      'Settings now lists its sections in a sidebar, grouped under App, Setup Sheets, Gear, and Data & Help. Buttons, menus, dialogs, switches and the gear dropdowns also move with subtle animations. The new Motion setting in Settings › Accessibility follows your Mac’s Reduce Motion setting, or choose Reduced for fades only.',
      'A studio without a room layout now opens Layout Mode with the same card as a studio without a patchbay, with Upload room layout… and Use a blank sheet. ⌘L only steps through modes that have something in them, and does nothing when a studio has neither. Fixes: band headings are shaded in the spreadsheet export as in the PDF, and scrolling to the end of a sheet with several bands no longer leaves a blank strip at the bottom or scrolls the toolbar away.'
    ]
  },
  {
    version: '1.26.0',
    date: '2026-12-13',
    highlights: [
      'The Setup Editor has a new layout. A labeled rail down the left holds Home, Table, Layout and Patchbay, Split View, Shortcuts and Settings, and one bar across the top holds the setup’s name, date, engineer, artist, notes and a new Export menu (PDF, Spreadsheet, Save as Studio). To keep Table, Layout and Patchbay as tabs in a header instead, choose Header under Settings › General › Editor toolbar.',
      'Settings › Theme has six looks you can pick with one click (Default, Sunset, Ocean, Lavender, Forest and Rose), each with its own light and dark tint. Under Customize, set your own Accent color, Surface tint and Corners. Every window, the pop-out Layout window included, changes as you pick.',
      'Buttons are softer and rounder across the app, and cards on the home screen have a colored badge, so studios, gear lists and setups are easy to tell apart. Settings › Keybinds shows a Mac keyboard that highlights every key with a shortcut: click a modifier key to see only its combos, or point at a key to see what it does.',
      'Removing bands until only one is left turns the setup back into a normal session with no band divider. The band’s name, start time, notes and color are kept, and come back when you add a second band. Folders on the home screen are now the same size as the cards around them.'
    ]
  },
  {
    version: '1.27.0',
    date: '2026-12-14',
    highlights: [
      'Manage setups, Manage studios and Manage presets now open folders in columns from left to right, like the Finder. The last column shows what you picked: a setup’s session date, engineer and artist, or what deleting a studio also deletes, with buttons to move, delete and more. Move to… files items in a folder without dragging, and ⌘-click or ⇧-click picks several at once.',
      'Settings › Keybinds is now one table of every shortcut, grouped by category. Search by name, or press keys to find what a shortcut does, and show only the shortcuts you changed, the ones that clash, or the ones not set. Click a shortcut, or right-click its row, to change it; Esc cancels. The keyboard map opens from its own button, and clicking a key there finds its shortcut.',
      '⌘1, ⌘2 and ⌘3 jump straight to Table, Layout and Patchbay Mode, and ⌘L still steps through them. The Layout and Patchbay buttons are grayed out when the studio has no room layout or patchbay yet. The zoom and Markup controls now sit on a solid panel, so they stay readable over a zoomed-in floor plan.',
      'PDF exports now have zebra stripes unless you turn off Zebra striping in Settings › PDF Layout. Fix: in PDF notes, the space next to bold, italic, underlined or struck-through words is no longer lost.'
    ]
  }
]
