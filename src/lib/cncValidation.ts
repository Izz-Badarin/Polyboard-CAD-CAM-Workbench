import type {
  CncController,
  CncOperationSpec,
  CncWorkflowMode,
  MachineToolProfile,
  Part,
} from "../types";
import type { Sheet } from "./nesting";
import { partCanonicalKey } from "./camEngine";

export type ValidationSeverity = "error" | "warning" | "info";

export interface CncValidationIssue {
  id: string;
  code: string;
  severity: ValidationSeverity;
  title: string;
  message: string;
  affectedPartKey?: string;
  affectedPartName?: string;
  affectedOperationId?: string;
  stepTarget: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface CncValidationReport {
  issues: CncValidationIssue[];
  errors: CncValidationIssue[];
  warnings: CncValidationIssue[];
  infos: CncValidationIssue[];
  canExport: boolean;
  verifiedAtIso: string;
}

export interface CncValidationInput {
  mode: CncWorkflowMode;
  profile: MachineToolProfile | undefined;
  controller: CncController;
  parts: Part[];
  selectedPartKeys: Set<string>;
  operationsByPart: Map<string, CncOperationSpec[]>;
  activeSheet: Sheet | null;
  unplacedCount: number;
  safeZ: number;
  machineHomeX?: number;
  machineHomeY?: number;
  machineParkZ?: number;
  spindleRpmOverride?: number;
  sheetGcodeIssues?: string[];
  hasGeneratedToolpaths: boolean;
  hasSimulated: boolean;
}

export function runCncValidation(input: CncValidationInput): CncValidationReport {
  const issues: CncValidationIssue[] = [];
  const {
    mode,
    profile,
    controller,
    parts,
    selectedPartKeys,
    operationsByPart,
    activeSheet,
    unplacedCount,
    safeZ,
    machineHomeX,
    machineHomeY,
    machineParkZ,
    spindleRpmOverride,
    sheetGcodeIssues = [],
    hasGeneratedToolpaths,
    hasSimulated,
  } = input;

  const activeParts = parts.filter((p) => !p.reference && (selectedPartKeys.size === 0 || selectedPartKeys.has(partCanonicalKey(p))));

  // 1. Selected Parts checks
  if (!activeParts.length) {
    issues.push({
      id: "no-parts-selected",
      code: "PARTS_EMPTY",
      severity: "error",
      title: "No machinable parts selected",
      message: "Select at least one cabinet part in Step 1 before generating toolpaths or exporting CNC code.",
      stepTarget: 1,
    });
  }

  // 2. Machine & Controller checks
  if (!profile) {
    issues.push({
      id: "no-machine-profile",
      code: "MACHINE_MISSING",
      severity: "error",
      title: "No CNC machine configured",
      message: "Select or configure a CNC machine profile in Step 2.",
      stepTarget: 2,
    });
  } else {
    const workX = profile.workAreaX ?? 2440;
    const workY = profile.workAreaY ?? 1220;
    const workZ = profile.workAreaZ ?? 160;
    const maxRpm = profile.maxSpindleRpm ?? 24000;

    if (profile.rapidRate <= 0) {
      issues.push({
        id: "machine-rapid-unset",
        code: "MACHINE_RAPID_UNSET",
        severity: "error",
        title: "Machine rapid rate is unset",
        message: `${profile.name} rapid feed rate is 0 mm/min. Open Machine Settings to set a valid rapid rate before exporting.`,
        stepTarget: 2,
      });
    }

    const effRpm = spindleRpmOverride ?? profile.spindleSpeed;
    if (!Number.isFinite(effRpm) || effRpm <= 0) {
      issues.push({
        id: "spindle-rpm-invalid",
        code: "SPINDLE_RPM_ZERO",
        severity: "error",
        title: "Spindle RPM must be greater than zero",
        message: "Configure a valid spindle speed in RPM before exporting.",
        stepTarget: 2,
      });
    } else if (effRpm > maxRpm) {
      issues.push({
        id: "spindle-rpm-exceeds-max",
        code: "SPINDLE_RPM_LIMIT",
        severity: "error",
        title: "Spindle RPM exceeds machine limit",
        message: `Commanded ${effRpm} RPM exceeds ${profile.name} maximum spindle limit of ${maxRpm} RPM.`,
        stepTarget: 2,
      });
    }

    if ((controller === "syntec-atc" || controller === "artcam-atc")) {
      const homeX = machineHomeX ?? profile.homeX ?? 0;
      const homeY = machineHomeY ?? profile.homeY ?? 3060;
      const parkZ = machineParkZ ?? profile.parkZ ?? 100;
      if (!Number.isFinite(homeX) || !Number.isFinite(homeY)) {
        issues.push({
          id: "syntec-home-invalid",
          code: "SYNTEC_HOME_INVALID",
          severity: "error",
          title: "Invalid Syntec park X/Y coordinates",
          message: "Configure finite Machine Home X and Y coordinates in Machine Setup.",
          stepTarget: 2,
        });
      }
      const stockThk = activeSheet?.thickness ?? activeParts[0]?.thickness ?? 18;
      if (!Number.isFinite(parkZ) || parkZ <= stockThk) {
        issues.push({
          id: "syntec-park-z-low",
          code: "SYNTEC_PARK_Z_LOW",
          severity: "error",
          title: "Park Z does not clear stock",
          message: `Bottom-referenced Syntec Park Z (${parkZ}mm) must be higher than material thickness (${stockThk}mm).`,
          stepTarget: 2,
        });
      }
    }

    if (mode === "nesting" && activeSheet) {
      if (activeSheet.sheetW > workX + 0.5 || activeSheet.sheetH > workY + 0.5) {
        issues.push({
          id: "sheet-exceeds-bed",
          code: "WORK_AREA_EXCEEDED",
          severity: "error",
          title: "Sheet exceeds machine working envelope",
          message: `Sheet ${activeSheet.sheetW}×${activeSheet.sheetH}mm exceeds ${profile.name} working area (${workX}×${workY}mm).`,
          stepTarget: 2,
        });
      }
      if (safeZ <= activeSheet.thickness && (controller === "syntec-atc" || controller === "artcam-atc")) {
        issues.push({
          id: "safe-z-too-low-sheet",
          code: "SAFE_Z_COLLISION",
          severity: "error",
          title: "Safe Z clearance is below top of stock",
          message: `Bottom-referenced controller (${controller}) requires Safe Z (${safeZ}mm) > sheet thickness (${activeSheet.thickness}mm).`,
          stepTarget: 3,
        });
      }
      if (safeZ > workZ) {
        issues.push({
          id: "safe-z-exceeds-z-travel",
          code: "Z_TRAVEL_EXCEEDED",
          severity: "error",
          title: "Safe Z exceeds machine Z travel",
          message: `Safe Z (${safeZ}mm) exceeds ${profile.name} maximum Z travel (${workZ}mm).`,
          stepTarget: 2,
        });
      }
    }

    if (unplacedCount > 0 && mode === "nesting") {
      issues.push({
        id: "unplaced-nested-parts",
        code: "NESTING_UNPLACED",
        severity: "error",
        title: `${unplacedCount} board${unplacedCount === 1 ? "" : "s"} could not fit on sheets`,
        message: "Increase max sheets, unlock constrained parts, or adjust sheet size so every selected part is nested.",
        stepTarget: 1,
      });
    }

    const enabledToolNumbers = new Set<number>();

    // 3. Per-part & per-operation tool, depth, reach, drill-unit & geometry checks
    for (const part of activeParts) {
      const pKey = partCanonicalKey(part);
      const ops = operationsByPart.get(pKey) ?? [];

      if (part.w > workX + 0.5 || part.h > workY + 0.5) {
        const fitsRotated = !part.grain && part.h <= workX + 0.5 && part.w <= workY + 0.5;
        if (!fitsRotated) {
          issues.push({
            id: `part-oversize-${pKey}`,
            code: "PART_EXCEEDS_BED",
            severity: "error",
            title: `${part.name} exceeds machine bed`,
            message: `${part.name} (${part.w}×${part.h}mm) does not fit inside ${workX}×${workY}mm working area.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            stepTarget: 2,
          });
        }
      }

      if (ops.some((o) => o.outdated)) {
        issues.push({
          id: `part-outdated-${pKey}`,
          code: "GEOMETRY_OUTDATED",
          severity: "warning",
          title: `${part.name} dimensions changed since last setup`,
          message: `Cabinet or panel geometry changed after manual CNC overrides on ${part.name}. Review and regenerate toolpaths in Step 4.`,
          affectedPartKey: pKey,
          affectedPartName: part.name,
          stepTarget: 4,
        });
      }

      if (mode === "point-to-point") {
        if (safeZ > workZ) {
          issues.push({
            id: `safe-z-ptp-${pKey}`,
            code: "Z_TRAVEL_EXCEEDED",
            severity: "error",
            title: "Safe Z exceeds machine Z travel",
            message: `Safe Z (${safeZ}mm) exceeds ${profile.name} maximum Z travel (${workZ}mm).`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            stepTarget: 2,
          });
        }
      }

      for (const op of ops) {
        if (!op.enabled) continue;
        enabledToolNumbers.add(op.toolNumber);
        const tool = profile.tools.find((t) => t.toolNumber === op.toolNumber);

        // Edge boring vs Extension Drill Unit check
        if (op.type === "drill-edge") {
          const drillUnit = profile.extensionDrillUnit;
          if (!drillUnit?.enabled || !drillUnit.horizontalSpindles.some((s) => s.enabled)) {
            issues.push({
              id: `edge-drill-unsupported-${op.id}`,
              code: "EDGE_DRILL_UNSUPPORTED",
              severity: "error",
              title: `Horizontal edge boring unsupported on ${profile.name}`,
              message: `${part.name} → ${op.label} requires an enabled Extension Drill Set Unit with horizontal spindles. Switch to the 12-Tool ATC + Extension Drill Unit machine or disable edge boring.`,
              affectedPartKey: pKey,
              affectedPartName: part.name,
              affectedOperationId: op.id,
              stepTarget: 2,
            });
          }
        }

        if (!op.drillSpindleId) {
          if (!tool || !tool.enabled) {
            issues.push({
              id: `tool-disabled-${op.id}`,
              code: "TOOL_NOT_ENABLED",
              severity: "error",
              title: `Tool T${op.toolNumber} is disabled or missing`,
              message: `${part.name} → ${op.label} assigns T${op.toolNumber}, which is not enabled in the active Tool Library.`,
              affectedPartKey: pKey,
              affectedPartName: part.name,
              affectedOperationId: op.id,
              stepTarget: 3,
            });
          } else {
            if (!Number.isFinite(tool.diameter) || tool.diameter <= 0) {
              issues.push({
                id: `tool-dia-zero-${op.id}`,
                code: "TOOL_DIAMETER_INVALID",
                severity: "error",
                title: `Tool T${op.toolNumber} has invalid diameter`,
                message: `Configure a positive diameter for T${tool.toolNumber} (${tool.name}).`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3,
              });
            }
            if (!Number.isFinite(op.stepDown) || op.stepDown <= 0) {
              issues.push({
                id: `stepdown-zero-${op.id}`,
                code: "STEPDOWN_INVALID",
                severity: "error",
                title: `Invalid step-down on ${op.label}`,
                message: `Set step-down > 0 mm for T${op.toolNumber} on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3,
              });
            }
            if (tool.cuttingLength && op.depth > tool.cuttingLength + 0.5) {
              issues.push({
                id: `tool-reach-${op.id}`,
                code: "TOOL_CUTTING_LENGTH",
                severity: "error",
                title: `Cut depth exceeds tool flute length`,
                message: `${op.label} depth (${op.depth.toFixed(1)}mm) exceeds T${tool.toolNumber} cutting length (${tool.cuttingLength}mm).`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3,
              });
            }
            if (op.type === "groove" && tool.diameter > (op.grooveWidth ?? op.diameter) + 0.1) {
              issues.push({
                id: `groove-tool-too-wide-${op.id}`,
                code: "TOOL_TOO_LARGE",
                severity: "error",
                title: `Cutter wider than groove width`,
                message: `T${tool.toolNumber} (Ø${tool.diameter}mm) is wider than groove width (${op.grooveWidth ?? op.diameter}mm) on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3,
              });
            }
            if (tool.compatibleMaterials?.length && !tool.compatibleMaterials.includes(part.material)) {
              issues.push({
                id: `tool-mat-mismatch-${op.id}`,
                code: "MATERIAL_INCOMPATIBLE",
                severity: "warning",
                title: `Tool material compatibility warning`,
                message: `T${tool.toolNumber} (${tool.name}) is not marked compatible with ${part.material.toUpperCase()} on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3,
              });
            }
          }
        }

        // Excessive cutting depth vs panel thickness
        if (op.type !== "drill-edge" && op.depth > part.thickness + 1.5) {
          issues.push({
            id: `depth-excessive-${op.id}`,
            code: "DEPTH_EXCEEDS_STOCK",
            severity: "error",
            title: `Excessive cutting depth on ${part.name}`,
            message: `${op.label} cutting depth (${op.depth.toFixed(1)}mm) exceeds panel thickness (${part.thickness}mm) by more than 1.5mm spoilboard tolerance.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3,
          });
        } else if (op.type !== "drill-edge" && op.type !== "profile" && op.type !== "cutout" && op.type !== "drill-through" && op.depth >= part.thickness) {
          issues.push({
            id: `blind-breakthrough-${op.id}`,
            code: "BLIND_OP_BREAKTHROUGH",
            severity: "warning",
            title: `Blind operation reaches full panel thickness`,
            message: `${op.label} depth (${op.depth.toFixed(1)}mm) will cut completely through ${part.thickness}mm ${part.name}.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3,
          });
        }

        if (op.type !== "drill-edge" && op.stepDown > op.diameter * 2.5 && op.diameter > 0) {
          issues.push({
            id: `aggressive-stepdown-${op.id}`,
            code: "AGGRESSIVE_STEPDOWN",
            severity: "warning",
            title: `Aggressive step-down ratio`,
            message: `${op.label} step-down (${op.stepDown}mm) exceeds 2.5× cutter diameter (Ø${op.diameter}mm). Consider smaller passes.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3,
          });
        }
      }
    }

    // 3b. Syntec E60 truth-labeling checks (multi-tool ATC & unverified physical parameters)
    if (controller === "syntec-atc" || controller === "artcam-atc") {
      if (enabledToolNumbers.size > 1) {
        const list = Array.from(enabledToolNumbers).sort((a, b) => a - b).map((n) => `T${n}`).join(" → ");
        issues.push({
          id: "syntec-multitool-unverified",
          code: "SYNTEC_MULTITOOL_UNVERIFIED",
          severity: "warning",
          title: `Multi-tool ATC sequence (${list}) is configured but unverified on K4 hardware`,
          message: "Real machine file K4.TXT exercised single-tool T4 only. The TOOLCHANGE block (G0 Z / M5 / G49 / T / G43 H / G0 home / M3) comes from PostP config; dry-run above spoilboard before running unattended.",
          stepTarget: 2,
        });
      }
      if (profile.verificationMap) {
        const unverifiedKeys = Object.entries(profile.verificationMap)
          .filter(([, level]) => level === "unverified")
          .map(([key]) => key);
        if (unverifiedKeys.length > 0) {
          issues.push({
            id: "syntec-specs-unverified",
            code: "SYNTEC_SPECS_UNVERIFIED",
            severity: "info",
            title: `${unverifiedKeys.length} physical Syntec E60 spec${unverifiedKeys.length === 1 ? "" : "s"} unverified`,
            message: `Parameters marked unverified (${unverifiedKeys.join(", ")}) should be confirmed against your Syntec E60 controller & table in Machine Setup Wizard.`,
            stepTarget: 2,
          });
        }
      }
    }
  }

  // 4. Existing sheet G-code issues (clamps, drawer slide interference, missing tool rates, etc.)
  sheetGcodeIssues.forEach((msg, i) => {
    issues.push({
      id: `sheet-gcode-issue-${i}`,
      code: "POST_CHECK",
      severity: "error",
      title: "Toolpath / Post-Processor Safety Blocker",
      message: msg,
      stepTarget: 5,
    });
  });

  // 5. Helpful status/info notes
  if (!hasGeneratedToolpaths && activeParts.length > 0) {
    issues.push({
      id: "info-generate-pending",
      code: "TOOLPATHS_PENDING",
      severity: "info",
      title: "Toolpath generation pending",
      message: "Proceed to Step 4 to generate and inspect multi-pass toolpaths.",
      stepTarget: 4,
    });
  } else if (!hasSimulated && activeParts.length > 0) {
    issues.push({
      id: "info-sim-unrun",
      code: "SIMULATION_PENDING",
      severity: "info",
      title: "Simulation preview not yet played",
      message: "Run Step 5 simulation to visually inspect cut sequence, rapid heights, and boring operations before exporting.",
      stepTarget: 5,
    });
  }

  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");
  const infos = issues.filter((i) => i.severity === "info");

  return {
    issues,
    errors,
    warnings,
    infos,
    canExport: errors.length === 0 && activeParts.length > 0,
    verifiedAtIso: new Date().toISOString(),
  };
}
