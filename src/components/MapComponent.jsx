import React, { useEffect, useState, useMemo } from 'react';
import Map, { Source, Layer } from 'react-map-gl';
import { supabase } from '../supabaseClient';
import 'mapbox-gl/dist/mapbox-gl.css';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

// Heatmap layer configuration
const heatmapLayer = {
  id: 'heatmap-layer',
  type: 'heatmap',
  paint: {
    // Increase the heatmap weight based on frequency and property magnitude
    'heatmap-weight': [
      'interpolate',
      ['linear'],
      ['get', 'signal'],
      0, 0,
      100, 2 // Increased weight for higher intensity
    ],
    // Increase the heatmap color weight weight by zoom level
    // heatmap-intensity is a multiplier on top of heatmap-weight
    'heatmap-intensity': [
      'interpolate',
      ['linear'],
      ['zoom'],
      0, 1,
      15, 5 // Increased intensity at high zoom
    ],
    // Color ramp for heatmap.
    'heatmap-color': [
      'interpolate',
      ['linear'],
      ['heatmap-density'],
      0, 'rgba(33,102,172,0)',
      0.2, 'rgb(103,169,207)',
      0.4, 'rgb(209,229,240)',
      0.6, 'rgb(253,219,199)',
      0.8, 'rgb(239,138,98)',
      1, 'rgb(255,0,0)' // Pure red for max intensity
    ],
    // Adjust the heatmap radius by zoom level
    'heatmap-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      0, 2,
      9, 20,
      15, 50 // Much larger radius at high zoom to keep visibility
    ],
    // Removed heatmap-opacity fade out so it stays visible
    'heatmap-opacity': 0.8
  }
};

// Districts Fill Layer (Colors)
const districtsFillLayer = {
  id: 'districts-fill',
  type: 'fill',
  paint: {
    'fill-color': [
      'match',
      ['get', 'distrito'], // Updated to match the GeoJSON property 'distrito'
      '001', '#ffadad', // Distrito 1
      '002', '#ffd6a5', // Distrito 2
      '003', '#fdffb6', // Distrito 3
      '004', '#caffbf', // Distrito 4
      '005', '#4ade80', // Distrito 5
      '006', '#60a5fa', // Distrito 6
      '007', '#fb923c', // Distrito 7
      '008', '#f472b6', // Distrito 8
      '009', '#3b82f6', // Distrito 9
      '010', '#84cc16', // Distrito 10
      '011', '#a8a29e', // Distrito 11
      '012', '#facc15', // Distrito 12
      '013', '#94a3b8', // Distrito 13
      '014', '#f87171', // Distrito 14
      '015', '#a78bfa', // Distrito 15
      '#cccccc' // Default color
    ],
    'fill-opacity': 0.4
  }
};

// Districts Border Layer (Lines)
const districtsLineLayer = {
  id: 'districts-line',
  type: 'line',
  paint: {
    'line-color': '#000000',
    'line-width': 2,
    'line-opacity': 0.5
  }
};

const MapComponent = () => {
  const [viewState, setViewState] = useState({
    longitude: -63.1821, // Santa Cruz de la Sierra coordinates
    latitude: -17.7833,
    zoom: 12
  });
  const [locations, setLocations] = useState([]);
  const [districts, setDistricts] = useState(null);

  useEffect(() => {
    fetchLocations();
    
    // Subscribe to realtime changes
    const channel = supabase
      .channel('realtime-locations')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'locations' }, (payload) => {
        console.log('New location received!', payload.new);
        setLocations((prev) => [...prev, payload.new]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Fetch initial data
  const fetchLocations = async () => {
    // Intentamos traer 50,000 puntos para ver densidad real.
    // Asegúrate de haber subido el "Máximo de filas" en Supabase > Settings > API
    const { data, error } = await supabase
      .from('locations')
      .select('latitude, longitude, signal')
      .limit(50000); 
    
    if (error) {
      console.error('Error fetching locations:', error);
    } else {
      console.log(`Cargados ${data?.length} puntos`);
      setLocations(data || []);
    }
  };

  // Convert locations to GeoJSON format for Mapbox
  const dataGeoJSON = useMemo(() => {
    return {
      type: 'FeatureCollection',
      features: locations.map(loc => ({
        type: 'Feature',
        properties: {
          signal: loc.signal || 1 // Default weight if signal is missing
        },
        geometry: {
          type: 'Point',
          coordinates: [loc.longitude, loc.latitude]
        }
      }))
    };
  }, [locations]);

  // Fetch Districts GeoJSON from public folder
  useEffect(() => {
    fetch('/santa-cruz-districts.geojson')
      .then(res => res.json())
      .then(data => setDistricts(data))
      .catch(err => console.error('Error loading districts GeoJSON:', err));
  }, []);

  return (
    <div className="w-full h-screen relative">
      <Map
        {...viewState}
        onMove={evt => setViewState(evt.viewState)}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/dark-v11" // Dark mode looks good for heatmaps
        mapboxAccessToken={MAPBOX_TOKEN}
      >
        {/* Districts Source & Layers */}
        {districts && (
          <Source type="geojson" data={districts}>
            <Layer {...districtsFillLayer} />
            <Layer {...districtsLineLayer} />
          </Source>
        )}

        {/* Heatmap Source & Layer */}
        {dataGeoJSON && (
          <Source type="geojson" data={dataGeoJSON}>
            <Layer {...heatmapLayer} />
          </Source>
        )}
      </Map>

      {/* Overlay UI */}
      <div className="absolute top-4 left-4 bg-gray-800 text-white p-4 rounded-lg shadow-lg z-10">
        <h2 className="text-xl font-bold mb-2">Mapa de Calor - Santa Cruz</h2>
        <p className="text-sm text-gray-300">Dispositivos activos: {locations.length}</p>
        <div className="mt-2 text-xs text-gray-400">
          <p>Rojo: Alta intensidad</p>
          <p>Azul: Baja intensidad</p>
        </div>
      </div>
    </div>
  );
};

export default MapComponent;
