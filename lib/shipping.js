/**
 * ============================================================================
 * TEQUECLUB · MOTOR DE ENVÍOS POR ANILLOS CONCÉNTRICOS (Matheu · Zona Norte)
 * ============================================================================
 * Fuente única de verdad para el cálculo de distancia Haversine y costo de
 * envío desde el punto base en Matheu (Ruta 25).
 *
 * Calibración según mapa de cobertura:
 *  - Anillo 0 (0 – 2,5 km):    GRATIS ($0) desde 1 docena (Matheu completo, Santa Isabel, 1° de Julio, Campo Chico)
 *  - Anillo 1 (2,5 – 5,0 km):  $1.500 (GRATIS desde 2 docenas: Pilar del Este, Lagoon, Temaikèn, Zelaya, Highland Park, Septiembre)
 *  - Anillo 2 (5,0 – 7,2 km):  $2.000 (GRATIS desde 3 docenas: Belén de Escobar completo, Maq. Savio, La Aldea, Manuel Alberti, entrada Maschwitz)
 *  - Anillo 3 (7,2 – 11,5 km): $3.000 (GRATIS desde 4 docenas: San Sebastián, Loma Verde, Maschwitz, Garín, Puertos, El Cazador, Palmas del Pilar, Del Viso, La Lonja)
 *  - Mayorista:                GRATIS a partir de 10 docenas en todos los anillos
 */

export const DEFAULT_ORIGIN = {
  lat: -34.39185,
  lng: -58.82573,
  label: 'Matheu · Zona Norte'
};

export const WHOLESALE_FREE_SHIPPING_DOZENS = 10;

export const SHIPPING_RINGS = [
  {
    id: 0,
    code: 'anillo-0',
    name: 'Anillo 0',
    shortLabel: 'Matheu completo, Santa Isabel, 1° de Julio y Campo Chico',
    minKm: 0,
    maxKm: 2.5,
    fee: 0,
    freeFromDozens: 1,
    color: '#1F8A4C',
    fillOpacity: 0.14
  },
  {
    id: 1,
    code: 'anillo-1',
    name: 'Anillo 1',
    shortLabel: 'Pilar del Este, Lagoon, Temaikèn, Zelaya, Highland Park y Septiembre',
    minKm: 2.5,
    maxKm: 5.0,
    fee: 1500,
    freeFromDozens: 2,
    color: '#D99B1E',
    fillOpacity: 0.11
  },
  {
    id: 2,
    code: 'anillo-2',
    name: 'Anillo 2',
    shortLabel: 'Belén de Escobar, Maq. Savio, La Aldea, Manuel Alberti y entrada Maschwitz',
    minKm: 5.0,
    maxKm: 7.2,
    fee: 2000,
    freeFromDozens: 3,
    color: '#E06D22',
    fillOpacity: 0.09
  },
  {
    id: 3,
    code: 'anillo-3',
    name: 'Anillo 3',
    shortLabel: 'San Sebastián, Loma Verde, Maschwitz, Garín, Puertos, El Cazador y Pilar',
    minKm: 7.2,
    maxKm: 11.5,
    fee: 3000,
    freeFromDozens: 4,
    color: '#C8431B',
    fillOpacity: 0.06
  }
];

export const MAX_DELIVERY_KM = SHIPPING_RINGS[SHIPPING_RINGS.length - 1].maxKm;

/**
 * Límite sur/sudeste de cobertura (Panamericana Ramal Pilar / RN 8 curvando al NE
 * por debajo de Lagomarsino y Maquinista Savio).
 * Cualquier punto al sur/sudeste de esta polilínea (La Lonja, Del Viso, Manuel Alberti,
 * Tortuguitas, Tierras Altas, Grand Bourg, Garín sur, José C. Paz, Malvinas Argentinas)
 * queda excluido del reparto en moto.
 * Pares ordenados por longitud creciente: [lng, minLat]
 */
export const SOUTH_EXCLUSION_BOUNDARY = [
  [-59.05, -34.455],
  [-58.92, -34.450],
  [-58.87, -34.446],
  [-58.82, -34.440],
  [-58.79, -34.436],
  [-58.76, -34.425],
  [-58.73, -34.410],
  [-58.70, -34.395],
  [-58.65, -34.380]
];

export function getMinAllowedLatAt(lng, boundary = SOUTH_EXCLUSION_BOUNDARY) {
  if (!Array.isArray(boundary) || boundary.length === 0) return -90;
  if (lng <= boundary[0][0]) return boundary[0][1];
  if (lng >= boundary[boundary.length - 1][0]) return boundary[boundary.length - 1][1];
  for (let i = 0; i < boundary.length - 1; i++) {
    const [x1, y1] = boundary[i];
    const [x2, y2] = boundary[i + 1];
    if (lng >= x1 && lng <= x2) {
      const t = (lng - x1) / (x2 - x1);
      return y1 + t * (y2 - y1);
    }
  }
  return boundary[boundary.length - 1][1];
}

export function isInsideCoverageBoundary(lat, lng, boundary = SOUTH_EXCLUSION_BOUNDARY) {
  return Number(lat) >= getMinAllowedLatAt(Number(lng), boundary);
}

export const MAP_SEARCH_BOUNDS = {
  south: -34.458,
  west: -58.96,
  north: -34.28,
  east: -58.69
};

/**
 * Localidades y barrios cerrados frecuentes en la zona de cobertura con
 * coordenadas de referencia (guardia o centro) para selección rápida y
 * posicionamiento inicial del pin en el mapa.
 */
export const LOCAL_PRESETS = [
  { id: 'matheu', label: 'Matheu', lat: -34.3830, lng: -58.8251, isCountry: false },
  { id: 'santa-isabel', label: 'Santa Isabel / 1° de Julio', lat: -34.3965, lng: -58.8315, isCountry: false },
  { id: 'campo-chico', label: 'Campo Chico Country Club', lat: -34.4071, lng: -58.8211, isCountry: true },
  { id: 'pilar-del-este', label: 'Pilar del Este', lat: -34.4140, lng: -58.8550, isCountry: true },
  { id: 'lagoon-pilar', label: 'Lagoon Pilar', lat: -34.4220, lng: -58.8510, isCountry: true },
  { id: 'zelaya', label: 'Zelaya', lat: -34.3728, lng: -58.8700, isCountry: false },
  { id: 'highland-park', label: 'Highland Park Country Club', lat: -34.4265, lng: -58.8035, isCountry: true },
  { id: 'septiembre', label: 'Barrio Cerrado Septiembre', lat: -34.3640, lng: -58.7845, isCountry: true },
  { id: 'belen-escobar', label: 'Belén de Escobar', lat: -34.3461, lng: -58.7961, isCountry: false },
  { id: 'maquinista-savio', label: 'Maquinista Savio', lat: -34.4046, lng: -58.7695, isCountry: false },
  { id: 'lagomarsino', label: 'Lagomarsino', lat: -34.4205, lng: -58.7745, isCountry: false },
  { id: 'la-aldea', label: 'La Aldea Pilar', lat: -34.4368, lng: -58.8035, isCountry: false },
  { id: 'mercado-maschwitz', label: 'Maschwitz (zona Mercado / Acceso)', lat: -34.3832, lng: -58.7497, isCountry: false },
  { id: 'ing-maschwitz', label: 'Ing. Maschwitz (Centro / Mall)', lat: -34.3958, lng: -58.7380, isCountry: false },
  { id: 'san-sebastian', label: 'San Sebastián', lat: -34.3490, lng: -58.8870, isCountry: true },
  { id: 'loma-verde', label: 'Loma Verde', lat: -34.3245, lng: -58.8420, isCountry: false },
  { id: 'puertos-del-lago', label: 'Puertos del Lago / Malba', lat: -34.3432, lng: -58.7227, isCountry: true },
  { id: 'el-cazador', label: 'El Cazador', lat: -34.3180, lng: -58.7550, isCountry: false },
  { id: 'palmas-del-pilar', label: 'Palmas del Pilar (lado norte RN 8)', lat: -34.4455, lng: -58.8722, isCountry: false },
  { id: 'otro-zona-norte', label: 'Otro barrio de la zona', lat: -34.39185, lng: -58.82573, isCountry: false }
];

export const VALID_BARRIOS = LOCAL_PRESETS.map((p) => p.label);

export function getShippingOrigin() {
  const envLat = Number(process.env.ORIGIN_LAT);
  const envLng = Number(process.env.ORIGIN_LNG);
  if (
    Number.isFinite(envLat) &&
    Number.isFinite(envLng) &&
    envLat >= -35.5 &&
    envLat <= -33.0 &&
    envLng >= -60.0 &&
    envLng <= -57.5
  ) {
    return { lat: envLat, lng: envLng, label: DEFAULT_ORIGIN.label };
  }
  return { ...DEFAULT_ORIGIN };
}

/**
 * Distancia geodésica Haversine en kilómetros entre dos puntos (lat, lng).
 */
export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371.0088;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evalúa el anillo y tarifa oficial de envío en el servidor.
 */
export function evaluateShipping({
  lat,
  lng,
  totalDozens = 0,
  orderType = 'retail',
  deliveryMode = 'envio',
  origin = getShippingOrigin()
} = {}) {
  if (deliveryMode === 'retiro') {
    return {
      ok: true,
      inRange: true,
      ringId: null,
      ringName: 'Retiro en Matheu',
      distanceKm: 0,
      baseFeeArs: 0,
      feeArs: 0,
      isFree: true,
      freeReason: 'retiro',
      freeFromDozens: 0,
      missingDozensForFree: 0
    };
  }

  const numLat = Number(lat);
  const numLng = Number(lng);
  if (
    !Number.isFinite(numLat) ||
    !Number.isFinite(numLng) ||
    numLat < -36 ||
    numLat > -32 ||
    numLng < -61 ||
    numLng > -57
  ) {
    return {
      ok: false,
      inRange: false,
      error: 'Ubicá tu dirección en el mapa para calcular el anillo de envío.'
    };
  }

  const rawDistance = calculateDistanceKm(origin.lat, origin.lng, numLat, numLng);
  const distanceKm = Math.round(rawDistance * 100) / 100;

  if (!isInsideCoverageBoundary(numLat, numLng)) {
    return {
      ok: false,
      inRange: false,
      excludedZone: true,
      distanceKm,
      maxKm: MAX_DELIVERY_KM,
      error:
        'Esa zona queda fuera de nuestra área de reparto en moto (al sur de Panamericana Ramal Pilar). Podés elegir Retiro en Matheu sin cargo o escribirnos por WhatsApp.'
    };
  }

  const ring = SHIPPING_RINGS.find((r) => rawDistance <= r.maxKm);

  if (!ring) {
    return {
      ok: false,
      inRange: false,
      distanceKm,
      maxKm: MAX_DELIVERY_KM,
      error: `Tu dirección está a ${distanceKm.toFixed(1)} km y supera nuestro radio de entrega en moto (${MAX_DELIVERY_KM} km desde Matheu). Podés elegir Retiro en Matheu o escribirnos por WhatsApp.`
    };
  }

  const safeDozens = Math.max(0, Number(totalDozens) || 0);
  const freeThreshold =
    ring.id === 0
      ? 1
      : orderType === 'wholesale'
        ? WHOLESALE_FREE_SHIPPING_DOZENS
        : ring.freeFromDozens;

  let isFree = false;
  let freeReason = null;

  if (ring.id === 0) {
    isFree = true;
    freeReason = 'ring_0';
  } else if (orderType === 'wholesale' && safeDozens >= WHOLESALE_FREE_SHIPPING_DOZENS) {
    isFree = true;
    freeReason = 'wholesale_volume';
  } else if (orderType !== 'wholesale' && safeDozens >= ring.freeFromDozens) {
    isFree = true;
    freeReason = 'retail_volume';
  }

  const feeArs = isFree ? 0 : ring.fee;
  const missingDozensForFree = isFree ? 0 : Math.max(0, freeThreshold - safeDozens);

  return {
    ok: true,
    inRange: true,
    ringId: ring.id,
    ringCode: ring.code,
    ringName: ring.name,
    ringShortLabel: ring.shortLabel,
    distanceKm,
    baseFeeArs: ring.fee,
    feeArs,
    isFree,
    freeReason,
    freeFromDozens: freeThreshold,
    missingDozensForFree
  };
}

export function buildGoogleMapsLink(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${numLat.toFixed(6)},${numLng.toFixed(6)}`;
}

export function getPublicShippingConfig() {
  return {
    origin: getShippingOrigin(),
    rings: SHIPPING_RINGS,
    maxKm: MAX_DELIVERY_KM,
    wholesaleFreeFromDozens: WHOLESALE_FREE_SHIPPING_DOZENS,
    southBoundary: SOUTH_EXCLUSION_BOUNDARY,
    bounds: MAP_SEARCH_BOUNDS,
    presets: LOCAL_PRESETS
  };
}
