import type { MapLibreMap } from 'maplibre-gl';
import { expect, it, vi } from 'vitest';
import { styleChennaiMap } from './mapStyle';

function mapWith(layers: { id: string; type: string }[]) {
  return {
    getStyle: () => ({ layers }),
    getLayer: (id: string) => layers.find((layer) => layer.id === id),
    setPaintProperty: vi.fn(),
    addSource: vi.fn(),
    getSource: vi.fn(),
    addLayer: vi.fn(),
    setTerrain: vi.fn(),
  };
}

it('places hillshade below buildings, preserves road labels and railway paint, and sets the sky', () => {
  const map = {
    ...mapWith([
      { id: 'landcover_wood', type: 'fill' },
      { id: 'water', type: 'fill' },
      { id: 'waterway_river', type: 'line' },
      { id: 'road_trunk_primary', type: 'line' },
      { id: 'road_major_rail', type: 'line' },
      { id: 'building-3d', type: 'fill-extrusion' },
      { id: 'road_label', type: 'symbol' },
    ]),
    setSky: vi.fn(),
  };
  styleChennaiMap(map as unknown as MapLibreMap);
  const painted = new Set(map.setPaintProperty.mock.calls.map(([id]) => id));
  expect([...painted]).toEqual([
    'landcover_wood',
    'water',
    'waterway_river',
    'road_trunk_primary',
    'building-3d',
  ]);
  expect(map.addLayer).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'hillshade', source: 'chennai-shading' }),
    'water',
  );
  expect(map.addSource).toHaveBeenCalledWith(
    'chennai-terrain',
    expect.objectContaining({
      type: 'raster-dem',
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 15,
    }),
  );
  expect(map.setTerrain).toHaveBeenCalledWith({ source: 'chennai-terrain', exaggeration: 1.15 });
  expect(map.setSky).toHaveBeenCalledOnce();
});

it('skips unavailable layers and supports a map without a sky setter', () => {
  const map = {
    ...mapWith([{ id: 'building-3d', type: 'fill-extrusion' }]),
    getLayer: () => undefined,
  };
  styleChennaiMap(map as unknown as MapLibreMap);
  expect(map.setPaintProperty).not.toHaveBeenCalled();
  expect(map.addLayer).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'hillshade' }),
    undefined,
  );
});
