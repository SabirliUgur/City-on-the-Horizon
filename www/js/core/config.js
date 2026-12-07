export const APP_VERSION = "0.2.01.0";
export const GITHUB_REPO = "SabirliUgur/City-on-the-Horizon";

export const GRID_W = 36;
export const GRID_H = 36;
export const HALF_W = GRID_W * 0.5;
export const HALF_H = GRID_H * 0.5;
export const TILE_W = 64;

export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 2.4;
export const MIN_PITCH = 0.30;
export const MAX_PITCH = 0.88;
export const DEFAULT_PITCH = 0.50;
export const PIPE_COVERAGE_RADIUS = 3;
export const BASE_ISO_ANGLE = Math.PI * 0.25;

export const T = {
  EMPTY: 0, GRASS: 1, WATER: 2, SAND: 3, TREE: 4,
  ROAD_LOCAL: 10, ROAD_AVENUE: 11, ROUNDABOUT: 12, HIGHWAY_EXIT: 13,
  ROAD_ONEWAY: 14, ROAD_TREE_LOCAL: 15, ROAD_TREE_AVENUE: 16,
  ZONE_R: 20, ZONE_C: 21, ZONE_I: 22,
  BUILDING_R: 30, BUILDING_C: 31, BUILDING_I: 32,
  POWER_WIND: 40, POWER_COAL: 41,
  WATER_PUMP: 42, SEWAGE_PLANT: 43,
  BUS_STOP: 50, PARK: 51, SCHOOL: 52
};

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, name: 'Şimal (↑)' },
  { dx: 1, dy: -1, bit: 2, name: 'Şimal-Şərq (↗)' },
  { dx: 1, dy: 0, bit: 4, name: 'Şərq (→)' },
  { dx: 1, dy: 1, bit: 8, name: 'Cənub-Şərq (↘)' },
  { dx: 0, dy: 1, bit: 16, name: 'Cənub (↓)' },
  { dx: -1, dy: 1, bit: 32, name: 'Cənub-Qərb (↙)' },
  { dx: -1, dy: 0, bit: 64, name: 'Qərb (←)' },
  { dx: -1, dy: -1, bit: 128, name: 'Şimal-Qərb (↖)' }
];

export const TOOLS = {
  roads: [
    { id: 'road_local', name: 'Məhəllə', icon: '🛣️', cost: 50, tile: T.ROAD_LOCAL, desc: '2 zolaqlı ikitərəfli məhəllə yolu' },
    { id: 'road_oneway', name: 'Biristiqamət', icon: '➡️', cost: 70, tile: T.ROAD_ONEWAY, desc: 'Təkistiqamətli yol (sürüşdür və ya kliklə döndər)' },
    { id: 'road_tree_local', name: 'Ağaclı Yol', icon: '🌳', cost: 90, tile: T.ROAD_TREE_LOCAL, desc: 'Ağaclı və səkilərlə əhatəli 2 zolaqlı yol' },
    { id: 'road_avenue', name: 'Prospekt', icon: '🛤️', cost: 150, tile: T.ROAD_AVENUE, desc: '4 zolaqlı geniş prospekt' },
    { id: 'road_tree_avenue', name: 'Ağaclı Prosp.', icon: '🌴', cost: 220, tile: T.ROAD_TREE_AVENUE, desc: 'Orta yaşıl zolaqlı və ağaclı 4 zolaqlı prospekt' },
    { id: 'roundabout', name: 'Dairə', icon: '⭕', cost: 400, tile: T.ROUNDABOUT, desc: 'İki yolun kəsişməsinə klikləyərək təkistiqamətli dairə yaradın' }
  ],
  zones: [
    { id: 'zone_r', name: 'Yaşayış', icon: '🏘️', cost: 10, tile: T.ZONE_R, desc: 'Yaşayış zonası (R)' },
    { id: 'zone_c', name: 'Ticarət', icon: '🏬', cost: 10, tile: T.ZONE_C, desc: 'Ticarət zonası (C)' },
    { id: 'zone_i', name: 'Sənaye', icon: '🏭', cost: 10, tile: T.ZONE_I, desc: 'Sənaye zonası (I)' }
  ],
  services: [
    { id: 'power_wind', name: 'Külək', icon: '🌬️', cost: 1500, tile: T.POWER_WIND, desc: 'Təmiz enerji (25 MW)' },
    { id: 'power_coal', name: 'Termik', icon: '🔥', cost: 3000, tile: T.POWER_COAL, desc: 'Güclü enerji (80 MW), çirkləndirir' },
    { id: 'cable', name: 'Kabel', icon: '🔌', cost: 15, underground: 'cable', desc: 'Yeraltı elektrik kabeli xətti' },
    { id: 'water_pump', name: 'Su nasosu', icon: '💧', cost: 800, tile: T.WATER_PUMP, desc: 'Təmiz su təchizatı (120 m³)' },
    { id: 'sewage_plant', name: 'Kanalizasiya', icon: '🚽', cost: 900, tile: T.SEWAGE_PLANT, desc: 'Çirkab suların təmizlənməsi (120 m³)' },
    { id: 'pipe', name: 'Boru', icon: '🚰', cost: 20, underground: 'pipe', desc: 'Yeraltı su və kanalizasiya borusu (3 xana radius)' },
    { id: 'bus_stop', name: 'Avtobus', icon: '🚌', cost: 300, tile: T.BUS_STOP, desc: 'Yol üzərində dayanacaq (trafiki azaldır)' }
  ],
  civic: [
    { id: 'park', name: 'Park', icon: '🌳', cost: 200, tile: T.PARK, radius: 4, desc: 'Məmnuniyyət ↑, çirklənmə ↓' },
    { id: 'school', name: 'Məktəb', icon: '🏫', cost: 1200, tile: T.SCHOOL, radius: 7, desc: 'Təhsil səviyyəsini artırır' }
  ],
  tools: [
    { id: 'bulldoze', name: 'Söküntü', icon: '🚜', cost: 20, action: false, desc: 'Bina, yol və ya yeraltı xətti sök' },
    { id: 'query', name: 'Sorğu', icon: '🔍', cost: 0, action: false, desc: 'Xana və kommunikasiya məlumatı' },
    { id: 'overlay_traffic', name: 'Trafik', icon: '🚦', cost: 0, action: true, desc: 'Yol sıxlığı xəritəsi' },
    { id: 'overlay_pollution', name: 'Çirklənmə', icon: '☣️', cost: 0, action: true, desc: 'Hava çirklənməsi xəritəsi' },
    { id: 'overlay_landvalue', name: 'Torpaq', icon: '💎', cost: 0, action: true, desc: 'Torpaq dəyəri xəritəsi' },
    { id: 'tax', name: 'Vergi', icon: '💵', cost: 0, action: true, desc: 'Vergi dərəcəsini tənzimlə' }
  ],
  save: [
    { id: 'save_export', name: 'İxrac', icon: '📤', cost: 0, action: true, desc: 'Şəhəri JSON kimi ixrac et' },
    { id: 'save_import', name: 'İdxal', icon: '📥', cost: 0, action: true, desc: 'JSON yaddaşını yüklə' },
    { id: 'save_reset', name: 'Sıfırla', icon: '🗑️', cost: 0, action: true, desc: 'Yeni şəhər başlat' }
  ]
};