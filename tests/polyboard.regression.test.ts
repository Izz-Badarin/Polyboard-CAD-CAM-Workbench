import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_SETTINGS, makeCabinet, mkColumn } from "../src/lib/defaults";
import { allPartsMerged, allProjectPartsMerged, generateCabinetParts } from "../src/lib/model";
import {
  DEFAULT_METHOD_ID,
  WORKSHOP_METHOD_ID,
  WORKSHOP_165_SNAPSHOT,
  applyMethodWorkshopSettings,
  applyRoomPreset,
  computeAutoCountertopRuns,
  defaultManufacturingMethods,
  extractMethodFromCabinet,
  extractMethodFromProjectJson,
  fittingHardwareBom,
  generateRoomParts,
  migrateManufacturingMethods,
  solveCarcassJoints,
} from "../src/lib/polyboard";
import { buildFromCatalogPreset, snapCabinetNextInRun } from "../src/lib/catalog";
import { clientQuoteHtml, labelsHtml, shopDrawingHtml } from "../src/lib/export";
import { generateToolpaths } from "../src/lib/toolpath";
import { buildDxf } from "../src/lib/dxf";
import type { Cabinet, ProjectInfo, Settings } from "../src/types";

const baseSettings: Settings = {
  ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  manufacturingMethods: defaultManufacturingMethods(),
  activeMethodId: DEFAULT_METHOD_ID,
};

// 1. Legacy compatibility with DEFAULT_METHOD_ID ("method-standard-flush")
{
  const cab = { ...makeCabinet("base", 600, 720, 560, "Std Base"), hasToeKick: true };
  const parts = generateCabinetParts(cab, baseSettings);
  const top = parts.find((p) => p.panelKey === "top");
  const sideL = parts.find((p) => p.panelKey === "side-L");
  const kickFront = parts.find((p) => p.panelKey === "kick-front");
  assert.ok(top && sideL && kickFront, "standard base with toe kick emits top, side-L, and toe kick front");
  assert.equal(top.w, 600 - 2 * baseSettings.bodyThk, "underpass top fits between side panels");
  assert.equal(sideL.h, 720 - baseSettings.kickHeight, "underpass side spans full carcass box height");
  assert.equal(
    parts.flatMap((p) => p.holes).filter((h) => h.kind === "fitting").length,
    0,
    "standard flush method emits zero fitting holes",
  );
  assert.equal(
    parts.flatMap((p) => p.grooves).filter((g) => g.kind === "back-groove").length,
    0,
    "applied back emits no back-groove channel",
  );
}

// 2. Overpass vs Underpass joint math + Grooved back + Confirmat/Cabineo fitting holes
{
  const kitchenSettings: Settings = {
    ...baseSettings,
    activeMethodId: "method-grooved-kitchen",
  };
  const cab = { ...makeCabinet("base", 800, 720, 560, "Overpass Kitchen Base"), hasToeKick: true };
  const BH = 720 - kitchenSettings.kickHeight;
  const method = kitchenSettings.manufacturingMethods.find((m) => m.id === "method-grooved-kitchen")!;
  const joint = solveCarcassJoints(cab, kitchenSettings, method, BH, kitchenSettings.mdfThk, kitchenSettings.backThk);
  assert.equal(joint.topOver, true);
  assert.equal(joint.bottomOver, true);
  assert.equal(joint.topW, 800, "overpass top spans full cabinet width");
  assert.equal(joint.bottomW, 800, "overpass bottom spans full cabinet width");
  assert.equal(joint.sideH, BH - 2 * kitchenSettings.bodyThk, "sides shrink by top + bottom thickness");
  assert.equal(joint.backMode, "grooved");

  const parts = generateCabinetParts(cab, kitchenSettings);
  const sideL = parts.find((p) => p.panelKey === "side-L")!;
  const sideR = parts.find((p) => p.panelKey === "side-R")!;
  const top = parts.find((p) => p.panelKey === "top")!;
  const bottom = parts.find((p) => p.panelKey === "bottom")!;
  const back = parts.find((p) => p.name === "Back")!;

  assert.equal(top.w, 800);
  assert.equal(bottom.w, 800);
  assert.equal(sideL.h, BH - 2 * kitchenSettings.bodyThk);
  assert.ok(sideL.grooves.some((g) => g.kind === "back-groove"), "side-L has back-groove channel");
  assert.ok(sideR.grooves.some((g) => g.kind === "back-groove"), "side-R has back-groove channel");
  assert.ok(top.grooves.some((g) => g.kind === "back-groove"), "top has back-groove channel");
  assert.ok(bottom.grooves.some((g) => g.kind === "back-groove"), "bottom has back-groove channel");

  const insideW = 800 - 2 * kitchenSettings.bodyThk;
  const minExpectedBack = Math.min(insideW + 2 * joint.grooveDepthMm - 1, BH - 2 * kitchenSettings.bodyThk + 2 * joint.grooveDepthMm - 1);
  assert.equal(Math.min(back.w, back.h), minExpectedBack, "grooved back stretches cleanly into the side/top/bottom grooves");

  const fittingHoles = parts.flatMap((p) => p.holes).filter((h) => h.kind === "fitting");
  assert.ok(fittingHoles.length > 0, "overpass confirmat/cabineo method produces CNC fitting bores");

  const hw = fittingHardwareBom([cab], kitchenSettings);
  assert.ok(hw.some((r) => r.item.includes("Confirmat") && r.qty > 0), "BOM counts Confirmat screws");
}

// 3. Minifix Cam-Lock + Dowel + Adjustable Plinth Legs + PanelOverride
{
  const euroSettings: Settings = {
    ...baseSettings,
    activeMethodId: "method-euro-minifix",
  };
  const cab = { ...makeCabinet("base", 600, 720, 560, "Euro Cam Base"), hasToeKick: true };
  cab.panelOverrides = {
    "side-L": {
      band: { top: true, bottom: true, left: true, right: true },
      edgeThicknessMm: 2,
      frontInsetMm: 10,
      rearInsetMm: 5,
      grainLock: false,
    },
  };
  const parts = generateCabinetParts(cab, euroSettings);
  const sideL = parts.find((p) => p.panelKey === "side-L")!;
  const sideR = parts.find((p) => p.panelKey === "side-R")!;
  assert.equal(sideL.edgeThicknessMm, 2, "PanelOverride custom edge gauge is applied");
  assert.deepEqual(sideL.band, { top: true, bottom: true, left: true, right: true }, "PanelOverride 4-edge banding wins");
  assert.equal(sideL.grain, false, "PanelOverride grainLock overrides default grain");
  assert.equal(sideL.w, sideR.w - 15, "PanelOverride frontInset (10) + rearInset (5) reduces side-L depth by 15mm");
  assert.ok(!parts.some((p) => p.panelKey === "kick-front"), "legs plinth mode omits plywood kick box parts");

  const hw = fittingHardwareBom([cab], euroSettings);
  assert.ok(hw.some((r) => r.item.includes("Minifix") && r.qty > 0), "Minifix cams are summed into BOM");
  assert.ok(hw.some((r) => r.item.includes("Wood Dowel") && r.qty > 0), "paired wood dowels are summed into BOM");
  assert.ok(hw.some((r) => r.item.includes("Adjustable Plinth Leg") && r.qty === 4), "4 plinth legs are added for <850mm base");
}

// 4. Method migration resilience
{
  const migrated = migrateManufacturingMethods(undefined);
  assert.ok(migrated.length >= 4 && migrated.some((m) => m.id === DEFAULT_METHOD_ID), "method migration populates defaults cleanly");
}

// 5. Room Mode: presets, countertops + sink/cooktop cutouts, fillers, plinth, and allProjectPartsMerged
{
  const room = applyRoomPreset("u-shape");
  assert.equal(room.walls.length, 3, "U-shape room preset creates 3 architectural walls");
  room.fillers.push({
    id: "f-1",
    label: "Left Scribe",
    x: 0,
    y: 0,
    z: 0,
    width: 60,
    height: 720,
    depth: 560,
    mat: "plywood",
  });
  const sink = { ...makeCabinet("sinkBase", 800, 720, 560, "Sink-01"), hasToeKick: true };
  sink.plan = { x: 60, z: 0 };
  const hob = makeCabinet("cooktopBase", 800, 720, 560, "Hob-01");
  hob.plan = { x: 860, z: 0 };
  const returnedCab = makeCabinet("base", 600, 720, 560, "Return-01");
  returnedCab.plan = { x: 1800, z: 400, rotDeg: 90 };

  const slabs = computeAutoCountertopRuns([sink, hob, returnedCab], room);
  assert.equal(slabs.length, 2, "adjacent base cabinets merge into one slab, separate Z/X run forms second slab");
  assert.equal(slabs[0]!.width, 1600, "merged sink + hob slab spans combined width");
  assert.equal(slabs[0]!.cutouts.length, 2, "sink and cooktop bases auto-generate countertop cutouts");

  const project: ProjectInfo = {
    name: "Kitchen Test",
    client: "",
    ref: "KT-01",
    notes: "",
    room,
  };
  const roomParts = generateRoomParts(project, [sink, hob], baseSettings);
  assert.ok(roomParts.some((p) => p.name === "Left Scribe"), "room filler emits cuttable panel");
  assert.ok(roomParts.some((p) => p.name.startsWith("Countertop Slab")), "countertop slab enters project parts");
  assert.ok(roomParts.some((p) => p.name.startsWith("Continuous Plinth Fascia")), "continuous plinth strip emits cuttable strip");

  const legacyCount = allPartsMerged([sink, hob], baseSettings).length;
  const mergedWithRoom = allProjectPartsMerged([sink, hob], baseSettings, project);
  assert.ok(mergedWithRoom.length > legacyCount, "allProjectPartsMerged includes cabinet parts plus room parts");
}

// 6. CAM Toolpath & DXF export check on fitting holes and back-grooves
{
  const euroSettings: Settings = {
    ...baseSettings,
    activeMethodId: "method-euro-minifix",
  };
  const cab = makeCabinet("base", 600, 720, 560, "CAM Test");
  const parts = generateCabinetParts(cab, euroSettings);
  const top = parts.find((p) => p.panelKey === "top")!;
  const tp = generateToolpaths(top, euroSettings.machineProfiles[0]);
  assert.ok(tp.some((op) => op.kind === "hole"), "fitting bores map to CAM drill ops");
  assert.ok(tp.some((op) => op.kind === "groove"), "back-groove maps to CAM groove op");
  const dxf = buildDxf([cab], euroSettings, "plywood", true);
  assert.ok(dxf.includes("FITTING_HOLES"), "DXF export puts fitting bores on FITTING_HOLES layer");
  assert.ok(dxf.includes("ENTITIES") && dxf.includes("ENDSEC"), "DXF export succeeds with fitting bores and back-grooves");
}

console.log("PASS polyboard: methods, overpass/underpass joints, grooved backs, panel overrides, fittings BOM, and room mode");

// 7. Workshop 16.5mm preset & Method capture/import from uploaded project JSON
{
  const wsMethod = baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID);
  assert.ok(wsMethod, "built-in Workshop 16.5mm White method exists");
  assert.equal(WORKSHOP_165_SNAPSHOT.bodyThk, 16.5);
  assert.equal(WORKSHOP_165_SNAPSHOT.dividerDeduct, 33);
  assert.equal(WORKSHOP_165_SNAPSHOT.shelfHoleCenter, 39);
  assert.equal(WORKSHOP_165_SNAPSHOT.shelfHoleSpacing, 32);
  assert.equal(WORKSHOP_165_SNAPSHOT.shelfHolesPerSide, 3);

  const jsonPath = resolve(process.cwd(), "public/assets/aistudio/1______a79645c5.json");
  const rawJson = readFileSync(jsonPath, "utf8");
  const imported = extractMethodFromProjectJson(rawJson, "Imported 16.5 White", 8);
  assert.ok(imported.method && !imported.error, "extractMethodFromProjectJson parses uploaded project JSON cleanly");
  assert.equal(imported.method!.workshopSettings?.bodyThk, 16.5);
  assert.equal(imported.method!.workshopSettings?.mdfThk, 19);
  assert.equal(imported.method!.workshopSettings?.backThk, 5);
  assert.equal(imported.method!.workshopSettings?.dividerDeduct, 33);
  assert.equal(imported.method!.workshopSettings?.plyName, "Polyboard WHITE");

  const wsSettings = applyMethodWorkshopSettings(baseSettings, imported.method!);
  assert.equal(wsSettings.bodyThk, 16.5);
  assert.equal(wsSettings.dividerDeduct, 33);
  assert.equal(wsSettings.shelfHoleCenter, 39);
  assert.equal(wsSettings.shelfHolesPerSide, 3);
}

// 8. Cabinet #9 Vertical Divider R1C1 opposite-face banding & exact Y-position matching Side panel L + short divider (<330mm) centering
{
  const jsonPath = resolve(process.cwd(), "public/assets/aistudio/1______a79645c5.json");
  const projectJson = JSON.parse(readFileSync(jsonPath, "utf8").replace(/^\uFEFF/, "")) as { settings: Settings; cabinets: Cabinet[] };
  const cab9 = projectJson.cabinets[8]!;
  assert.ok(cab9 && cab9.width === 750 && cab9.height === 1800, "Cabinet #9 loaded from uploaded JSON");

  const migratedSettings: Settings = {
    ...baseSettings,
    ...projectJson.settings,
    manufacturingMethods: migrateManufacturingMethods(projectJson.settings.manufacturingMethods),
    activeMethodId: WORKSHOP_METHOD_ID,
  };
  const parts = generateCabinetParts(cab9, migratedSettings);
  const sideL = parts.find((p) => p.name === "Side panel L")!;
  const div = parts.find((p) => p.name === "Vertical divider R1C1")!;
  assert.ok(sideL && div, "Cabinet #9 generates both Side panel L and Vertical divider R1C1");

  // Front edge orientation opposite Side panel L
  assert.equal(sideL.band.right, true, "Side panel L front edge is on RIGHT");
  assert.equal(div.band.left, true, "Vertical divider R1C1 front edge is on LEFT (opposite Side panel L)");
  assert.equal(!!div.band.right, false, "Vertical divider R1C1 rear edge is NOT front-banded");

  // Y positions match Side panel L after deducting bottom bodyThk (16.5mm = dividerDeduct / 2)
  const sideShelfYs = [...new Set(sideL.holes.filter((h) => h.kind === "shelf").map((h) => h.y))].sort((a, b) => a - b);
  const divShelfYs = [...new Set(div.holes.filter((h) => h.kind === "shelf").map((h) => h.y))].sort((a, b) => a - b);
  assert.equal(sideShelfYs.length, 4);
  assert.equal(divShelfYs.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(sideShelfYs[i]! - 16.5 - divShelfYs[i]!) < 0.25, `shelf ${i + 1} divider Y matches Side L in cabinet coords`);
  }
  assert.ok(Math.abs(divShelfYs[0]! - (div.h - divShelfYs[3]!)) < 0.25, "Vertical divider shelf grid has symmetric top & bottom margins");

  // Front-edge X distance matches Side panel L (sideL from right edge, divider from left edge)
  const sideLFromFront = sideL.w - Math.max(...sideL.holes.filter((h) => h.kind === "shelf").map((h) => h.x));
  const divFromFront = Math.min(...div.holes.filter((h) => h.kind === "shelf").map((h) => h.x));
  assert.ok(Math.abs(sideLFromFront - divFromFront) < 0.25, "Vertical divider shelf pin distance from front edge equals Side panel L");

  // Short vertical divider (<330mm height) with 1 shelf centers hole pattern vertically
  const shortSettings = applyMethodWorkshopSettings(baseSettings, baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID)!);
  const shortCab = makeCabinet("custom", 750, 340, 500, "Short Div Cab");
  shortCab.hasFronts = false;
  shortCab.hasBack = true;
  shortCab.rows = [
    {
      id: "r1",
      h: 340,
      columns: [
        mkColumn({ shelves: 1, w: 400 }),
        mkColumn({ shelves: 0, w: 200 }),
      ],
    },
  ];
  const shortParts = generateCabinetParts(shortCab, shortSettings);
  const shortDiv = shortParts.find((p) => p.name === "Vertical divider R1C1")!;
  assert.ok(shortDiv && shortDiv.h < 330, `short divider height ${shortDiv?.h} < 330mm`);
  const shortDivYs = shortDiv.holes.filter((h) => h.kind === "shelf").map((h) => h.y);
  const avgShortY = shortDivYs.reduce((a, b) => a + b, 0) / shortDivYs.length;
  assert.ok(Math.abs(avgShortY - shortDiv.h / 2) < 0.25, `short divider (<330mm) single shelf centers on h/2 (${shortDiv.h / 2}), got ${avgShortY}`);

  // Extract reusable method directly from Cabinet
  const extracted = extractMethodFromCabinet(cab9, migratedSettings, "Cab 9 Method");
  assert.equal(extracted.name, "Cab 9 Method");
  assert.equal(extracted.workshopSettings?.bodyThk, 16.5);
}

// 9. Khazana presets & flush snap-insert placement
{
  const alcove = buildFromCatalogPreset("wardrobe-split-shelf-alcove", {}, [], baseSettings)!;
  const hiddenTower = buildFromCatalogPreset("wardrobe-hidden-drawers-tower", {}, [alcove], baseSettings)!;
  const bookcase = buildFromCatalogPreset("tall-bookcase-display", {}, [alcove, hiddenTower], baseSettings)!;
  const media = buildFromCatalogPreset("media-floating-console", {}, [alcove, hiddenTower, bookcase], baseSettings)!;
  assert.ok(alcove && hiddenTower && bookcase && media, "all 4 Khazana presets build valid cabinets");
  assert.equal(alcove.rows[0]?.columns.length, 2, "Wardrobe Split Shelf + 200mm Alcove creates 2 columns");
  assert.equal(alcove.rows[0]?.columns[1]?.w, 200, "Second alcove column is 200mm wide");

  const cab1: Cabinet = { ...alcove, layout: { x: 0, y: 0 }, plan: { x: 0, z: 0 } };
  const snapFlush = snapCabinetNextInRun(hiddenTower, [cab1], true);
  assert.equal(snapFlush.layoutX, cab1.width, "flush snap places next cabinet at exact right edge without gap");
  assert.equal(snapFlush.planX, cab1.width);
  const snapGap = snapCabinetNextInRun(hiddenTower, [cab1], false);
  assert.equal(snapGap.layoutX, cab1.width + 4, "non-flush snap keeps legacy 4mm gap");
}

// 10. Upgraded labels (offline matrix SVG + FRONT datum), Shop Drawing HTML & Client Quote HTML
{
  const wsSettings = applyMethodWorkshopSettings(baseSettings, baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID)!);
  const cab = buildFromCatalogPreset("wardrobe-split-shelf-alcove", {}, [], wsSettings)!;
  const lbl = labelsHtml([cab], wsSettings);
  assert.ok(lbl.includes('shape-rendering="crispEdges"'), "labelsHtml embeds deterministic offline SVG matrix barcode");
  assert.ok(lbl.includes("FRONT: LEFT (opp Side L)"), "labelsHtml flags Vertical divider opposite-Side-L front datum");

  const shop = shopDrawingHtml([cab], wsSettings, { name: "Villa Test", client: "Client A", ref: "V-1", notes: "" });
  assert.ok(shop.includes("Shop Drawing"), "shopDrawingHtml emits shop drawing sheet");
  assert.ok(shop.includes("Vertical divider R1C1"), "shopDrawingHtml boring table includes Vertical divider R1C1");

  const quote = clientQuoteHtml([cab], wsSettings, {
    project: {
      name: "Quote Test",
      client: "Client B",
      ref: "Q-9",
      notes: "",
      bomCurrency: "USD",
      bomUnitCosts: {
        "Materials::Polyboard WHITE (2440×1220)::sheets": 100,
      },
    },
    markupPct: 25,
    deliveryFee: 50,
    installFee: 150,
    quoteNotes: "Valid for 14 days",
  });
  assert.ok(quote.includes("Client Cabinetry Quote"), "clientQuoteHtml emits commercial client proposal");
  assert.ok(quote.includes("Valid for 14 days"), "clientQuoteHtml embeds quote notes");
  assert.ok(quote.includes("Fabrication & Margin (25%)"), "clientQuoteHtml displays configured markup percentage");
}

console.log("PASS polyboard: workshop 16.5mm method, cab #9 divider alignment/centering, Khazana presets, shop drawing & client quote");

