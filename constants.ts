
import { Printer, PlanType, FilamentMaterialKey } from './types';

export const HEAT_UP_TIME_HOURS = 0.25; // 15 minutes

export const DEFAULT_PRINTERS: Printer[] = [
  { id: 'ender3pro', brand: 'Creality', model: 'Ender 3 Pro', powerWatts: 200, buildVolumeX: 220, buildVolumeY: 220, buildVolumeZ: 250, maxSpeed: 100, wearCostPerHour: 2 },
  { id: 'prusai3mk3s+', brand: 'Prusa', model: 'i3 MK3S+', powerWatts: 120, buildVolumeX: 250, buildVolumeY: 210, buildVolumeZ: 210, maxSpeed: 200, wearCostPerHour: 3 },
  { id: 'artilleryswx1', brand: 'Artillery', model: 'Sidewinder X1', powerWatts: 300, buildVolumeX: 300, buildVolumeY: 300, buildVolumeZ: 400, maxSpeed: 150, wearCostPerHour: 2.5 },
  { id: 'anycubici3megas', brand: 'Anycubic', model: 'i3 Mega S', powerWatts: 180, buildVolumeX: 210, buildVolumeY: 210, buildVolumeZ: 205, maxSpeed: 80, wearCostPerHour: 1.8 },
  { id: 'crealitycr10s', brand: 'Creality', model: 'CR-10S', powerWatts: 350, buildVolumeX: 300, buildVolumeY: 300, buildVolumeZ: 400, maxSpeed: 100, wearCostPerHour: 2.8 },
];

// New constants for filament properties
export const FILAMENT_DIAMETERS = [
  { value: 1.75, label: '1.75 mm' },
  { value: 2.85, label: '2.85 mm' },
];

export const FILAMENT_MATERIAL_DATA: Record<FilamentMaterialKey, { name: string; density: number }> = {
  PLA: { name: 'PLA', density: 1.24 },
  PETG: { name: 'PETG', density: 1.27 },
  ABS: { name: 'ABS', density: 1.04 },
  TPU: { name: 'TPU', density: 1.22 },
  ASA: { name: 'ASA', density: 1.07 },
  NYLON: { name: 'Nylon', density: 1.14 },
  PC: { name: 'PC (Policarbonato)', density: 1.20 },
  HIPS: { name: 'HIPS', density: 1.03 },
  PP: { name: 'PP (Polipropileno)', density: 0.90 },
  PEEK: { name: 'PEEK', density: 1.26 },
  TRITAN: { name: 'Tritan', density: 1.18 },
  CARBONFIBER: { name: 'Fibra de Carbono', density: 1.30 },
};

// DEFAULT_FILAMENTS array is less central now for calculation,
// but might be used for profile defaults or if detailed product selection returns.
// For now, calculator page relies on direct material/diameter/price input.
// export const DEFAULT_FILAMENTS: Filament[] = [ ... ]; // Potentially remove or simplify

export const DEFAULT_LAYER_HEIGHT_MM = 0.2;
export const DEFAULT_INFILL_PERCENTAGE = 20;
export const DEFAULT_PRINT_SPEED_MM_S = 50;
export const DEFAULT_ENERGY_TARIFF_KWH = 0.65;
export const DEFAULT_FAILURE_RATE_PERCENTAGE = 5;
export const DEFAULT_PROFIT_MARGIN_PERCENTAGE = 20;
export const DEFAULT_TAXES_PERCENTAGE = 0;
export const DEFAULT_FILAMENT_PRICE_PER_KG = 90.00; // Default for the new price input

export const PLAN_LIMITS = {
  [PlanType.VISITOR]: { calculations: 3, projects: 0 },
  [PlanType.FREE]: { calculations: 10, projects: 10 },
  [PlanType.PREMIUM]: { calculations: Infinity, projects: Infinity },
};

export const GEMINI_MODEL_TEXT = 'gemini-2.5-flash-preview-04-17';

// Default User Profile Values
export const DEFAULT_USER_SETTINGS = {
  defaultPrinterId: DEFAULT_PRINTERS[0]?.id,
  defaultFilamentMaterialKey: 'PLA' as FilamentMaterialKey,
  defaultFilamentDiameterMm: 1.75,
  defaultFilamentPricePerKg: DEFAULT_FILAMENT_PRICE_PER_KG,
};
