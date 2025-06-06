
export enum PlanType {
  VISITOR = 'Visitante',
  FREE = 'Gratuito',
  PREMIUM = 'Premium',
}

export interface UserProfile {
  uid: string; // Firebase User ID
  plan: PlanType;
  creditsRemaining: number;
  name: string; 
  email: string; 
  defaultPrinterId?: string;
  // New default filament properties
  defaultFilamentMaterialKey?: FilamentMaterialKey;
  defaultFilamentDiameterMm?: number;
  defaultFilamentPricePerKg?: number;
}

export interface Printer {
  id: string;
  brand: string;
  model: string;
  powerWatts: number; // W
  buildVolumeX: number; // mm
  buildVolumeY: number; // mm
  buildVolumeZ: number; // mm
  maxSpeed: number; // mm/s
  wearCostPerHour: number; // R$/hour
  customName?: string;
}

// Defined by FILAMENT_MATERIAL_DATA keys in constants.ts
export type FilamentMaterialKey = 
  | 'PLA' 
  | 'PETG' 
  | 'ABS' 
  | 'TPU' 
  | 'ASA' 
  | 'NYLON' 
  | 'PC' 
  | 'HIPS' 
  | 'PP' 
  | 'PEEK'
  | 'TRITAN'
  | 'CARBONFIBER';

// This interface might be phased out or used differently if DEFAULT_FILAMENTS is fully replaced
export interface Filament {
  id: string;
  // type: FilamentMaterialType; // Replaced by direct key/density usage
  brand: string;
  name: string;
  pricePerKg: number; // R$ - This might become a default or an example
  density: number; // g/cm³ - This will be superseded by FILAMENT_MATERIAL_DATA
  extrusionTemp: number; // °C
  bedTemp: number; // °C
  difficulty: number; // 1-5
  customPrice?: number;
}

export interface SlicerData {
  objectVolumeCm3?: number;
  layerHeightMm?: number;
  infillPercentage?: number;
  printSpeedMmPerS?: number;
  useSupports?: boolean;
  estimatedPrintTimeHours?: number; 
  filamentUsedGrams?: number; 
  filamentLengthUsedMeters?: number; // Added this missing property
}


export interface CalculationInput {
  objectVolumeCm3: number; 
  
  // Filament properties are now direct inputs
  filamentMaterialKey: FilamentMaterialKey;
  filamentDensityGcm3: number; // Derived from materialKey
  filamentDiameterMm: number; // New: 1.75 or 2.85
  filamentPricePerKg: number; // New: Manual input for price

  printer: Printer; 
  layerHeightMm: number; 
  infillPercentage: number; 
  printSpeedMmPerS: number; 
  useSupports: boolean; 
  
  energyTariffKwh: number;
  failureRatePercentage: number;
  profitMarginPercentage: number;
  taxesPercentage: number; 

  slicerEstimatedPrintTimeHours?: number; 
  slicerFilamentUsedGrams?: number;
}

export interface CalculationOutput {
  filamentWeightG: number;
  materialCost: number;
  printTimeHours: number;
  energyCost: number;
  wearCost: number;
  taxCost: number; 
  baseCost: number; 
  costBeforeProfit: number; 
  failureCost: number;
  totalCost: number; 
  suggestedPrice: number;
  recommendations?: string[];
}

export interface Project {
  id:string; // Firestore document ID
  userId: string; // Firebase user ID of the owner
  name: string;
  createdAt: string; // ISO string
  slicerScreenshotFileName?: string; 
  input: CalculationInput;
  output: CalculationOutput;
  slicerData?: SlicerData; 
}

export enum CalculationType {
  SLICER_SCREENSHOT = 'slicer_screenshot',
}

export interface StlApiResponse {
  success: boolean;
  data?: StlAnalysisData; 
  error?: string;
}

export interface StlAnalysisData {
  volume_cm3: number;
  surface_area_cm2: number;
  dimensions: {
    x: number;
    y: number;
    z: number;
  };
  bounding_box: { 
    min: [number, number, number];
    max: [number, number, number];
  };
  triangles_count: number;
  is_manifold: boolean;
  processing_time?: number;
}