# Polyboard CAD/CAM Workbench Overhaul

This plan transforms the application into a full desktop-class **Polyboard-style CAD/CAM cabinetry studio**, built around a CAD menu bar and tool ribbon, a simultaneous **side-by-side 2D Elevation and 3D split viewport**, and true manufacturing intelligence. Cabinetmakers can click any individual panel or zone to edit edge banding, materials, joint priorities, and internal openings, switch entire construction and hardware fitting rules in one click using **Quick Design Manufacturing Methods**, and lay out complete rooms with walls, countertops, and fillers backed by live cut lists, nesting, boring maps, and CNC G-code.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Scope & Architecture Choices**
> - **Workspace Layout**: Simultaneous **Side-by-Side 2D Elevation & 3D Split View** inside the Design Studio, with one-click layout switching (`Split 2D+3D`, `2D Front/Side Focus`, `3D Focus`) and synchronized element selection.
> - **Full Polyboard Feature Set**:
>   1. **Construction Methods** — Panel join priorities (`Overpassing` vs. `Underpassing`), back mounting rules (`Nail-on`, `Grooved/Recessed`, `Rabbeted`), and plinth/toe-kick architecture (`Integrated Sides`, `Separate Plinth Box`, `Adjustable Legs`).
>   2. **Click-Any-Panel Edge Banding & Material Rules** — Select any individual carcass, door, drawer, shelf, upright, or back panel in 2D, 3D, or the tree to inspect and override its material, thickness, grain lock, 4-edge banding (`Top/Bottom/Left/Right` + PVC gauge), joint priority, and front/back recess insets.
>   3. **Interactive 2D Divider Splits & Exact Internal Sizing** — Drag horizontal shelves/rows and vertical uprights directly on the 2D Elevation canvas, type exact clear internal opening dimensions in millimeters, or insert ratio/equal/fixed splits right on the zone.
>   4. **Hardware Fitting Rules (Fitting Links)** — Define joint connector templates (`Minifix Cam-Lock + Dowel`, `Wood Dowel`, `Confirmat Screw`, `Lamello Cabineo`, `Pocket/None`) per structural link with automatic boring diameter, depth, edge inset, and pitch rules flowing into Drilling Maps and CNC exports.
>   5. **Quick Design Manufacturing Methods & Sub-Methods** — One-click bundled rulebooks and individual sub-methods (Carcass Priority, Materials Palette, Edge Banding Standard, Hardware Fittings, Hinge & Runner Spec) assignable to a single cabinet or the entire project.
>   6. **Room Mode with Walls, Countertops & Fillers** — Multi-wall architectural room layout (`Straight`, `L-Shape`, `U-Shape`, `Galley`, `Custom Wall Segments`) with automatic wall/cabinet collision snapping, parametric countertop slabs with appliance cutouts, corner/wall filler strips, and continuous toe-kick plinths.
> - **Desktop CAD Interface Shell**: Top **CAD Menu Bar** (`File`, `Edit`, `View`, `Modify`, `Methods`, `Manufacturing`, `Output`) + **Contextual Icon Ribbon** with **Docked Explorer** (Project / Catalog / Panels Tree), **Central Split Viewport**, and **Docked Contextual Properties Inspector**.

- **Open Choice — Backward-Compatible Construction Defaults**: Existing projects load with a default *"Standard Flush-Top Overlay"* Manufacturing Method matching current carcass math (`bodyThk`, `backThk`, `kickHeight`, `doorGap`, existing slide patterns) so all saved cabinets, cut lists, and automated regression checks keep exact numeric parity until a user switches panel priorities or enables Fitting Link hardware boring.
- **Open Choice — Interactive 2D Axis Mode Toggle**: Beside the live 3D pane, the 2D CAD pane defaults to **Front Elevation** (showing carcass lines, internal clear openings, shelf lines, door swings, drawer stacks, and panel priority corners) with a quick toggle pill at the canvas corner to inspect **Side Cross-Section** (showing back groove/recess depth, shelf setback, and front door overlay).

---

### 1. Overview & Core Concept

- **What It Does**: Replaces form-heavy cabinet editing with an authentic CAD workbench where physical panels, structural joints, internal compartments, hardware boring rules, and room surfaces behave like linked manufacturing objects rather than disconnected form fields.
- **Target Audience / Persona**: Custom kitchen fabricators, wardrobe makers, CNC router operators, and cabinet shops transitioning from or familiar with Polyboard who need instant visual editing combined with deterministic board-level manufacturing outputs.
- **Key Value**: Changes a cabinetmaker's workflow from editing abstract tables to direct CAD manipulation: drag a divider on the 2D elevation to resize drawers and shelves simultaneously, click any side panel in 3D or 2D to flip its edge banding or overpassing priority, or swap a whole kitchen from *"Nail-on Veneer Back + Confirmat"* to *"Grooved 16mm Back + Minifix Cam-Lock"* in one click.

---

### 2. User Experience & Visual Design

#### Key User Flows

1. **Desktop CAD Workbench Entry & Menu/Ribbon Shell**:
   - The top bar adopts a two-tier Polyboard-style desktop CAD header:
     - **CAD Menu Bar**: Compact single-row bar housing Brand Wordmark (`CNC Designer`), inline Project Name & Status selector, pull-down menus (`File`, `Edit`, `View`, `Cabinet`, `Methods`, `Manufacture`), and right-side Theme Switch (`Light / Dark`), Preflight Indicator, and Save action.
     - **Contextual CAD Tool Ribbon**: Clean single-line icon + label action strip directly below the menu bar providing instant access to **New / Quick Wizard**, **Undo / Redo**, **Add Horizontal Divider / Shelf**, **Add Vertical Upright**, **Split Zone (Ratio / Equal)**, **Quick Design Method Picker**, **Open Doors / Open Drawers / Explode**, **Viewport Split (`2D+3D`, `2D`, `3D`)**, and stage jumps (`Room Mode`, `Cut List`, `Nesting`, `Drilling Map`, `CNC Toolpath Sim`, `DXF`).
2. **Simultaneous Side-by-Side 2D Elevation & 3D Split Viewport**:
   - In Design Studio, the central workspace splits cleanly with a draggable horizontal sash (`50% / 50%` default, snap presets for `2D Only` / `Split` / `3D Only`):
     - **Left Pane — Live Interactive 2D CAD Elevation / Section Canvas**: Crisp technical drafting view rendering real carcass panel thicknesses (not just thin outlines), joint priority seams (showing visually whether Top/Bottom overpasses or underpasses Sides), recessed/grooved back depth in Side Cross-Section, clear internal millimeter callouts on every compartment, draggable horizontal/vertical divider handles with live numeric snap tooltips (`+1mm` / `+5mm` Shift-snap), and direct hover/click hitboxes for both **Internal Zones** and **Individual Panels** (`Left Side`, `Right Side`, `Top`, `Bottom`, `Back`, `Division`, `Shelf`, `Door`, `Drawer Front`).
     - **Right Pane — Synchronized 3D Viewport**: Updates instantaneously as dividers drag or panel properties change, highlights the currently clicked panel or zone in 3D with a crisp selection outline, supports dragging catalog presets directly in, and exposes floating minimal HUD controls for Doors, Drawers, Explode slider, and Camera Viewpoints (`Front`, `Iso`, `Side`, `Top`).
3. **Click-Any-Panel Inspector & Edge Banding Matrix**:
   - The docked right **Contextual Inspector** switches smoothly depending on what the user clicked (`Cabinet`, `Internal Zone`, or `Specific Panel`), while keeping a `Simple | Pro` disclosure toggle:
     - **When a Panel is Clicked**: Displays an interactive **4-Edge Banding Diagram** (clickable `Top`, `Bottom`, `Left`, `Right` edge toggles + thickness `0.4mm / 1.0mm / 2.0mm` and edge color swatch), **Panel Priority Toggle** (`Overpassing [P]` vs. `Underpassing [N]` on adjacent corners), **Recess / Overlap Offset** (front setback or inset depth in mm), **Material & Finish Override** (`Ply`, `Oak MDF`, `White MDF`, `Back`, or `Custom Swatch`), **Grain Direction Toggle** (`Vertical`, `Horizontal`, `Unlocked`), and **Hardware Links Applied** to that panel's joints.
     - **When an Internal Zone is Clicked**: Shows exact **Clear Internal Width × Height × Depth (mm)** inputs (editing internal clear size automatically recalculates adjacent zones or cabinet outer dimensions), quick **Split Horizontal / Vertical / Equalize / Ratio (`1:2:1`)**, and one-click front/interior assignment (`Open`, `2–5 Drawers`, `Double/Single/Glass/Sliding Door`, `Hidden Drawers`, `Hanging Rail`).
4. **Manufacturing Methods & Fitting Rules Workshop**:
   - Clicking **Methods** on the ribbon or opening **Quick Design Methods** lets users create, duplicate, and apply named rule presets composed of five modular sub-methods:
     - **Structure / Priority Sub-Method**: Corner priority (`Top/Bottom Overpass Sides` vs. `Sides Overpass Top/Bottom`), Back style (`Applied Back`, `Grooved Recessed Back` with groove depth & rear clearance, `Rabbeted Back`), and Plinth (`Notched Carcass Sides`, `Under-Carcass Plinth Box`, `Adjustable Levelling Legs`).
     - **Materials Sub-Method**: Default Carcass, Fronts, Back, Edge Tape, and Divider materials.
     - **Edge Banding Sub-Method**: Automatic banding rules (`All Visible Front Edges Only`, `Front + Top/Bottom Structural`, `Full 4-Side Moisture Seal`) with default tape thickness.
     - **Fitting Links Sub-Method**: Connector assignment per structural contact (`Top/Bottom ↔ Side`, `Vertical Division ↔ Top/Bottom`, `Fixed Shelf ↔ Upright`, `Back ↔ Carcass`), picking from `None`, `8×35 Wood Dowel`, `Minifix Cam-Lock + Dowel`, `Confirmat 7×50`, or `Cabineo 12`, complete with edge setback (`37mm`), spacing pitch (`32mm` system grid or rule-based count `2 / 3 / Auto by depth`), and bore diameter/depth.
5. **Project Room Mode (Walls, Countertops & Fillers)**:
   - Upgraded Room Layout unifies **2D Floor Plan**, **Wall Elevation**, and **3D Room Assembly**:
     - Define room wall runs (`Straight`, `L-Kitchen`, `U-Kitchen`, `Galley`, or custom segments with length, height, and thickness).
     - Drag cabinets onto walls with magnetic corner/neighbor snapping (`0mm` join or custom gap), rotate `90°`, insert **Filler / Scribe Strips** (`Left/Right Wall Filler` widths flowing straight into cut lists), toggle auto-generated **Continuous Countertop Slabs** (with automatic `30mm` front overhang, edge profile, and sink/cooktop cutout indicators), and generate a **Continuous Plinth / Kick Strip** across adjoining base runs.

#### Visual Identity & Theme

- **Aesthetic Direction**: Authentic industrial CAD drafting studio—high-clarity crisp architectural canvas for precision line drawings combined with clean, uncluttered docked tool panes. Preserves our newly established **Architectural Light Mode default** alongside the **Deep CAD Dark Mode** toggle in the header.
- **Color Palette & Mood (60-30-10 Rule)**:
  - **60% Neutral Canvas**: Crisp drafting paper (`#F8FAFC` Light / `#070B12` Dark) inside both 2D CAD viewports and 3D lighting background so wood textures, edge-banding lines, and dimension arrows read effortlessly.
  - **30% Structural Surfaces**: Subdued neutral slate toolbars, explorer tree, and inspector cards (`#FFFFFF` / `#F1F5F9` in Light Mode; `#0D1522` / `#131E30` in Dark Mode) bounded strictly by `1px` hairline dividers with single-level elevation.
  - **10% High-Intent CAD Accents**: Precision amber (`#D97706` Light / `#F5B33C` Dark) strictly for selected panel/zone outlines, active ribbon tool states, and primary CTAs; technical cobalt/cyan (`#0284C7` Light / `#38BDF8` Dark) for internal millimeter dimension lines, PVC edge-banding indicators, and glass/slider overlays; green (`#16A34A`) for verified ready states and crimson (`#DC2626`) for preflight/overlap conflicts.
- **Typography & Hierarchy**:
  - Preserves geometric sans (`Plus Jakarta Sans`) for CAD menu items, tree hierarchy, and inspector labels, paired strictly with `JetBrains Mono` (`tabular-nums`) for every dimension callout, clear opening measurement, panel cut size, and boring coordinate.
  - Strict zero-pill discipline: cabinet summaries, part counts, and dimension readouts appear as quiet monospace inline figures separated by `·` rather than pill badges.
- **Component Styling & Motion**:
  - No nested cards-within-cards: docked panes divide cleanly via hairline rules and clean generous spacing (`12px–16px` padding).
  - Real-time zero-lag feedback: dragging a 2D divider updates preview lines and live clear millimeter dimensions at `60fps` on pointer move, settling smoothly (`<= 150ms`) into the 3D scene and downstream cut lists without animation bloat.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Dual Side-by-Side Split View vs. Modal 2D Editor**:
  - *Chosen Approach*: Mount the interactive **2D CAD Elevation/Cross-Section** beside the **3D Viewport** inside the main studio with a draggable splitter and `2D+3D | 2D | 3D` view switcher.
  - *Why*: Matches Polyboard's exact mental model—users drag shelves/uprights or click joints in flat CAD projection while watching 3D panel priorities, recessed backs, and door openings respond immediately.
  - *Alternatives Considered*: Keeping the 2D schematic trapped as a small preview card inside the right inspector—rejected because dragging dividers and clicking thin panels/edges requires a full half-canvas interactive drafting surface.
- **Decision 2 — Parametric Panel Overrides & Fitting Rules Layered Over Existing Core**:
  - *Chosen Approach*: Store **Construction Method**, **Joint Priority**, **Panel Overrides (edge banding, recess, material)**, and **Fitting Link Rules** cleanly on `Cabinet` and `Settings`, evaluated dynamically inside the unified part generator.
  - *Why*: Preserves 100% compatibility with existing nesting algorithms, DXF layers (including `BANDING` and `DRILL`), Syntec/GRBL G-code post-processors, and all existing regression tests without duplicating part geometry logic.
  - *Alternatives Considered*: Creating a separate Polyboard-only geometry engine—rejected because cut lists, nesting, and CNC outputs would diverge from the 3D/2D model.
- **Decision 3 — Real Boring Outputs for Hardware Fittings**:
  - *Chosen Approach*: Hardware Fitting Links (`Minifix Cam-Lock`, `Dowels`, `Confirmat`, `Cabineo`) generate actual `Hole` records (face bore + edge/pilot indicator tagged by connector type) and BOM hardware quantities rather than cosmetic icons.
  - *Why*: Ensures true CNC shop utility—switching to Minifix automatically places `Ø15mm` cam pockets and `Ø8mm` dowel holes on the exact meeting faces dictated by Panel Priority, visible immediately in the Drilling Map and DXF output.
  - *Alternatives Considered*: Visual-only joint markers—rejected because shop fabricators expect real boring coordinates and accurate hardware counts.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

#### Architecture & Component Diagram

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                      DESKTOP CAD MENU BAR & TOOL RIBBON                       │
│  [Menu: File | Edit | View | Cabinet | Methods | Manufacture | Output]        │
│  [Ribbon: Quick Wizard | Split H/V | Equalize | Quick Method | Doors/Explode] │
└───────────────────────────────┬───────────────────────────────┬───────────────┘
                                │ Command Dispatch              │ Rule Preset
                                ▼                               ▼
┌─────────────────────┬─────────────────────────────────────────┬───────────────┐
│  DOCKED EXPLORER    │   DUAL CAD SPLIT VIEWPORT (Resizable)   │  CONTEXTUAL   │
│                     │  ┌─────────────────┬─────────────────┐  │   INSPECTOR   │
│  • Project Tree     │  │ 2D ELEVATION /  │  LIVE 3D SCENE  │  │               │
│    - Cabinets       │  │ SIDE SECTION    │  • Raycast Pick │  │ Selection:    │
│    - Zones          │  │ • Drag Dividers │    Zones/Panels │  │ • Cabinet     │
│    - Panels (L/R/T) │  │ • Click Panels  │  • Edge & Joint │  │ • Zone (Clear │
│  • Kitchen Catalog  │  │ • Clear mm Dims │    Highlights   │  │   W×H×D,Split)│
│  • Room Elements    │  └────────┬────────┴────────┬────────┘  │ • Panel (4x   │
└──────────┬──────────┴───────────┼─────────────────┼───────────┘   Edge Band,  │
           │                      │                 │               Priority,   │
           │   Bi-Directional Selection (`cab / zone / panelId`)   Material,   │
           └──────────────────────┴─────────────────┴─────────────▶ Inset)      │
                                  │                                 • Quick Method│
                                  ▼                               └───────┬───────┘
┌─────────────────────────────────────────────────────────────────────────┴─────┐
│        POLYBOARD PARAMETRIC ENGINE, CONSTRUCTION METHODS & ROOM SOLVER        │
│  • Method Resolver: Panel Priorities (`P/N`), Back Style, Plinth & Gaps       │
│  • Fitting Solver: Cam-Lock / Dowel / Confirmat / Cabineo Holes + BOM Hardware│
│  • Room Solver: Multi-Wall Layout, Auto Countertops, Fillers & Plinth Strips  │
└─────────────────────────────────┬─────────────────────────────────────────────┘
                                  │ Live Parts, Holes & Cutouts
                                  ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│      CUT LIST · NESTING WORKER · DRILLING MAP · CNC SIM · DXF & G-CODE        │
└───────────────────────────────────────────────────────────────────────────────┘
```

#### Data Model & State

- **Construction & Manufacturing Method Model**:
  - Defines named `ManufacturingMethod` presets stored in user settings (with built-in defaults such as *Euro Standard Cam-Lock*, *Shop Confirmat + Nail-On Back*, *Heavy Grooved Kitchen Carcass*):
    - `structure`: `topPriority` (`overpass` | `underpass`), `bottomPriority` (`overpass` | `underpass`), `backMode` (`applied` | `grooved` | `rabbeted`), `backGrooveDepth`, `backInsetFromRear`, `plinthMode` (`integrated-sides` | `separate-box` | `legs`).
    - `edgeRules`: automatic banding defaults per role (`carcassFrontOnly`, `allExposed`, `fullSealed`) and default tape gauge (`0.4`, `1.0`, `2.0`).
    - `fittings`: connector rule per link pair (`topSide`, `bottomSide`, `divisionJoin`, `fixedShelfJoin`, `backJoin`) specifying fitting type (`none`, `dowel`, `minifix`, `confirmat`, `cabineo`), edge distance, count/spacing rule, and drill depth/diameter.
    - `materials`: references to default carcass plywood, door MDF/glass, back material, and edge finish.
- **Cabinet & Per-Panel Overrides**:
  - Each `Cabinet` tracks an optional `methodId` plus `structureOverride` and `panelOverrides: Record<string, PanelOverride>` keyed by deterministic panel role IDs (e.g., `side-L`, `side-R`, `top`, `bottom`, `back`, `shelf-<id>`, `upright-<id>`, `door-<id>`, `drawer-front-<id>`).
  - `PanelOverride` supports selective overrides for `band` (`T/B/L/R`), `edgeThicknessMm`, `priority` (`overpass` | `underpass`), `frontInsetMm`, `rearInsetMm`, `matId` / finish, and `grainLock`.
- **Room & Architectural Elements State**:
  - `ProjectInfo` expands with a backward-compatible `room` configuration: ordered wall segments (`id`, `x1, y1, x2, y2`, `height`, `thickness`), wall-snapped filler strips (`id`, `x`, `width`, `height`, `depth`, `matId`), and parametric countertop definitions (`autoFromBase` or manual spans with `thickness`, `frontOverhang`, `backsplashH`, and automatic appliance cutouts linked to Sink/Cooktop units).
- **Transient CAD Studio Selection State**:
  - Unified selection model `{ cabinetId, viewTarget: "cabinet" | "zone" | "panel", boxIdx?, rowId?, colId?, panelKey? }` shared simultaneously across the Left Explorer, 2D Elevation/Section Canvas, 3D Viewport raycaster, and Right Contextual Inspector.

#### Interactive Component & State Mapping

- **CAD Menu Bar & Contextual Ribbon**: Dispatches centralized commands (undo/redo stack, divider insertion on selected zone, equalizing active column/row, applying a Manufacturing Method to selected or all cabinets, toggling Split/2D/3D viewport layouts, opening Quick Design Methods modal, jumping directly to Nesting/Drilling/G-code/Room views).
- **Interactive 2D CAD Elevation / Section Viewport**:
  - Renders true orthographic geometry computed directly from the resolved panel dimensions (including priority overlap widths/heights, groove slots, shelf thickness, door gap reveals, and hinge/rail overlays).
  - Interactive drag handles sit along internal row boundaries and column upright boundaries: dragging converts pixel delta cleanly into millimeter height/width updates clamped by adjacent minimum clear openings, committing cleanly into the cabinet undo history on pointer release.
  - Right-click context menu (or floating selection toolbar) on any hovered zone lets the user split vertically, split horizontally, add `N` equal shelves, insert a drawer stack, convert door type, or edit exact internal clear width/height directly.
  - Clicking directly on a panel perimeter (Side, Top, Bottom, Back, Shelf, Door) switches selection to `"panel"` mode, lighting up the panel in both 2D and 3D and opening the **Panel & Edge Properties** inspector.
- **Synchronized 3D Viewport Raycaster**: Maps clicked 3D meshes not only to `{ cabinetId, rowId, colId }` but also directly to deterministic `panelKey` tags (Left Side, Right Side, Top, Bottom, Back, Shelf, Upright, Door, Drawer Front), highlighting the selected board cleanly and synchronizing inspector focus.
- **Room Mode Editor**: Combines interactive 2D floor-plan wall drawing/presets, snap-to-wall/snap-to-neighbor cabinet positioning, one-click Filler insertion, and live 3D room rendering (walls, continuous countertops with sink/cooktop apertures, and unified plinth strips) while emitting Filler and Countertop/Plinth pieces into the BOM and Cut List as real cuttable parts.

#### Key Sequences & Integrations

- **Construction & Priority Resolution Pipeline**:
  1. Resolve active cabinet `ManufacturingMethod` (project default merged with optional cabinet `methodId` and `structureOverride`).
  2. Compute primary structural dimensions using panel priority (`Top/Bottom Overpass`: top & bottom run full `cab.width` while sides span `BH - topThk - bottomThk`; `Sides Overpass`: sides span full `BH` while top & bottom span `cab.width - 2*bodyThk`).
  3. Apply Back Mode offsets (`Grooved Back` expands back sheet into left/right/top/bottom dado grooves and emits real CNC groove toolpaths on carcass panels; `Applied Back` sits flush on rear edges) and Plinth/Leg construction.
  4. Apply per-panel overrides (`PanelOverride`) for custom edge banding (`T/B/L/R`), grain locks, front/back insets, and material IDs.
  5. Evaluate Fitting Link hardware rules at every contact seam—emitting exact face/edge `Hole` entries (`Minifix Ø15`, `Dowel Ø8`, `Confirmat Ø5`, `Cabineo`) for Drilling Maps, Preflight clearance checks, DXF layers, and CNC toolpath generation, plus hardware item counts in the BOM.
