import type {
  ExpressionSpecification,
  LayerSpecification,
  SkySpecification,
  StyleSpecification,
} from 'maplibre-gl';
import type { ResolvedTheme } from '../lib/theme';

interface MapPalette {
  bg: string;
  water: string;
  waterShore: string;
  waterway: string;
  ice: string;
  wood: string;
  grass: string;
  sand: string;
  wetland: string;
  farmland: string;
  residential: string;
  industrial: string;
  park: string;
  aerodrome: string;
  runway: string;
  taxiway: string;
  building: string;
  buildingLine: string;
  extrusion: string;
  motorway: string;
  motorwayCasing: string;
  motorwayGlow: string;
  trunk: string;
  primary: string;
  secondary: string;
  minor: string;
  casing: string;
  path: string;
  rail: string;
  boundary: string;
  boundaryState: string;
  label: string;
  labelMajor: string;
  labelMinor: string;
  labelHalo: string;
  labelWater: string;
  labelRoad: string;
  labelAirport: string;
  hillShadow: string;
  hillHighlight: string;
  hillAccent: string;
  hillExaggeration: number;
  sky: SkySpecification;
}

const PALETTES: Record<ResolvedTheme, MapPalette> = {
  dark: {
    bg: '#0b1526',
    water: '#040b18',
    waterShore: '#1b3c66',
    waterway: '#0a1e38',
    ice: '#13213a',
    wood: '#0c1d24',
    grass: '#0d1b28',
    sand: '#151b26',
    wetland: '#0c1b26',
    farmland: '#0d1828',
    residential: '#0f1b30',
    industrial: '#121a30',
    park: '#0b2126',
    aerodrome: '#111e36',
    runway: '#2a3b5c',
    taxiway: '#22324f',
    building: '#14233b',
    buildingLine: '#1d3150',
    extrusion: '#1a2d4a',
    motorway: '#3f86d8',
    motorwayCasing: '#0a1a33',
    motorwayGlow: '#38e1ff',
    trunk: '#2f6db5',
    primary: '#2a4d7c',
    secondary: '#223f66',
    minor: '#1a2f4d',
    casing: '#08111f',
    path: '#1b2d47',
    rail: '#2b3b58',
    boundary: '#5a7fb8',
    boundaryState: '#3b5580',
    label: '#b6c8e6',
    labelMajor: '#e6f0ff',
    labelMinor: '#7f93b4',
    labelHalo: '#050c1a',
    labelWater: '#3f6ea8',
    labelRoad: '#8aa3c9',
    labelAirport: '#9fd8ff',
    hillShadow: '#01050c',
    hillHighlight: '#24406a',
    hillAccent: '#0a1426',
    hillExaggeration: 0.45,
    sky: {
      'sky-color': '#071a3a',
      'horizon-color': '#1d4f8f',
      'fog-color': '#0b1526',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.4,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
  },
  light: {
    bg: '#f3f0ea',
    water: '#a9d3f0',
    waterShore: '#86bde6',
    waterway: '#94c7ec',
    ice: '#f7fbff',
    wood: '#d3e6c4',
    grass: '#e2eed4',
    sand: '#f1e8d2',
    wetland: '#d8e9dc',
    farmland: '#eef0dc',
    residential: '#ebe6dd',
    industrial: '#e9e3ea',
    park: '#cfe6bf',
    aerodrome: '#e6e3ef',
    runway: '#c3c2d2',
    taxiway: '#d2d1de',
    building: '#ddd5c9',
    buildingLine: '#cbc1b2',
    extrusion: '#e3dbcf',
    motorway: '#ffb547',
    motorwayCasing: '#e0901f',
    motorwayGlow: '#ffcf7a',
    trunk: '#ffd27a',
    primary: '#fff3c4',
    secondary: '#ffffff',
    minor: '#ffffff',
    casing: '#d4ccbd',
    path: '#d8cfc0',
    rail: '#b8b0a6',
    boundary: '#9a86b8',
    boundaryState: '#b9a9cf',
    label: '#3b4556',
    labelMajor: '#141c2a',
    labelMinor: '#6a7486',
    labelHalo: '#ffffff',
    labelWater: '#3f78a8',
    labelRoad: '#5d6575',
    labelAirport: '#4a3d8f',
    hillShadow: '#5c6b7d',
    hillHighlight: '#ffffff',
    hillAccent: '#a59f94',
    hillExaggeration: 0.3,
    sky: {
      'sky-color': '#7cc0ff',
      'horizon-color': '#e6f2ff',
      'fog-color': '#f3f0ea',
      'sky-horizon-blend': 0.55,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.35,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
  },
};

export interface StyleOptions {
  relief: boolean;
  buildings3d: boolean;
  view: '2d' | '3d';
  globe: boolean;
  terrain: boolean;
}

const OMT = 'openmaptiles';
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
const REGULAR = ['Noto Sans Regular'];
const BOLD = ['Noto Sans Bold'];
const ITALIC = ['Noto Sans Italic'];

const zoomExp = (base: number, ...stops: number[]): ExpressionSpecification =>
  ['interpolate', ['exponential', base], ['zoom'], ...stops] as ExpressionSpecification;

const classIn = (...classes: string[]): ExpressionSpecification => [
  'in',
  ['get', 'class'],
  ['literal', classes],
];

function roadLayers(p: MapPalette, theme: ResolvedTheme): LayerSpecification[] {
  const base = (
    id: string,
    filter: ExpressionSpecification,
    color: string,
    width: ExpressionSpecification,
    minzoom = 0,
    extra: Partial<LayerSpecification> = {},
  ): LayerSpecification =>
    ({
      id,
      type: 'line',
      source: OMT,
      'source-layer': 'transportation',
      minzoom,
      filter,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width },
      ...extra,
    }) as LayerSpecification;
  const notTunnel: ExpressionSpecification = ['!=', ['get', 'brunnel'], 'tunnel'];
  const minorW = zoomExp(1.5, 12, 0.6, 14, 2.4, 18, 16);
  const secW = zoomExp(1.4, 8, 0.4, 12, 1.4, 14, 3.5, 18, 22);
  const priW = zoomExp(1.4, 6, 0.4, 10, 1.2, 14, 4.5, 18, 26);
  const trunkW = zoomExp(1.4, 5, 0.5, 10, 1.6, 14, 5, 18, 30);
  const mwW = zoomExp(1.4, 4, 0.6, 10, 2, 14, 6, 18, 34);
  const casingW = (w: number[]) => zoomExp(1.4, ...w);
  const layers: LayerSpecification[] = [
    base(
      'road-path',
      ['all', classIn('path', 'track'), notTunnel],
      p.path,
      zoomExp(1.4, 14, 0.5, 18, 3),
      14,
      {
        paint: {
          'line-color': p.path,
          'line-width': zoomExp(1.4, 14, 0.5, 18, 3),
          'line-dasharray': [2, 1.5],
        },
      } as Partial<LayerSpecification>,
    ),
    base(
      'road-minor-casing',
      ['all', classIn('minor', 'service'), notTunnel],
      p.casing,
      casingW([12, 1, 14, 3.6, 18, 19]),
      13,
    ),
    base(
      'road-sec-casing',
      ['all', classIn('secondary', 'tertiary'), notTunnel],
      p.casing,
      casingW([8, 0.8, 12, 2.4, 14, 5, 18, 25]),
      9,
    ),
    base(
      'road-pri-casing',
      ['all', classIn('primary'), notTunnel],
      p.casing,
      casingW([6, 0.8, 10, 2.2, 14, 6.5, 18, 29]),
      7,
    ),
    base('road-minor', ['all', classIn('minor', 'service'), notTunnel], p.minor, minorW, 12),
    base('road-secondary', ['all', classIn('secondary', 'tertiary'), notTunnel], p.secondary, secW, 8),
    base('road-primary', ['all', classIn('primary'), notTunnel], p.primary, priW, 6),
    base(
      'road-trunk-casing',
      ['all', classIn('trunk'), notTunnel],
      p.motorwayCasing,
      casingW([5, 1, 10, 2.8, 14, 7, 18, 33]),
      5,
    ),
    base('road-trunk', ['all', classIn('trunk'), notTunnel], p.trunk, trunkW, 5),
  ];
  if (theme === 'dark') {
    layers.push(
      base(
        'road-motorway-glow',
        classIn('motorway'),
        p.motorwayGlow,
        zoomExp(1.4, 4, 3, 10, 8, 14, 18, 18, 60),
        4,
        {
          paint: {
            'line-color': p.motorwayGlow,
            'line-width': zoomExp(1.4, 4, 3, 10, 8, 14, 18, 18, 60),
            'line-blur': zoomExp(1.4, 4, 3, 10, 7, 14, 14, 18, 40),
            'line-opacity': 0.13,
          },
        } as Partial<LayerSpecification>,
      ),
    );
  }
  layers.push(
    base(
      'road-motorway-casing',
      ['all', classIn('motorway'), notTunnel],
      p.motorwayCasing,
      casingW([4, 1, 10, 3.2, 14, 8, 18, 38]),
      4,
    ),
    base('road-motorway', classIn('motorway'), p.motorway, mwW, 4),
    base('rail', classIn('rail', 'transit'), p.rail, zoomExp(1.4, 10, 0.5, 14, 1.2, 18, 3), 10, {
      paint: {
        'line-color': p.rail,
        'line-width': zoomExp(1.4, 10, 0.5, 14, 1.2, 18, 3),
        'line-dasharray': [3, 2],
      },
    } as Partial<LayerSpecification>),
  );
  return layers;
}

function labelLayers(p: MapPalette): LayerSpecification[] {
  const halo = { 'text-halo-color': p.labelHalo, 'text-halo-width': 1.4, 'text-halo-blur': 0.6 };
  return [
    {
      id: 'water-name',
      type: 'symbol',
      source: OMT,
      'source-layer': 'water_name',
      layout: {
        'text-field': NAME,
        'text-font': ITALIC,
        'text-size': zoomExp(1.2, 3, 11, 10, 14),
        'text-letter-spacing': 0.15,
        'text-max-width': 6,
      },
      paint: { 'text-color': p.labelWater, ...halo },
    },
    {
      id: 'road-name',
      type: 'symbol',
      source: OMT,
      'source-layer': 'transportation_name',
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'text-field': NAME,
        'text-font': REGULAR,
        'text-size': zoomExp(1.2, 13, 10, 18, 14),
        'text-letter-spacing': 0.04,
      },
      paint: { 'text-color': p.labelRoad, ...halo },
    },
    {
      id: 'aerodrome-label',
      type: 'symbol',
      source: OMT,
      'source-layer': 'aerodrome_label',
      minzoom: 10,
      layout: {
        'text-field': ['coalesce', NAME, ['get', 'iata']],
        'text-font': BOLD,
        'text-size': 11,
        'text-offset': [0, 1.4],
        'text-max-width': 8,
        'text-letter-spacing': 0.03,
      },
      paint: { 'text-color': p.labelAirport, ...halo },
    },
    {
      id: 'place-minor',
      type: 'symbol',
      source: OMT,
      'source-layer': 'place',
      minzoom: 11,
      filter: classIn('suburb', 'quarter', 'neighbourhood', 'hamlet', 'village', 'isolated_dwelling'),
      layout: {
        'text-field': NAME,
        'text-font': REGULAR,
        'text-size': zoomExp(1.2, 11, 10.5, 16, 14),
        'text-max-width': 8,
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.1,
      },
      paint: { 'text-color': p.labelMinor, ...halo },
    },
    {
      id: 'place-town',
      type: 'symbol',
      source: OMT,
      'source-layer': 'place',
      minzoom: 8,
      filter: classIn('town'),
      layout: {
        'text-field': NAME,
        'text-font': REGULAR,
        'text-size': zoomExp(1.2, 8, 11, 14, 16),
        'text-max-width': 8,
      },
      paint: { 'text-color': p.label, ...halo },
    },
    {
      id: 'place-city',
      type: 'symbol',
      source: OMT,
      'source-layer': 'place',
      minzoom: 4,
      filter: classIn('city'),
      layout: {
        'text-field': NAME,
        'text-font': BOLD,
        'text-size': zoomExp(1.3, 4, 11, 8, 15, 12, 20),
        'text-max-width': 8,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': p.labelMajor, ...halo, 'text-halo-width': 1.8 },
    },
    {
      id: 'place-state',
      type: 'symbol',
      source: OMT,
      'source-layer': 'place',
      minzoom: 3,
      maxzoom: 8,
      filter: classIn('state'),
      layout: {
        'text-field': NAME,
        'text-font': REGULAR,
        'text-size': 11,
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.2,
        'text-max-width': 9,
      },
      paint: { 'text-color': p.labelMinor, ...halo },
    },
    {
      id: 'place-country',
      type: 'symbol',
      source: OMT,
      'source-layer': 'place',
      maxzoom: 7,
      filter: classIn('country'),
      layout: {
        'text-field': NAME,
        'text-font': BOLD,
        'text-size': zoomExp(1.3, 1, 10, 6, 16),
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.18,
        'text-max-width': 8,
      },
      paint: { 'text-color': p.label, ...halo },
    },
  ];
}

/** Land tone for the dark welcome globe: the street-scale navy disappears against the ocean at planet scale. */
const GLOBE_DARK_LAND = '#173156';

/** Builds the full vector style ("Midnight" or "Daybreak") on top of OpenFreeMap tiles. */
export function buildStyle(theme: ResolvedTheme, o: StyleOptions): StyleSpecification {
  const p = PALETTES[theme];
  const is3d = o.view === '3d';
  const relief = o.relief && !o.globe;
  const layers: LayerSpecification[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': o.globe && theme === 'dark' ? GLOBE_DARK_LAND : p.bg },
    },
    {
      id: 'landcover',
      type: 'fill',
      source: OMT,
      'source-layer': 'landcover',
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          'ice',
          p.ice,
          'wood',
          p.wood,
          'grass',
          p.grass,
          'sand',
          p.sand,
          'wetland',
          p.wetland,
          'farmland',
          p.farmland,
          p.grass,
        ],
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.6, 10, 0.9],
        'fill-antialias': false,
      },
    },
    {
      id: 'landuse',
      type: 'fill',
      source: OMT,
      'source-layer': 'landuse',
      filter: classIn(
        'residential',
        'suburb',
        'neighbourhood',
        'commercial',
        'retail',
        'industrial',
        'railway',
        'school',
        'university',
        'hospital',
        'cemetery',
        'stadium',
        'pitch',
      ),
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          ['industrial', 'railway', 'commercial', 'retail'],
          p.industrial,
          p.residential,
        ],
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 0.85],
      },
    },
    {
      id: 'park',
      type: 'fill',
      source: OMT,
      'source-layer': 'park',
      paint: { 'fill-color': p.park, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 12, 0.9] },
    },
  ];
  if (relief) {
    layers.push({
      id: 'hillshade',
      type: 'hillshade',
      source: 'dem',
      paint: {
        'hillshade-shadow-color': p.hillShadow,
        'hillshade-highlight-color': p.hillHighlight,
        'hillshade-accent-color': p.hillAccent,
        'hillshade-exaggeration': p.hillExaggeration,
        'hillshade-illumination-direction': 315,
      },
    });
  }
  layers.push(
    {
      id: 'water-shore',
      type: 'line',
      source: OMT,
      'source-layer': 'water',
      minzoom: 4,
      paint: {
        'line-color': p.waterShore,
        'line-width': zoomExp(1.4, 4, 0.6, 12, 1.6, 16, 3),
        'line-blur': theme === 'dark' ? 1.2 : 0.4,
        'line-opacity': theme === 'dark' ? 0.75 : 0.6,
      },
    },
    {
      id: 'water',
      type: 'fill',
      source: OMT,
      'source-layer': 'water',
      paint: { 'fill-color': p.water, 'fill-antialias': true },
    },
    {
      id: 'waterway',
      type: 'line',
      source: OMT,
      'source-layer': 'waterway',
      minzoom: 8,
      paint: { 'line-color': p.waterway, 'line-width': zoomExp(1.4, 8, 0.6, 14, 2.5, 18, 8) },
    },
    {
      id: 'aerodrome',
      type: 'fill',
      source: OMT,
      'source-layer': 'aeroway',
      minzoom: 9,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], classIn('aerodrome', 'apron')],
      paint: { 'fill-color': p.aerodrome, 'fill-opacity': 0.9 },
    },
    {
      id: 'runway-area',
      type: 'fill',
      source: OMT,
      'source-layer': 'aeroway',
      minzoom: 10,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], classIn('runway', 'taxiway')],
      paint: { 'fill-color': p.runway },
    },
    {
      id: 'taxiway',
      type: 'line',
      source: OMT,
      'source-layer': 'aeroway',
      minzoom: 11,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], classIn('taxiway')],
      paint: { 'line-color': p.taxiway, 'line-width': zoomExp(1.5, 11, 0.6, 14, 3, 18, 20) },
    },
    {
      id: 'runway',
      type: 'line',
      source: OMT,
      'source-layer': 'aeroway',
      minzoom: 8,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], classIn('runway')],
      paint: { 'line-color': p.runway, 'line-width': zoomExp(1.5, 8, 1, 12, 5, 14, 14, 18, 80) },
    },
  );
  if (is3d && o.buildings3d) {
    layers.push({
      id: 'building-3d',
      type: 'fill-extrusion',
      source: OMT,
      'source-layer': 'building',
      minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': p.extrusion,
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          13,
          0,
          14.5,
          ['coalesce', ['get', 'render_height'], 6],
        ],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.88,
        'fill-extrusion-vertical-gradient': true,
      },
    });
  } else {
    layers.push({
      id: 'building',
      type: 'fill',
      source: OMT,
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-color': p.building,
        'fill-outline-color': p.buildingLine,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
      },
    });
  }
  layers.push(...roadLayers(p, theme));
  layers.push(
    {
      id: 'boundary-state',
      type: 'line',
      source: OMT,
      'source-layer': 'boundary',
      filter: ['all', ['in', ['get', 'admin_level'], ['literal', [3, 4]]], ['!=', ['get', 'maritime'], 1]],
      paint: {
        'line-color': p.boundaryState,
        'line-width': zoomExp(1.3, 3, 0.6, 10, 1.4),
        'line-dasharray': [3, 2],
        'line-opacity': 0.6,
      },
    },
    {
      id: 'boundary-country',
      type: 'line',
      source: OMT,
      'source-layer': 'boundary',
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 2],
        ['!=', ['get', 'maritime'], 1],
        ['!=', ['get', 'disputed'], 1],
      ],
      paint: { 'line-color': p.boundary, 'line-width': zoomExp(1.3, 1, 0.6, 8, 2), 'line-opacity': 0.75 },
    },
  );
  // The welcome globe sits behind the hero text: keep it clean (no labels) and skip DEM downloads.
  if (o.globe) {
    layers.push({
      id: 'globe-coast',
      type: 'line',
      source: OMT,
      'source-layer': 'water',
      paint: {
        'line-color': theme === 'dark' ? '#3fa9ff' : '#5a9fd6',
        'line-width': 1.1,
        'line-blur': 0.8,
        'line-opacity': theme === 'dark' ? 0.85 : 0.6,
      },
    });
  } else {
    layers.push(...labelLayers(p));
  }

  const style: StyleSpecification = {
    version: 8,
    name: `Flight Tracker ${theme === 'dark' ? 'Midnight' : 'Daybreak'}`,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      [OMT]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      ...(relief
        ? {
            dem: {
              type: 'raster-dem',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              encoding: 'terrarium',
              tileSize: 256,
              maxzoom: 13,
            },
          }
        : {}),
      ...(o.terrain
        ? {
            'dem-terrain': {
              type: 'raster-dem',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              encoding: 'terrarium',
              tileSize: 256,
              maxzoom: 13,
            },
          }
        : {}),
    },
    sky: p.sky,
    projection: { type: o.globe ? 'globe' : 'mercator' },
    layers,
  };
  if (o.terrain) style.terrain = { source: 'dem-terrain', exaggeration: 1 };
  return style;
}

export const MAP_BG: Record<ResolvedTheme, string> = { dark: PALETTES.dark.bg, light: PALETTES.light.bg };
