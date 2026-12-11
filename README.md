# 🪚 CNC Cabinet Designer Pro

**Professional cabinet design software for CNC workshops — 100% offline.**

Design cabinets visually, get instant cut lists, automatic sheet **nesting**,
drilling patterns, hardware BOM and **DXF export** — all running locally in
your browser. No internet, no cloud, no accounts: wood textures are generated
procedurally, projects autosave to your browser, and every export is produced
on your machine.

---

## ✨ Features

| Area | What you get |
|---|---|
| 🧱 **Cabinet editor** | Base / wall / tall / corner / L / C cabinets, rows ↔ columns split to any depth, drawers, doors (single / double / sliding, overlay / inset), cover panels, adjustable shelves |
| 🧊 **3D view** | Real-time Three.js preview with procedural wood textures, doors, drawers and hardware |
| 📐 **2D views** | Front elevation and top-down plan views |
| 🏠 **3D room planner** | Enter room dimensions, drag/drop, position, rotate and edit cabinets; overlap-safe placement, colorful visual-only finishes, and confirmed all-or-nothing auto-arrange |
| ✂️ **Cut list** | Automatic part list with dimensions, material, thickness and edge banding |
| 📦 **Nesting** | Sheet optimization (runs in a Web Worker), respecting grain and rotation locks, packing from the selected origin-side clearance instead of centering parts, preserving a reserved clamp-hole edge, preferring layouts with large reusable rectangular offcuts, exporting an offcut inventory CSV, showing grain direction, checking fit and cutter clearance, and searching across cabinets to locate and highlight parts |
| 🎯 **Drilling** | Drill operations for hinges (Ø35 cup holes), drawer slides and fittings; editable panel cutouts, collision preflight, toolpath preview and selected-panel Syntec ATC `.TXT` export using the ATC TDB tool slots |
| 🧰 **CNC Sim** | Nest the current project, cut in printed piece-number order when available, choose a start node for every part, optionally preview verified Ø10mm clamp holes, reposition parts without overlap, and backplot toolpaths. Syntec uses manual vacuum and does not emit M8/M9. Export checked `.TXT` sheets individually or as a ZIP. |
| 💾 **DXF export** | Export parts as DXF files, including panel openings on a dedicated `CUTOUTS` layer |
| 🔩 **BOM / Hardware** | Bill of materials with editable project-specific unit prices, order-quantity extended costs, currency-aware subtotals and priced CSV/HTML/full-report exports |
| 📕 **Shop reports** | Full multi-page customer report (cover, 3D shot, dimensioned elevation, cut list, nesting, approval line) + **exploded per-cabinet report** — exploded view, open-door view, drilling map, panel size table and hardware for every cabinet, printable A4 |
| ⚙️ **Settings** | Sheet sizes, materials, editable CNC tool type/diameter and process settings, offline ArtCAM 2018 TDB import, and shop defaults |

| 📁 **Projects** | Autosave to browser storage, portable full-project files (Save/Open), user backup/restore, share links and production preflight checks |

The built-in Syntec profile matches the supplied ArtCAM `ATC TOOLS` group: T3 is a 12.7mm end mill, T4 is 4mm, T5 is 5mm, and T6/T9/T11/T12 retain their ball-nose, roundover, V-bit, and hand-cutter shapes. Cabinet machining maps T4 to profiles and part features and T5 to grooves; the 12.7mm T3 is not used to clear a 5.7mm groove. Special-shaped cutters are listed but disabled because the 2D toolpath simulator does not model their geometry. TDB import works offline and retains grouped tools, slots, descriptions, shapes, stepover, spindle, feed, and plunge values. The supplied TDB does not provide a verified maximum step-down or machine rapid rate, so those must be configured and verified along with physical tool assignments before export. Optional Ø10mm clamp holes stay disabled until a matching enabled drill is explicitly configured and verified.

Feed/plunge rates are shown in mm/sec in Settings and converted to mm/min under `G94`. The CNC preview uses the midpoint of the profile edge nearest the part bottom as its default start; users can select another node on any piece. Syntec follows numeric piece order where present and disables rapid optimization to preserve that sequence. Vacuum is manual, so Syntec output omits `M8/M9`. Home X/Y and park Z are editable; park height is checked against stock thickness. The post remains provisional: verify it against the exact controller/post, then backplot and air-run each file before cutting.

### Planning a room

Open **Layout → Room Planner**, enter the room width, depth and ceiling height in
millimeters, and choose **Apply room**. Drag a cabinet from the Catalog into the
room; select a cabinet to set its X/Z position, rotate it, or open it in the
cabinet editor. Placement warnings identify overlaps and cabinets outside the
room. Choose a visual finish without changing manufacturing material IDs.
**Auto arrange** asks for confirmation before moving cabinets and applies its
layout only if every cabinet fits without overlap; otherwise it reports the
unplaced items and leaves the existing layout unchanged.

## 🚀 Quick start

### One click (Windows)

Double-click **`start-offline.bat`** — it installs dependencies on first run,
builds the app, and opens it in your default browser. After the first build it
works **fully offline, forever**.

### Manual

```sh
npm install
npm run build
```

Then open **`dist/index.html`** — or copy the whole `dist/` folder anywhere
(USB stick, shop PC) and double-click `index.html`. It is a single
self-contained file: no server, no internet required.

### Development

```sh
npm run dev        # local dev server with hot reload (http://localhost:5173)
npm run build      # production single-file build → dist/
npm run preview    # preview the production build
npm test           # geometry, nesting reference, toolpath fixtures, cutouts, drawer, and preflight regressions
npx tsc --noEmit   # strict TypeScript check
```

## 🛠️ Tech stack

- **React 19** + **TypeScript** (strict mode)
- **Vite 7** with [`vite-plugin-singlefile`](https://github.com/richardtallent/vite-plugin-singlefile) — the whole app bundles into one portable `index.html`
- **Three.js** — 3D viewer with procedurally generated wood textures
- **Tailwind CSS 4** — styling
- **Web Worker** — background nesting optimization
- Zero runtime network calls: no CDNs, no web fonts, no analytics

## 📂 Project structure

```
src/
├── App.tsx              # main app shell & tab routing
├── tabs/                # Project, Edit, 3D, 2D, Plan, Cut List,
│                        # Nesting, Drilling, DXF, BOM, Settings
├── components/          # 3D canvas, layer toggles, UI primitives
├── lib/                 # data model, nesting engine + worker,
│                        # DXF writer, export/share utilities
├── three/               # Three.js scene setup
└── types.ts             # domain types (cabinets, doors, drawers…)
tests/                   # geometry smoke tests
public/                  # icon, web manifest, service worker
dist/                    # built single-file app (portable)
```

## 📝 Notes

- **Why can't I open `index.html` in the project root?**
  That is the *source* entry file — it needs the dev server or a build.
  If opened from disk it shows a launcher button pointing to `dist/index.html`.
- **Where are my projects saved?** In your browser's local storage
  (autosaved). Use **File → Save / Open** for portable project files you can
  move between machines or browsers.
- For detailed offline setup instructions see [`README-OFFLINE.md`](README-OFFLINE.md).
- The Nesting and CNC Sim tabs each include a cabinet/part finder that jumps to the matching sheet and highlights or focuses the part. The CNC Sim preview stretches the sheet's horizontal display axis by 2.5× for visibility only; model dimensions, placements, machine coordinates, and G-code are unchanged.
- CNC Sim uses white part boundaries, orange profiles, red holes/slots/clamp holes, and green dashed rapid moves through the air. The translucent green cutter sweep remains available, and the **Full sheet** view provides fit/zoom, play/pause, line-by-line stepping, and progress controls.
- CNC exports need physical verification; simulation is not certified CAM or full machine-kinematics simulation. Check tool numbers, offsets, workholding, safe/park heights, and clearances, then backplot and air-run while supervising the machine.
- Toolpath fixture tests check known geometric offsets and clearances. The Drilling preview can record comparisons against trusted CAM/job measurements for the exact part geometry and active profile; those user measurements are project data and are not supplied by the built-in fixtures.

## 📄 License

Private project — © Izz Badarin. All rights reserved.
