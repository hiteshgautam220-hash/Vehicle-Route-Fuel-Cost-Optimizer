import L from 'leaflet';

/**
 * Attaches an OpenStreetMap tile layer to a Leaflet map with automatic fallback
 * to Esri World Street Map if OSM tiles fail or rate-limit a host/IP.
 */
export function attachBaseTileLayer(map, { showAttribution = true } = {}) {
  let switchedToFallback = false;

  const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: showAttribution ? '&copy; OpenStreetMap contributors' : '',
    maxZoom: 19,
    crossOrigin: false
  });

  osmLayer.on('tileerror', () => {
    if (switchedToFallback) return;
    switchedToFallback = true;
    map.removeLayer(osmLayer);
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: showAttribution ? 'Tiles &copy; Esri &mdash; OpenStreetMap contributors' : '',
        maxZoom: 18
      }
    ).addTo(map);
  });

  osmLayer.addTo(map);
  return osmLayer;
}
