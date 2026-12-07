// Preset lists and safe resolution for the Sheet Optimizer's material and
// thickness dropdowns.
//
// A stored string that is unmistakably a preset is shown as that preset;
// anything else is kept exactly as it was typed and shown as Custom — no
// material is renamed, rounded or recategorised. Shared by the Tools page and
// the Add/Edit Production Item dialog, since both use the same Stock form.

export const MATERIAL_PRESETS = ["Melamine", "MDF", "White Oak", "Walnut", "Alder", "Beech"];
export const THICKNESS_PRESETS = ["3/4", "5/8", "1/2", "1/4", "1/8"];
export const CUSTOM_OPTION = "__custom__";

// Engine values (kept in step with nest.js).
export const GRAIN_NONE = "none";
export const GRAIN_LOCKED = "locked";

// Grain-free sheet goods: 90° rotation allowed, grain always off.
export const GRAIN_NONE_PRESETS = ["Melamine", "MDF"];
// Solid woods: safest default is grain locked to the sheet length.
export const GRAIN_LOCKED_PRESETS = ["White Oak", "Walnut", "Alder", "Beech"];

const textOf = (value) => String(value ?? "");
const fold = (value) => textOf(value).trim().toLowerCase();

export function matchMaterialPreset(value) {
  const key = fold(value);
  if (!key) return null;
  return MATERIAL_PRESETS.find((preset) => preset.toLowerCase() === key) || null;
}

// "3/4", '3/4"', "3/4 in" and "3/4 inches" are unmistakably the 3/4 preset.
// Anything else (0.75, 18mm, "3/4 plus veneer") stays Custom, unchanged.
function foldThickness(value) {
  return fold(value)
    .replace(/\s*(?:"|”|″|inches|inch|in)\.?$/, "")
    .trim();
}

export function matchThicknessPreset(value) {
  const key = foldThickness(value);
  if (!key) return null;
  return THICKNESS_PRESETS.find((preset) => preset === key) || null;
}

/** Dropdown value for a stored material: a preset, Custom, or nothing set. */
export function materialSelectValue(value) {
  if (!fold(value)) return "";
  return matchMaterialPreset(value) || CUSTOM_OPTION;
}

/** Dropdown value for a stored thickness: a preset, Custom, or nothing set. */
export function thicknessSelectValue(value) {
  if (!fold(value)) return "";
  return matchThicknessPreset(value) || CUSTOM_OPTION;
}

/**
 * Grain to apply when a material is chosen: Melamine/MDF force "No grain",
 * the solid woods default to grain locked. Custom or unset materials return
 * null so the current grain is left alone.
 */
export function grainForMaterial(value) {
  const preset = matchMaterialPreset(value);
  if (!preset) return null;
  if (GRAIN_NONE_PRESETS.includes(preset)) return GRAIN_NONE;
  if (GRAIN_LOCKED_PRESETS.includes(preset)) return GRAIN_LOCKED;
  return null;
}

/** True when the material is a grain-free preset, so the grain control is fixed. */
export function isGrainFixedMaterial(value) {
  const preset = matchMaterialPreset(value);
  return !!preset && GRAIN_NONE_PRESETS.includes(preset);
}

/** Settings with the material's grain rule applied (used on load and on change). */
export function applyMaterialDefaults(settings = {}) {
  const grain = grainForMaterial(settings.material);
  if (!grain || settings.grain === grain) return settings;
  return { ...settings, grain };
}