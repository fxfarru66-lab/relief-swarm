import type { MapLibreMap, RasterDEMSourceSpecification } from 'maplibre-gl';

const elevation: RasterDEMSourceSpecification = {
  type: 'raster-dem',
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium',
  tileSize: 256,
  maxzoom: 15,
  attribution: '<a href="https://www.mapzen.com/blog/terrain-tile-service/">Mapzen terrain</a>',
};

const vegetation = new Map([
  ['park', '#719e65'],
  ['wood', '#477c55'],
  ['forest', '#477c55'],
  ['grass', '#94b77a'],
]);

/** Style the loaded Liberty basemap before the operational overlays are added. */
export function styleChennaiMap(map: MapLibreMap) {
  const layers = map.getStyle().layers;
  for (const { id, type } of layers) {
    if (!map.getLayer(id)) continue;
    const green = vegetation.get(id.replace(/^(?:landuse|landcover)_/, ''));
    if (type === 'fill' && green) {
      map.setPaintProperty(id, 'fill-color', green);
      map.setPaintProperty(id, 'fill-opacity', 0.86);
    } else if (id === 'water' && type === 'fill') {
      map.setPaintProperty(id, 'fill-color', '#568fa6');
      map.setPaintProperty(id, 'fill-opacity', 0.94);
    } else if (type === 'line' && id.startsWith('waterway_')) {
      map.setPaintProperty(id, 'line-color', '#497f99');
      map.setPaintProperty(id, 'line-opacity', id === 'waterway_river' ? 0.96 : 0.8);
    } else if (type === 'line' && /^(road|bridge|tunnel)_/.test(id) && !id.includes('rail')) {
      const surface = /motorway|trunk|primary/.test(id) ? '#c7bfb1' : '#ded9d0';
      map.setPaintProperty(id, 'line-color', id.endsWith('_casing') ? '#a69e92' : surface);
    } else if (id === 'building-3d' && type === 'fill-extrusion') {
      map.setPaintProperty(id, 'fill-extrusion-color', '#f4ebe4');
      map.setPaintProperty(id, 'fill-extrusion-opacity', 0.92);
    }
  }

  // Terrain and hillshade sample different zoom levels and need independent tile managers.
  for (const id of ['chennai-terrain', 'chennai-shading']) {
    if (!map.getSource(id)) map.addSource(id, elevation);
  }
  const before = layers.find(
    ({ id, type }) =>
      (id.startsWith('waterway_') ||
        id === 'water' ||
        id === 'building' ||
        type === 'fill-extrusion' ||
        type === 'symbol') &&
      map.getLayer(id),
  );
  map.addLayer(
    {
      id: 'chennai-hillshade',
      type: 'hillshade',
      source: 'chennai-shading',
      paint: {
        'hillshade-exaggeration': 0.24,
        'hillshade-shadow-color': '#57584f',
        'hillshade-highlight-color': '#fff6df',
      },
    },
    before?.id,
  );
  map.setTerrain({ source: 'chennai-terrain', exaggeration: 1.15 });
  map.setSky?.({
    'sky-color': '#8ebbd7',
    'horizon-color': '#e3e9e7',
    'fog-color': '#dee8e7',
    'fog-ground-blend': 0.85,
    'sky-horizon-blend': 0.6,
  });
}
