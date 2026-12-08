export const APP_VERSION = "0.2.06.0";
export const GITHUB_REPO = "SabirliUgur/City-on-the-Horizon";

export const WORLD_SIZE = 1440;
export const HALF_WORLD = WORLD_SIZE * 0.5;
export const UNIT_SCALE = 1.6;
export const WORLD_MARGIN = 36;

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.6;
export const MIN_PITCH = 0.30;
export const MAX_PITCH = 0.88;
export const DEFAULT_PITCH = 0.50;
export const BASE_ISO_ANGLE = Math.PI * 0.25;

export const PIPE_COVERAGE_RADIUS = 135;
export const SNAP_NODE_DIST = 28;
export const SNAP_SEG_DIST = 20;
export const ROUNDABOUT_RADIUS = 34;

export const MILESTONES = [
  { name: '🌱 Kiçik Qəsəbə', pop: 0, reward: 0, unlocks: [] },
  { name: '🏘️ Böyüyən Şəhər', pop: 100, reward: 15000, unlocks: ['hospital', 'fire_station'] },
  { name: '🏙️ İnkişaf Etmiş Şəhər', pop: 300, reward: 35000, unlocks: ['police_station', 'solar_plant'] },
  { name: '🌆 Meqapolis', pop: 750, reward: 75000, unlocks: [] }
];

export const ROAD_SPECS = {
  road_local:       { name: 'Məhəllə yolu', width: 22, costPerUnit: 1.4, lanes: 2, trees: false, oneWay: false, cap: 0.08, speedLimit: 55 },
  road_oneway:      { name: 'Biristiqamətli yol', width: 20, costPerUnit: 1.8, lanes: 2, trees: false, oneWay: true, cap: 0.055, speedLimit: 65 },
  road_tree_local:  { name: 'Ağaclı məhəllə yolu', width: 32, costPerUnit: 2.3, lanes: 2, trees: true, oneWay: false, cap: 0.08, speedLimit: 52 },
  road_avenue:      { name: 'Prospekt', width: 34, costPerUnit: 3.6, lanes: 4, trees: false, oneWay: false, cap: 0.045, speedLimit: 80 },
  road_tree_avenue: { name: 'Ağaclı prospekt', width: 44, costPerUnit: 5.2, lanes: 4, trees: true, oneWay: false, cap: 0.045, speedLimit: 75 },
  highway:          { name: 'Xarici Magistral', width: 38, costPerUnit: 0, lanes: 4, trees: false, oneWay: false, cap: 0.035, speedLimit: 95 }
};

export const BUILDING_SPECS = {
  power_wind:     { name: 'Külək turbini (25 MW)', w: 26, d: 26, h: 24, cost: 1500, radius: 0, powerCap: 25 },
  power_coal:     { name: 'İstilik stansiyası (80 MW)', w: 46, d: 42, h: 24, cost: 3000, radius: 180, powerCap: 80 },
  solar_plant:    { name: 'Günəş elektrik stansiyası (110 MW)', w: 48, d: 44, h: 12, cost: 4200, radius: 0, powerCap: 110, unlockPop: 300 },
  water_pump:     { name: 'Su nasosu (120 m³)', w: 32, d: 30, h: 13, cost: 800, radius: 0, waterCap: 120 },
  sewage_plant:   { name: 'Kanalizasiya təmizləyici (120 m³)', w: 38, d: 34, h: 14, cost: 900, radius: 140, sewageCap: 120 },
  bus_stop:       { name: 'Avtobus dayanacağı', w: 18, d: 12, h: 10, cost: 300, radius: 160 },
  park:           { name: 'Şəhər parkı', w: 44, d: 44, h: 4, cost: 200, radius: 160 },
  school:         { name: 'Orta məktəb', w: 46, d: 38, h: 20, cost: 1200, radius: 260 },
  hospital:       { name: 'Mərkəzi Xəstəxana', w: 50, d: 42, h: 26, cost: 1800, radius: 280, unlockPop: 100 },
  fire_station:   { name: 'Yanğınsöndürmə İdarəsi', w: 42, d: 36, h: 18, cost: 1400, radius: 260, unlockPop: 100 },
  police_station: { name: 'Polis İdarəsi', w: 42, d: 36, h: 19, cost: 1500, radius: 260, unlockPop: 300 }
};

export const TOOLS = {
  roads: [
    { id: 'road_local', name: 'Məhəllə', icon: '🛣️', cost: 55, roadType: 'road_local', desc: '2 zolaqlı sərbəst məhəllə yolu' },
    { id: 'road_oneway', name: 'Biristiqamət', icon: '➡️', cost: 70, roadType: 'road_oneway', desc: 'Çəkilən istiqamətdə təkistiqamətli yol' },
    { id: 'road_tree_local', name: 'Ağaclı Yol', icon: '🌳', cost: 90, roadType: 'road_tree_local', desc: 'Yaşıl səkilər və ağaclarla əhatəli yol' },
    { id: 'road_avenue', name: 'Prospekt', icon: '🛤️', cost: 145, roadType: 'road_avenue', desc: '4 zolaqlı geniş prospekt' },
    { id: 'road_tree_avenue', name: 'Ağaclı Prosp.', icon: '🌴', cost: 210, roadType: 'road_tree_avenue', desc: 'Ağaclı 4 zolaqlı prospekt' },
    { id: 'roundabout', name: 'Dairə', icon: '⭕', cost: 400, special: 'roundabout', desc: 'Kəsişmə düyününə klikləyərək təkistiqamətli dairə yaradın' }
  ],
  zones: [
    { id: 'zone_r', name: 'Yaşayış', icon: '🏘️', cost: 15, zoneType: 'R', desc: 'Yol kənarında yaşayış parsellərini rəngləyin' },
    { id: 'zone_c', name: 'Ticarət', icon: '🏬', cost: 15, zoneType: 'C', desc: 'Yol kənarında ticarət parsellərini rəngləyin' },
    { id: 'zone_i', name: 'Sənaye', icon: '🏭', cost: 15, zoneType: 'I', desc: 'Yol kənarında sənaye parsellərini rəngləyin' }
  ],
  services: [
    { id: 'power_wind', name: 'Külək', icon: '🌬️', cost: 1500, buildingType: 'power_wind', desc: 'Təmiz enerji (25 MW)' },
    { id: 'power_coal', name: 'Termik', icon: '🔥', cost: 3000, buildingType: 'power_coal', desc: 'Güclü enerji (80 MW), çirkləndirir' },
    { id: 'solar_plant', name: 'Günəş St.', icon: '☀️', cost: 4200, buildingType: 'solar_plant', unlockPop: 300, desc: 'Yüksək güclü təmiz enerji (110 MW)' },
    { id: 'cable', name: 'Kabel', icon: '🔌', cost: 20, underground: 'cable', desc: 'Sərbəst yeraltı elektrik kabeli xətti' },
    { id: 'water_pump', name: 'Su nasosu', icon: '💧', cost: 800, buildingType: 'water_pump', desc: 'Təmiz su təchizatı (120 m³)' },
    { id: 'sewage_plant', name: 'Kanalizasiya', icon: '🚽', cost: 900, buildingType: 'sewage_plant', desc: 'Çirkab suların təmizlənməsi (120 m³)' },
    { id: 'pipe', name: 'Boru', icon: '🚰', cost: 25, underground: 'pipe', desc: 'Yeraltı su/kanalizasiya borusu (135m əhatə)' },
    { id: 'bus_stop', name: 'Avtobus', icon: '🚌', cost: 300, buildingType: 'bus_stop', desc: 'Yol kənarına dayanacaq yerləşdirin' }
  ],
  civic: [
    { id: 'park', name: 'Park', icon: '🌳', cost: 200, buildingType: 'park', radius: 160, desc: 'Məmnuniyyət ↑, çirklənmə ↓' },
    { id: 'school', name: 'Məktəb', icon: '🏫', cost: 1200, buildingType: 'school', radius: 260, desc: 'Təhsil səviyyəsini artırır' },
    { id: 'hospital', name: 'Xəstəxana', icon: '🏥', cost: 1800, buildingType: 'hospital', radius: 280, unlockPop: 100, desc: 'Sağlamlıq və məmnuniyyət ↑' },
    { id: 'fire_station', name: 'Yanğınsönd.', icon: '🚒', cost: 1400, buildingType: 'fire_station', radius: 260, unlockPop: 100, desc: 'Təhlükəsizlik və torpaq dəyəri ↑' },
    { id: 'police_station', name: 'Polis', icon: '🚔', cost: 1500, buildingType: 'police_station', radius: 260, unlockPop: 300, desc: 'Asayiş və məmnuniyyət ↑' }
  ],
  tools: [
    { id: 'bulldoze', name: 'Söküntü', icon: '🚜', cost: 20, action: false, desc: 'Yol seqmenti, bina, zona və ya borunu sök' },
    { id: 'query', name: 'Sorğu', icon: '🔍', cost: 0, action: false, desc: 'Relyef hündürlüyü, çay axını və bina məlumatı' },
    { id: 'overlay_terrain', name: 'Relyef', icon: '⛰️', cost: 0, action: true, desc: 'Yüksəklik xətləri və çay axını xəritəsi' },
    { id: 'overlay_traffic', name: 'Trafik', icon: '🚦', cost: 0, action: true, desc: 'Yol sıxlığı xəritəsi' },
    { id: 'overlay_pollution', name: 'Çirklənmə', icon: '☣️', cost: 0, action: true, desc: 'Hava çirklənməsi sahəsi' },
    { id: 'overlay_landvalue', name: 'Torpaq', icon: '💎', cost: 0, action: true, desc: 'Torpaq dəyəri sahəsi' },
    { id: 'tax', name: 'Vergi', icon: '💵', cost: 0, action: true, desc: 'Vergi dərəcəsini tənzimlə' }
  ],
  save: [
    { id: 'save_export', name: 'İxrac', icon: '📤', cost: 0, action: true, desc: 'Şəhəri JSON kimi ixrac et' },
    { id: 'save_import', name: 'İdxal', icon: '📥', cost: 0, action: true, desc: 'JSON yaddaşını yüklə' },
    { id: 'save_reset', name: 'Sıfırla', icon: '🗑️', cost: 0, action: true, desc: 'Yeni şəhər başlat' }
  ]
};