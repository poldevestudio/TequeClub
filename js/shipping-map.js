/**
 * ============================================================================
 * TEQUECLUB · WIDGET DE MAPA INTERACTIVO Y CÁLCULO DE ENVÍO POR ANILLOS
 * ============================================================================
 * Reutilizable en tienda minorista (index.html) y portal mayorista (mayorista.html).
 *  - Dibuja los 4 anillos concéntricos desde Matheu (sin marcar puerta exacta).
 *  - Permite elegir localidad/country, buscar calle y altura (Photon/Nominatim OSM)
 *    y arrastrar o tocar el mapa para afinar la ubicación exacta.
 *  - Calcula el anillo y tarifa en vivo (y el backend revalida en /api/create-order).
 */
(function attachShippingMapWidget() {
  const DEFAULT_SHIPPING_CONFIG = {
    origin: { lat: -34.39185, lng: -58.82573, label: 'Matheu · Zona Norte' },
    maxKm: 11.5,
    wholesaleFreeFromDozens: 10,
    southBoundary: [
      [-59.05, -34.455],
      [-58.92, -34.450],
      [-58.87, -34.446],
      [-58.82, -34.440],
      [-58.79, -34.436],
      [-58.76, -34.425],
      [-58.73, -34.410],
      [-58.70, -34.395],
      [-58.65, -34.380]
    ],
    bounds: { south: -34.458, west: -58.96, north: -34.28, east: -58.69 },
    rings: [
      { id: 0, code: 'anillo-0', name: 'Anillo 0', shortLabel: 'Matheu completo, Santa Isabel, 1° de Julio y Campo Chico', minKm: 0, maxKm: 2.5, fee: 0, freeFromDozens: 1, color: '#1F8A4C', fillOpacity: 0.14 },
      { id: 1, code: 'anillo-1', name: 'Anillo 1', shortLabel: 'Pilar del Este, Lagoon, Temaikèn, Zelaya, Highland Park y Septiembre', minKm: 2.5, maxKm: 5.0, fee: 1500, freeFromDozens: 2, color: '#D99B1E', fillOpacity: 0.11 },
      { id: 2, code: 'anillo-2', name: 'Anillo 2', shortLabel: 'Belén de Escobar, Maq. Savio, Lagomarsino, La Aldea y entrada Maschwitz', minKm: 5.0, maxKm: 7.2, fee: 2000, freeFromDozens: 3, color: '#E06D22', fillOpacity: 0.09 },
      { id: 3, code: 'anillo-3', name: 'Anillo 3', shortLabel: 'San Sebastián, Loma Verde, Maschwitz, Puertos, El Cazador y Palmas del Pilar', minKm: 7.2, maxKm: 11.5, fee: 3000, freeFromDozens: 4, color: '#C8431B', fillOpacity: 0.06 }
    ],
    presets: [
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
    ]
  };

  function getMinAllowedLatAt(lng, boundary) {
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

  /**
   * Genera un polígono circular de radio `radiusKm` recortado limpiamente
   * contra el límite sur/sudeste (Panamericana Ramal Pilar) para que los
   * anillos dibujados en el mapa jamás invadan zonas sin reparto.
   */
  function buildClippedRingPolygon(origin, radiusKm, boundary, segments = 144) {
    const latDegPerKm = 1 / 111.32;
    const lngDegPerKm = 1 / (111.32 * Math.cos((origin.lat * Math.PI) / 180));
    const points = [];
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const lng = origin.lng + Math.cos(angle) * radiusKm * lngDegPerKm;
      const rawLat = origin.lat + Math.sin(angle) * radiusKm * latDegPerKm;
      const minLat = getMinAllowedLatAt(lng, boundary);
      points.push([Math.max(rawLat, minLat), lng]);
    }
    return points;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371.0088;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatARS(amount) {
    return '$' + Number(amount || 0).toLocaleString('es-AR');
  }

  function evaluateClientShipping(cfg, { lat, lng, totalDozens, orderType, deliveryMode }) {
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

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {
        ok: false,
        inRange: false,
        needsPin: true,
        error: 'Elegí tu localidad y ubicá tu dirección en el mapa para calcular el envío.'
      };
    }

    const rawKm = haversineKm(cfg.origin.lat, cfg.origin.lng, lat, lng);
    const distanceKm = Math.round(rawKm * 100) / 100;

    if (cfg.southBoundary && lat < getMinAllowedLatAt(lng, cfg.southBoundary)) {
      return {
        ok: false,
        inRange: false,
        excludedZone: true,
        distanceKm,
        maxKm: cfg.maxKm,
        error:
          'Esa zona queda fuera de nuestra área de reparto en moto (al sur de Panamericana Ramal Pilar). Podés elegir Retiro en Matheu sin cargo o escribirnos por WhatsApp.'
      };
    }

    const ring = cfg.rings.find((r) => rawKm <= r.maxKm);

    if (!ring) {
      return {
        ok: false,
        inRange: false,
        distanceKm,
        maxKm: cfg.maxKm,
        error: `Esa ubicación queda a ${distanceKm.toFixed(1)} km (fuera del radio de ${cfg.maxKm} km en moto). Podés elegir Retiro en Matheu o escribirnos por WhatsApp.`
      };
    }

    const safeDozens = Math.max(0, Number(totalDozens) || 0);
    const freeThreshold =
      ring.id === 0
        ? 1
        : orderType === 'wholesale'
          ? cfg.wholesaleFreeFromDozens
          : ring.freeFromDozens;

    let isFree = false;
    if (ring.id === 0) {
      isFree = true;
    } else if (orderType === 'wholesale' && safeDozens >= cfg.wholesaleFreeFromDozens) {
      isFree = true;
    } else if (orderType !== 'wholesale' && safeDozens >= ring.freeFromDozens) {
      isFree = true;
    }

    return {
      ok: true,
      inRange: true,
      ringId: ring.id,
      ringName: ring.name,
      ringShortLabel: ring.shortLabel,
      ringColor: ring.color,
      distanceKm,
      baseFeeArs: ring.fee,
      feeArs: isFree ? 0 : ring.fee,
      isFree,
      freeFromDozens: freeThreshold,
      missingDozensForFree: isFree ? 0 : Math.max(0, freeThreshold - safeDozens)
    };
  }

  const ARCGIS_GEOCODE_BASE =
    'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
  const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';

  function fetchWithTimeout(url, { timeoutMs = 5000, signal = null } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }
    return fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
  }

  function cleanArgentinaAddressLabel(rawText) {
    return String(rawText || '')
      .replace(/,\s*Provincia de Buenos Aires\s*,\s*ARG$/i, '')
      .replace(/,\s*Buenos Aires\s*,\s*ARG$/i, '')
      .replace(/,\s*ARG$/i, '')
      .replace(/,\s*B\d{4}[A-Z]{0,3}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeSearchText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Reverse geocoding en vivo con ArcGIS World Geocoder al arrastrar o tocar el pin
   * en el mapa, devolviendo calle/altura y localidad real sin mostrar nombres de comercios sueltos.
   */
  async function reverseGeocodeCoords(lat, lng, signal) {
    const params = new URLSearchParams({
      f: 'json',
      location: `${Number(lng).toFixed(6)},${Number(lat).toFixed(6)}`,
      langCode: 'es'
    });

    try {
      const res = await fetchWithTimeout(
        `${ARCGIS_GEOCODE_BASE}/reverseGeocode?${params.toString()}`,
        { timeoutMs: 4500, signal }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const a = data?.address;
      if (!a) return null;

      const neighborhood = String(a.Neighborhood || '').trim();
      const district = String(a.District || '').trim();
      const city = String(a.City || '').trim();
      const subregion = String(a.Subregion || '').trim();
      const locality = neighborhood || district || city || subregion || '';

      const rawStreet = String(a.Address || '').trim();
      const fallbackLabel = cleanArgentinaAddressLabel(a.LongLabel || a.Match_addr || a.ShortLabel || '');

      let addressLabel = '';
      if (rawStreet) {
        const normStreet = normalizeSearchText(rawStreet);
        const normLoc = normalizeSearchText(locality);
        addressLabel =
          locality && normLoc && !normStreet.includes(normLoc)
            ? `${rawStreet}, ${locality}`
            : rawStreet;
      } else {
        addressLabel = fallbackLabel || locality;
      }

      return {
        addressLabel: addressLabel.trim(),
        streetPart: rawStreet,
        locality,
        neighborhood,
        district,
        city,
        subregion,
        longLabel: fallbackLabel
      };
    } catch {
      return null;
    }
  }

  /**
   * Resuelve el nombre de localidad o barrio cerrado más preciso a partir de
   * coordenadas + metadatos de geocoding (reverse o forward).
   */
  function matchBestBarrioForPoint(cfg, { lat, lng, label = '', neighborhood = '', district = '', city = '', subregion = '' }) {
    const presets = (cfg.presets || []).filter((p) => p.id !== 'otro-zona-norte');

    // 1. Si el pin cayó dentro/muy cerca de un barrio cerrado / country conocido (< 1.2 km)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      let nearestCountry = null;
      let nearestDist = Infinity;
      for (const p of presets) {
        if (!p.isCountry) continue;
        const d = haversineKm(lat, lng, p.lat, p.lng);
        if (d < 1.2 && d < nearestDist) {
          nearestDist = d;
          nearestCountry = p;
        }
      }
      if (nearestCountry) return { label: nearestCountry.label, preset: nearestCountry };
    }

    // 2. Coincidencia textual priorizando campos específicos (neighborhood/district antes que city)
    const prioritizedHints = [neighborhood, district, city, label].filter(Boolean);
    for (const hint of prioritizedHints) {
      const normHint = normalizeSearchText(hint);
      if (!normHint) continue;
      const matched = presets.find((p) => {
        const baseName = normalizeSearchText(p.label.split(/[/(]/)[0]);
        if (baseName.length < 4) return false;
        return normHint.includes(baseName) || baseName.includes(normHint);
      });
      if (matched) return { label: matched.label, preset: matched };
    }

    // 3. Si es una localidad real que no está en nuestros presets (ej: Pilar, Fátima, Garín)
    const fallbackLocality = String(neighborhood || district || city || subregion || '').trim();
    if (fallbackLocality) {
      return { label: fallbackLocality, preset: null };
    }

    return { label: '', preset: null };
  }

  /**
   * Sugerencias remotas de barrios/localidades vía ArcGIS para barrios cerrados
   * o localidades que no figuren en la lista pre-cargada.
   */
  async function fetchRemoteBarrioSuggestions(query, cfg, signal) {
    const clean = String(query || '').trim();
    if (clean.length < 3) return [];
    const b = cfg.bounds;
    const params = new URLSearchParams({
      f: 'json',
      text: clean,
      countryCode: 'ARG',
      category: 'Populated Place,Neighborhood,POI',
      location: `${cfg.origin.lng},${cfg.origin.lat}`,
      searchExtent: `${b.west},${b.south},${b.east},${b.north}`,
      maxSuggestions: '4'
    });
    try {
      const res = await fetchWithTimeout(`${ARCGIS_GEOCODE_BASE}/suggest?${params.toString()}`, {
        timeoutMs: 4000,
        signal
      });
      if (!res.ok) return [];
      const data = await res.json();
      const raw = Array.isArray(data?.suggestions) ? data.suggestions : [];
      return raw
        .filter((s) => s && s.text && !s.isCollection)
        .map((s) => ({
          source: 'arcgis',
          rawText: s.text,
          label: cleanArgentinaAddressLabel(s.text),
          magicKey: s.magicKey || '',
          isCountry: /country|barrio cerrado|club de campo|haras|cant[oó]n|puertos|lagoon|pilar del este|san sebasti/i.test(
            s.text
          )
        }));
    } catch {
      return [];
    }
  }

  function buildPresetBarrioSuggestions(query, cfg) {
    const normQ = normalizeSearchText(query);
    const presets = (cfg.presets || []).filter((p) => p.id !== 'otro-zona-norte');

    const mapped = presets.map((p) => {
      const previewQuote = evaluateClientShipping(cfg, {
        lat: p.lat,
        lng: p.lng,
        totalDozens: 1,
        orderType: 'retail',
        deliveryMode: 'envio'
      });
      const ringTag = previewQuote.ok
        ? previewQuote.feeArs === 0
          ? `${previewQuote.ringName} · Gratis`
          : `${previewQuote.ringName} · ${formatARS(previewQuote.baseFeeArs)}`
        : 'Consultar';
      return {
        source: 'preset',
        id: p.id,
        label: p.label,
        lat: p.lat,
        lng: p.lng,
        isCountry: Boolean(p.isCountry),
        ringTag,
        ringColor: previewQuote.ringColor || '#1F8A4C',
        normLabel: normalizeSearchText(p.label)
      };
    });

    if (!normQ) return mapped;

    return mapped
      .filter((item) => item.normLabel.includes(normQ))
      .sort((a, b) => {
        const aStarts = a.normLabel.startsWith(normQ) ? 0 : 1;
        const bStarts = b.normLabel.startsWith(normQ) ? 0 : 1;
        return aStarts - bStarts;
      });
  }

  /**
   * Helper liviano para convertir cualquier campo de Localidad/Barrio en un
   * input buscable con sugerencias en vivo (reutilizado en pedido y registro mayorista).
   */
  window.attachTequeBarrioAutocomplete = function attachTequeBarrioAutocomplete({
    inputEl,
    listEl,
    config = DEFAULT_SHIPPING_CONFIG,
    showRingTags = true,
    onSelect = null,
    onInput = null
  }) {
    if (!inputEl || !listEl) return null;
    let activeConfig = config || DEFAULT_SHIPPING_CONFIG;
    let items = [];
    let activeIdx = -1;
    let remoteTimer = null;
    let remoteAbort = null;

    function escapeHtmlLocal(text) {
      const div = document.createElement('div');
      div.textContent = String(text || '');
      return div.innerHTML;
    }

    function render(list) {
      items = Array.isArray(list) ? list : [];
      activeIdx = -1;
      if (items.length === 0) {
        listEl.hidden = true;
        listEl.innerHTML = '';
        return;
      }

      listEl.innerHTML = items
        .map((item, idx) => {
          const rightTag =
            showRingTags && item.ringTag
              ? `<span class="sugg-ring-tag"><i class="ring-dot" style="background:${item.ringColor || '#1F8A4C'}"></i>${escapeHtmlLocal(item.ringTag)}</span>`
              : item.source === 'arcgis'
                ? '<span class="sugg-ring-tag">Mapa</span>'
                : '';
          return `
            <li>
              <button type="button" class="shipping-suggestion-btn sugg-barrio-row" data-barrio-idx="${idx}">
                <span class="sugg-barrio-main">
                  <span class="sugg-pin" aria-hidden="true">${item.source === 'preset' ? '📍' : '🔎'}</span>
                  <span>${escapeHtmlLocal(item.label)}</span>
                </span>
                ${rightTag}
              </button>
            </li>
          `;
        })
        .join('');
      listEl.hidden = false;

      listEl.querySelectorAll('.shipping-suggestion-btn').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          choose(items[Number(btn.dataset.barrioIdx)]);
        });
      });
    }

    function highlight() {
      listEl.querySelectorAll('.shipping-suggestion-btn').forEach((btn, i) => {
        btn.classList.toggle('is-active', i === activeIdx);
      });
    }

    function choose(item) {
      if (!item) return;
      inputEl.value = item.label;
      render([]);
      if (typeof onSelect === 'function') onSelect(item);
    }

    function triggerSuggestions(query, { allowRemote = true } = {}) {
      clearTimeout(remoteTimer);
      if (remoteAbort) remoteAbort.abort();

      const localMatches = buildPresetBarrioSuggestions(query, activeConfig);
      render(localMatches);

      const clean = String(query || '').trim();
      if (allowRemote && clean.length >= 3 && localMatches.length < 4) {
        remoteTimer = setTimeout(async () => {
          remoteAbort = new AbortController();
          const remoteMatches = await fetchRemoteBarrioSuggestions(clean, activeConfig, remoteAbort.signal);
          if (remoteAbort.signal.aborted) return;
          const seen = new Set(localMatches.map((m) => normalizeSearchText(m.label)));
          const merged = [
            ...localMatches,
            ...remoteMatches.filter((r) => !seen.has(normalizeSearchText(r.label)))
          ];
          if (document.activeElement === inputEl) {
            render(merged);
          }
        }, 230);
      }
    }

    inputEl.addEventListener('focus', () => {
      triggerSuggestions(inputEl.value, { allowRemote: false });
    });

    inputEl.addEventListener('input', () => {
      if (typeof onInput === 'function') onInput(inputEl.value.trim());
      triggerSuggestions(inputEl.value, { allowRemote: true });
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && items.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        highlight();
        return;
      }
      if (e.key === 'ArrowUp' && items.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        highlight();
        return;
      }
      if (e.key === 'Escape') {
        render([]);
        return;
      }
      if (e.key === 'Enter' && items.length > 0) {
        e.preventDefault();
        choose(activeIdx >= 0 ? items[activeIdx] : items[0]);
      }
    });

    inputEl.addEventListener('blur', () => {
      setTimeout(() => render([]), 180);
    });

    return {
      updateConfig(nextConfig) {
        if (nextConfig) activeConfig = nextConfig;
      },
      close() {
        render([]);
      }
    };
  };

  function extractCoordsFromText(text) {
    const str = String(text || '').trim();
    // Soporta coordenadas pegadas ("-34.4442, -58.8665") o links largos de Google Maps ("@-34.4442,-58.8665" / "!3d-34.4442!4d-58.8665")
    const bangMatch = str.match(/!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,2}\.\d{3,})/);
    if (bangMatch) {
      return { lat: Number(bangMatch[1]), lng: Number(bangMatch[2]) };
    }
    const plainMatch = str.match(/(-3[2-6]\.\d{3,})\s*,\s*(-5[6-9]\.\d{3,})/);
    if (plainMatch) {
      return { lat: Number(plainMatch[1]), lng: Number(plainMatch[2]) };
    }
    return null;
  }

  function formatNominatimResult(item, typedQuery) {
    const addr = item?.address || {};
    const road = addr.road || addr.pedestrian || addr.residential || addr.neighbourhood || item.name || '';
    const houseNumFromOsm = addr.house_number || '';
    const locality =
      addr.suburb ||
      addr.neighbourhood ||
      addr.town ||
      addr.village ||
      addr.city ||
      addr.municipality ||
      addr.state_district ||
      '';

    // Si OSM devolvió la calle sin altura pero el usuario escribió un número (ej. "Valentin gomez 695"), lo conservamos
    const typedNumMatch = String(typedQuery || '').match(/\b(\d{1,5})\b/);
    const houseNum = houseNumFromOsm || (road && typedNumMatch ? typedNumMatch[1] : '');

    let streetPart = road;
    if (road && houseNum && !road.includes(houseNum)) {
      streetPart = `${road} ${houseNum}`;
    }

    const cleanLocality = String(locality || '').replace(/^Partido del?\s+/i, '').trim();
    const label = streetPart
      ? cleanLocality && !normalizeSearchText(streetPart).includes(normalizeSearchText(cleanLocality))
        ? `${streetPart}, ${cleanLocality}`
        : streetPart
      : cleanArgentinaAddressLabel(item.display_name || typedQuery);

    return {
      source: 'osm',
      rawText: item.display_name || label,
      label: label.trim(),
      city: cleanLocality,
      lat: Number(item.lat),
      lng: Number(item.lon),
      magicKey: ''
    };
  }

  /**
   * Búsqueda en OpenStreetMap (Nominatim) acotada estrictamente al cuadrante
   * de Matheu / Escobar / Pilar / Maschwitz. Complementa a ArcGIS para calles
   * chicas o con doble nombre en Zona Norte (ej. Valentín Gómez en La Lonja).
   */
  async function fetchNominatimZonaNorte(query, barrioLabel, cfg, signal) {
    const clean = String(query || '').trim();
    if (clean.length < 3) return [];

    const b = cfg.bounds;
    const south = Math.min(Number(b.south) || -34.458, -34.48);
    const north = Math.max(Number(b.north) || -34.28, -34.27);
    const west = Math.min(Number(b.west) || -58.96, -58.98);
    const east = Math.max(Number(b.east) || -58.69, -58.68);
    const viewbox = `${west},${north},${east},${south}`;

    const runQuery = async (qText) => {
      const params = new URLSearchParams({
        format: 'json',
        addressdetails: '1',
        'accept-language': 'es',
        countrycodes: 'ar',
        bounded: '1',
        viewbox,
        limit: '5',
        q: qText
      });
      const res = await fetchWithTimeout(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
        timeoutMs: 4500,
        signal
      });
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      return data
        .filter((item) => item && Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon)))
        .map((item) => formatNominatimResult(item, clean));
    };

    try {
      const hasLocality =
        /(matheu|escobar|maschwitz|zelaya|pilar|savio|lagomarsino|loma verde|cazador|puertos|sebasti[aá]n|campo chico|lonja|viso|alberti)/i.test(
          clean
        );
      const queryWithBarrio =
        !hasLocality && barrioLabel && !/otro barrio/i.test(barrioLabel)
          ? `${clean}, ${barrioLabel.split(/[/(]/)[0].trim()}`
          : clean;

      let results = await runQuery(queryWithBarrio);
      // Si con el barrio agregado no devolvió nada (ej. eligió otro barrio antes), probamos solo la calle dentro de Zona Norte
      if (results.length === 0 && queryWithBarrio !== clean && !signal?.aborted) {
        results = await runQuery(clean);
      }
      return results;
    } catch {
      return [];
    }
  }

  function mergeHybridSuggestions(arcgisList, osmList, barrioLabel) {
    const merged = [];
    const seen = new Set();
    const normBarrio = normalizeSearchText(String(barrioLabel || '').split(/[/(]/)[0]);

    const pushUnique = (item) => {
      if (!item || !item.label) return;
      const key = normalizeSearchText(item.label).replace(/^calle\s+/, '');
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(item);
    };

    // Intercalamos dando prioridad a coincidencias del barrio elegido si existe
    const all = [...arcgisList, ...osmList];
    if (normBarrio && normBarrio.length >= 4 && !/otro barrio/.test(normBarrio)) {
      all.sort((a, b) => {
        const aMatch = normalizeSearchText(a.label).includes(normBarrio) ? 0 : 1;
        const bMatch = normalizeSearchText(b.label).includes(normBarrio) ? 0 : 1;
        return aMatch - bMatch;
      });
    }

    for (const item of all) {
      pushUnique(item);
      if (merged.length >= 6) break;
    }
    return merged;
  }

  /**
   * Autocompletado híbrido GRATIS (ArcGIS World Geocoder + OpenStreetMap Nominatim):
   *  - ArcGIS aporta rapidez, alturas exactas y tolerancia a errores de tipeo.
   *  - Nominatim (OSM) acotado a Zona Norte encuentra calles chicas o con nombres
   *    locales que no figuran en Esri (ej. Valentín Gómez en La Lonja / Pilar).
   */
  async function fetchLiveSuggestions(query, barrioLabel, cfg, signal) {
    const clean = String(query || '').trim();
    if (clean.length < 3) return [];

    // Si pegó coordenadas o link de Google Maps con coords, sugerirlo directo
    const pastedCoords = extractCoordsFromText(clean);
    if (pastedCoords) {
      return [
        {
          source: 'coords',
          rawText: clean,
          label: `Ubicación por coordenadas (${pastedCoords.lat.toFixed(5)}, ${pastedCoords.lng.toFixed(5)})`,
          lat: pastedCoords.lat,
          lng: pastedCoords.lng,
          magicKey: ''
        }
      ];
    }

    const b = cfg.bounds;
    const hasLocalityInQuery =
      /(matheu|escobar|maschwitz|zelaya|pilar|savio|lagomarsino|loma verde|cazador|puertos|sebasti[aá]n|campo chico|lonja|viso|alberti)/i.test(
        clean
      );
    const searchText =
      !hasLocalityInQuery && barrioLabel && !/otro barrio/i.test(barrioLabel)
        ? `${clean}, ${barrioLabel.split(/[/(]/)[0].trim()}`
        : clean;

    const params = new URLSearchParams({
      f: 'json',
      text: searchText,
      countryCode: 'ARG',
      location: `${cfg.origin.lng},${cfg.origin.lat}`,
      searchExtent: `${b.west},${b.south},${b.east},${b.north}`,
      maxSuggestions: '4'
    });

    const arcgisPromise = (async () => {
      try {
        const res = await fetchWithTimeout(`${ARCGIS_GEOCODE_BASE}/suggest?${params.toString()}`, {
          timeoutMs: 4200,
          signal
        });
        if (!res.ok) return [];
        const data = await res.json();
        const raw = Array.isArray(data?.suggestions) ? data.suggestions : [];
        return raw
          .filter((s) => s && s.text && !s.isCollection)
          .map((s) => ({
            source: 'arcgis',
            rawText: s.text,
            label: cleanArgentinaAddressLabel(s.text),
            magicKey: s.magicKey || ''
          }));
      } catch {
        return [];
      }
    })();

    const osmPromise = fetchNominatimZonaNorte(clean, barrioLabel, cfg, signal);

    const [arcgisRes, osmRes] = await Promise.allSettled([arcgisPromise, osmPromise]);
    const arcgisList = arcgisRes.status === 'fulfilled' ? arcgisRes.value : [];
    const osmList = osmRes.status === 'fulfilled' ? osmRes.value : [];

    return mergeHybridSuggestions(arcgisList, osmList, barrioLabel);
  }

  /**
   * Resuelve una sugerencia (vía magicKey) o una búsqueda manual a coordenadas exactas.
   * Combina ArcGIS + Nominatim (OSM) y prioriza resultados realmente cercanos a Zona Norte.
   */
  async function resolveAddressToCoords(text, magicKey, barrioLabel, cfg, signal) {
    const pastedCoords = extractCoordsFromText(text);
    if (pastedCoords) {
      return [
        {
          label: `${pastedCoords.lat.toFixed(5)}, ${pastedCoords.lng.toFixed(5)}`,
          city: '',
          lat: pastedCoords.lat,
          lng: pastedCoords.lng,
          score: 100,
          needsReverseLabel: true
        }
      ];
    }

    const b = cfg.bounds;
    const hasLocalityInText =
      /(matheu|escobar|maschwitz|zelaya|pilar|savio|lagomarsino|loma verde|cazador|puertos|sebasti[aá]n|campo chico|lonja|viso|alberti|buenos aires)/i.test(
        text
      );
    const singleLine =
      !magicKey && !hasLocalityInText && barrioLabel && !/otro barrio/i.test(barrioLabel)
        ? `${text}, ${barrioLabel.split(/[/(]/)[0].trim()}, Buenos Aires`
        : text;

    const params = new URLSearchParams({
      f: 'json',
      SingleLine: singleLine,
      countryCode: 'ARG',
      location: `${cfg.origin.lng},${cfg.origin.lat}`,
      searchExtent: `${b.west},${b.south},${b.east},${b.north}`,
      maxLocations: '5',
      outFields: 'Match_addr,City,Subregion,Neighborhood'
    });
    if (magicKey) params.set('magicKey', magicKey);

    const arcgisPromise = (async () => {
      try {
        const res = await fetchWithTimeout(
          `${ARCGIS_GEOCODE_BASE}/findAddressCandidates?${params.toString()}`,
          { timeoutMs: 5000, signal }
        );
        if (!res.ok) return [];
        const data = await res.json();
        const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
        return candidates
          .filter((c) => c?.location && Number.isFinite(c.location.y) && Number.isFinite(c.location.x))
          .map((c) => ({
            source: 'arcgis',
            label: cleanArgentinaAddressLabel(c.address || text),
            city: c.attributes?.City || c.attributes?.Neighborhood || c.attributes?.Subregion || '',
            lat: Number(c.location.y),
            lng: Number(c.location.x),
            score: Number(c.score || 0)
          }));
      } catch {
        return [];
      }
    })();

    // Si hay magicKey (clic directo en sugerencia ArcGIS), basta con ArcGIS
    if (magicKey) {
      return arcgisPromise;
    }

    const osmPromise = fetchNominatimZonaNorte(text, barrioLabel, cfg, signal);
    const [arcgisRes, osmRes] = await Promise.allSettled([arcgisPromise, osmPromise]);
    const arcgisCandidates = arcgisRes.status === 'fulfilled' ? arcgisRes.value : [];
    const osmCandidates = osmRes.status === 'fulfilled' ? osmRes.value : [];

    // Priorizar candidatos que realmente caigan en Zona Norte (<= 22 km de Matheu)
    // para evitar que ArcGIS devuelva coincidencias lejanas (Moreno, Florencio Varela, etc.)
    const withDist = [...arcgisCandidates, ...osmCandidates].map((c) => ({
      ...c,
      distKm: haversineKm(cfg.origin.lat, cfg.origin.lng, c.lat, c.lng)
    }));

    const localCandidates = withDist.filter((c) => c.distKm <= 22);
    if (localCandidates.length > 0) {
      localCandidates.sort((a, b) => a.distKm - b.distKm);
      return localCandidates;
    }

    withDist.sort((a, b) => a.distKm - b.distKm);
    return withDist;
  }

  window.createTequeShippingWidget = function createTequeShippingWidget(opts) {
    let config = JSON.parse(JSON.stringify(opts.config || DEFAULT_SHIPPING_CONFIG));
    const orderType = opts.orderType === 'wholesale' ? 'wholesale' : 'retail';

    const barrioSelect = document.getElementById(opts.barrioSelectId);
    const barrioSuggestionsList = opts.barrioSuggestionsListId
      ? document.getElementById(opts.barrioSuggestionsListId)
      : null;
    const isBarrioSelectTag = barrioSelect?.tagName === 'SELECT';
    const addressInput = document.getElementById(opts.addressInputId);
    const searchBtn = document.getElementById(opts.searchBtnId);
    const suggestionsList = document.getElementById(opts.suggestionsListId);
    const lotField = document.getElementById(opts.lotFieldId);
    const lotInput = document.getElementById(opts.lotInputId);
    const mapContainer = document.getElementById(opts.mapContainerId);
    const statusBox = document.getElementById(opts.statusBoxId);
    const progressBanner = document.getElementById(opts.progressBannerId);

    const state = {
      deliveryMode: 'envio',
      barrio: '',
      address: '',
      lot: '',
      lat: null,
      lng: null,
      pinPlaced: false,
      quote: null
    };

    let map = null;
    let marker = null;
    let ringLayers = [];
    let searchTimer = null;
    let activeAbort = null;
    let reverseAbort = null;
    let barrioAutocomplete = null;
    let currentSuggestions = [];
    let activeSuggestionIdx = -1;

    function populateBarrioSelect() {
      if (!barrioSelect || !isBarrioSelectTag) {
        if (barrioAutocomplete) barrioAutocomplete.updateConfig(config);
        return;
      }
      const currentVal = barrioSelect.value;
      const optionsHtml = [
        '<option value="">Elegí tu localidad o barrio cerrado…</option>',
        ...config.presets.map((p) => {
          const previewQuote = evaluateClientShipping(config, {
            lat: p.lat,
            lng: p.lng,
            totalDozens: 1,
            orderType: 'retail',
            deliveryMode: 'envio'
          });
          const tag =
            p.id === 'otro-zona-norte'
              ? 'Ubicá el pin en el mapa'
              : previewQuote.ok
                ? previewQuote.feeArs === 0
                  ? `${previewQuote.ringName} · Envío GRATIS`
                  : `${previewQuote.ringName} · ${formatARS(previewQuote.baseFeeArs)}`
                : 'Consultar zona';
          return `<option value="${p.label}">${p.label} — ${tag}</option>`;
        })
      ].join('');
      barrioSelect.innerHTML = optionsHtml;
      if (currentVal) barrioSelect.value = currentVal;
    }

    function drawRingsOnMap() {
      if (!map || !window.L) return;
      ringLayers.forEach((layer) => map.removeLayer(layer));
      ringLayers = [];

      // Dibujar del más grande al más chico recortados contra el límite sur
      const reversed = [...config.rings].reverse();
      reversed.forEach((ring) => {
        const polygonPoints = buildClippedRingPolygon(config.origin, ring.maxKm, config.southBoundary);
        const poly = window.L.polygon(polygonPoints, {
          color: ring.color,
          weight: 2,
          opacity: 0.78,
          fillColor: ring.color,
          fillOpacity: ring.fillOpacity,
          interactive: false
        }).addTo(map);
        ringLayers.push(poly);
      });
    }

    function ensureMapInitialized() {
      if (map || !mapContainer || !window.L) return;

      map = window.L.map(mapContainer, {
        center: [config.origin.lat, config.origin.lng],
        zoom: 11,
        minZoom: 10,
        maxZoom: 17,
        scrollWheelZoom: false
      });

      const primaryTiles = window.L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap',
          maxZoom: 18
        }
      );

      let fallbackApplied = false;
      primaryTiles.on('tileerror', () => {
        if (fallbackApplied || !map) return;
        fallbackApplied = true;
        window.L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri',
            maxZoom: 18
          }
        ).addTo(map);
      });

      primaryTiles.addTo(map);

      drawRingsOnMap();

      // Tocar en cualquier punto del mapa coloca o mueve el pin y actualiza la dirección
      map.on('click', (e) => {
        placePin(e.latlng.lat, e.latlng.lng, { pan: false, syncAddress: true });
      });
    }

    function createCustomPinIcon() {
      return window.L.divIcon({
        className: 'tc-map-pin-wrapper',
        html: '<div class="tc-map-pin"><span>📍</span></div>',
        iconSize: [34, 34],
        iconAnchor: [17, 30]
      });
    }

    function setBarrioValueUI(label, isCountry = false) {
      if (!label) return;
      state.barrio = label;
      if (barrioSelect) {
        if (isBarrioSelectTag) {
          const hasOption = Array.from(barrioSelect.options).some((o) => o.value === label);
          barrioSelect.value = hasOption ? label : 'Otro barrio de la zona';
          state.barrio = barrioSelect.value;
        } else {
          barrioSelect.value = label;
        }
      }
      if (lotField) {
        lotField.classList.toggle('is-highlighted', Boolean(isCountry));
      }
    }

    async function syncAddressFromPin(lat, lng) {
      if (reverseAbort) reverseAbort.abort();
      reverseAbort = new AbortController();
      const { signal } = reverseAbort;

      if (addressInput) addressInput.classList.add('is-resolving');
      if (barrioSelect) barrioSelect.classList.add('is-resolving');

      try {
        const rev = await reverseGeocodeCoords(lat, lng, signal);
        if (signal.aborted || !rev) return;

        if (rev.addressLabel) {
          state.address = rev.addressLabel;
          if (addressInput) addressInput.value = rev.addressLabel;
        }

        const matchedBarrio = matchBestBarrioForPoint(config, {
          lat,
          lng,
          label: rev.longLabel,
          neighborhood: rev.neighborhood,
          district: rev.district,
          city: rev.city,
          subregion: rev.subregion
        });

        if (matchedBarrio.label) {
          setBarrioValueUI(matchedBarrio.label, Boolean(matchedBarrio.preset?.isCountry));
        }

        recomputeQuote();
      } finally {
        if (addressInput) addressInput.classList.remove('is-resolving');
        if (barrioSelect) barrioSelect.classList.remove('is-resolving');
      }
    }

    function placePin(lat, lng, { pan = true, zoom = null, syncAddress = false } = {}) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      state.lat = Math.round(lat * 1e6) / 1e6;
      state.lng = Math.round(lng * 1e6) / 1e6;
      state.pinPlaced = true;

      ensureMapInitialized();
      if (map && window.L) {
        if (!marker) {
          marker = window.L.marker([state.lat, state.lng], {
            draggable: true,
            icon: createCustomPinIcon()
          }).addTo(map);

          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            state.lat = Math.round(pos.lat * 1e6) / 1e6;
            state.lng = Math.round(pos.lng * 1e6) / 1e6;
            recomputeQuote();
            syncAddressFromPin(state.lat, state.lng);
          });
        } else {
          marker.setLatLng([state.lat, state.lng]);
        }

        if (pan) {
          map.setView([state.lat, state.lng], zoom || Math.max(map.getZoom(), 13), { animate: true });
        }
      }

      recomputeQuote();
      if (syncAddress) {
        syncAddressFromPin(state.lat, state.lng);
      }
    }

    function expandAndFocusMap(lat, lng, zoom = 15) {
      if (mapContainer && !mapContainer.classList.contains('is-expanded')) {
        mapContainer.classList.add('is-expanded');
        setTimeout(() => {
          if (map) {
            map.invalidateSize();
            map.setView([lat, lng], zoom, { animate: true });
          }
        }, 260);
      } else if (map) {
        map.setView([lat, lng], zoom, { animate: true });
      }
    }

    function autoSelectBarrioFromText(label, cityHint, lat = null, lng = null) {
      const matched = matchBestBarrioForPoint(config, {
        lat,
        lng,
        label,
        city: cityHint
      });
      if (matched.label) {
        setBarrioValueUI(matched.label, Boolean(matched.preset?.isCountry));
      }
    }

    async function selectSuggestion(item) {
      if (!item) return;
      if (addressInput) addressInput.value = item.label;
      state.address = item.label;
      renderSuggestions([]);

      if (searchBtn) {
        searchBtn.disabled = true;
        searchBtn.textContent = 'Ubicando…';
      }
      try {
        let lat = item.lat;
        let lng = item.lng;
        let city = item.city || '';
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          const candidates = await resolveAddressToCoords(
            item.rawText || item.label,
            item.magicKey,
            state.barrio,
            config
          );
          if (candidates.length > 0) {
            lat = candidates[0].lat;
            lng = candidates[0].lng;
            city = candidates[0].city || '';
          }
        }

        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const isPastedCoords = item.source === 'coords';
          if (!isPastedCoords) {
            autoSelectBarrioFromText(item.label, city, lat, lng);
          }
          placePin(lat, lng, { pan: false, syncAddress: isPastedCoords });
          const inRange = Boolean(state.quote?.ok);
          expandAndFocusMap(lat, lng, inRange ? 15 : 12);
        } else if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = 'shipping-status-card is-neutral';
          statusBox.innerHTML = `
            <strong>No pudimos ubicar esa dirección exacta</strong>
            <span>Tocá o arrastrá el pin directo sobre tu cuadra en el mapa de abajo.</span>
          `;
        }
      } finally {
        if (searchBtn) {
          searchBtn.disabled = false;
          searchBtn.textContent = 'Ubicar';
        }
      }
    }

    function renderSuggestions(items) {
      currentSuggestions = Array.isArray(items) ? items : [];
      activeSuggestionIdx = -1;
      if (!suggestionsList) return;
      if (currentSuggestions.length === 0) {
        suggestionsList.hidden = true;
        suggestionsList.innerHTML = '';
        return;
      }

      suggestionsList.innerHTML = currentSuggestions
        .map(
          (item, idx) => `
          <li>
            <button type="button" class="shipping-suggestion-btn" data-sugg-idx="${idx}">
              <span class="sugg-pin" aria-hidden="true">📍</span>
              <span>${escapeHtml(item.label)}</span>
            </button>
          </li>
        `
        )
        .join('');
      suggestionsList.hidden = false;

      suggestionsList.querySelectorAll('.shipping-suggestion-btn').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          selectSuggestion(currentSuggestions[Number(btn.dataset.suggIdx)]);
        });
      });
    }

    function highlightActiveSuggestion() {
      if (!suggestionsList) return;
      suggestionsList.querySelectorAll('.shipping-suggestion-btn').forEach((btn, i) => {
        btn.classList.toggle('is-active', i === activeSuggestionIdx);
      });
    }

    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = String(text || '');
      return div.innerHTML;
    }

    function renderStatusUI(quote) {
      if (statusBox) {
        if (state.deliveryMode === 'retiro') {
          statusBox.hidden = true;
        } else if (!state.pinPlaced) {
          statusBox.hidden = false;
          statusBox.className = 'shipping-status-card is-neutral';
          statusBox.innerHTML = `
            <strong>📍 Ubicá tu dirección en el mapa</strong>
            <span>Elegí tu barrio, buscá tu calle o tocá directamente tu zona en el mapa para ver tu anillo y el costo exacto de envío.</span>
          `;
        } else if (!quote.ok) {
          statusBox.hidden = false;
          statusBox.className = 'shipping-status-card is-out';
          const outHeading = quote.excludedZone
            ? 'Zona sin reparto en moto'
            : `Fuera del radio de moto (${quote.distanceKm?.toFixed(1) || '>11,5'} km)`;
          statusBox.innerHTML = `
            <strong>${outHeading}</strong>
            <span>${escapeHtml(quote.error)}</span>
          `;
        } else if (quote.isFree) {
          statusBox.hidden = false;
          statusBox.className = 'shipping-status-card is-free';
          const reasonLabel =
            quote.ringId === 0
              ? 'Zona sin cargo en Matheu'
              : orderType === 'wholesale'
                ? 'Bonificado por pedido de +10 docenas'
                : `Bonificado por llevar ${quote.freeFromDozens}+ docenas`;
          statusBox.innerHTML = `
            <div class="shipping-status-top">
              <span class="ring-pill" style="background:${quote.ringColor || '#1F8A4C'}">${quote.ringName} · ${quote.distanceKm.toFixed(1)} km</span>
              <strong class="shipping-free-tag">¡ENVÍO GRATIS!</strong>
            </div>
            <span>${reasonLabel}. Podés arrastrar el pin en el mapa si querés afinar la ubicación exacta.</span>
          `;
        } else {
          statusBox.hidden = false;
          statusBox.className = 'shipping-status-card is-priced';
          statusBox.innerHTML = `
            <div class="shipping-status-top">
              <span class="ring-pill" style="background:${quote.ringColor || '#C8431B'}">${quote.ringName} · ${quote.distanceKm.toFixed(1)} km</span>
              <strong class="shipping-price-tag">${formatARS(quote.feeArs)}</strong>
            </div>
            <span>Envío en moto desde Matheu. Arrastrá el pin en el mapa si necesitás ajustar la esquina exacta.</span>
          `;
        }
      }

      if (progressBanner) {
        if (
          state.deliveryMode === 'envio' &&
          state.pinPlaced &&
          quote?.ok &&
          !quote.isFree &&
          quote.missingDozensForFree > 0
        ) {
          const plural = quote.missingDozensForFree === 1 ? 'docena más' : 'docenas más';
          progressBanner.hidden = false;
          progressBanner.innerHTML = `🛵 ¡Sumá <strong>${quote.missingDozensForFree} ${plural}</strong> y te bonificamos el envío en <strong>${quote.ringName}</strong> (ahorrás ${formatARS(quote.baseFeeArs)})!`;
        } else {
          progressBanner.hidden = true;
          progressBanner.innerHTML = '';
        }
      }
    }

    function recomputeQuote() {
      const totalDozens = typeof opts.getTotalDozens === 'function' ? opts.getTotalDozens() : 0;
      const quote = evaluateClientShipping(config, {
        lat: state.lat,
        lng: state.lng,
        totalDozens,
        orderType,
        deliveryMode: state.deliveryMode
      });
      state.quote = quote;
      renderStatusUI(quote);
      if (typeof opts.onQuoteChange === 'function') {
        opts.onQuoteChange({ ...state, quote });
      }
      return quote;
    }

    async function runAddressSearch() {
      const q = (addressInput?.value || '').trim();
      state.address = q;
      if (q.length < 3) {
        renderSuggestions([]);
        return;
      }
      if (activeAbort) activeAbort.abort();
      activeAbort = new AbortController();

      if (searchBtn) {
        searchBtn.disabled = true;
        searchBtn.textContent = 'Buscando…';
      }
      try {
        const candidates = await resolveAddressToCoords(q, '', state.barrio, config, activeAbort.signal);
        if (candidates.length > 0) {
          const best = candidates[0];
          if (!best.needsReverseLabel) {
            if (addressInput) addressInput.value = best.label;
            state.address = best.label;
            autoSelectBarrioFromText(best.label, best.city, best.lat, best.lng);
          }
          renderSuggestions([]);
          placePin(best.lat, best.lng, { pan: false, syncAddress: Boolean(best.needsReverseLabel) });
          expandAndFocusMap(best.lat, best.lng, state.quote?.ok ? 15 : 12);
        } else {
          renderSuggestions([]);
          if (statusBox) {
            statusBox.hidden = false;
            statusBox.className = 'shipping-status-card is-neutral';
            statusBox.innerHTML = `
              <strong>No encontramos esa altura exacta en el mapa</strong>
              <span>Tocá directamente tu cuadra o entrada del barrio en el mapa de abajo para fijar el pin y calcular el envío.</span>
            `;
          }
        }
      } finally {
        if (searchBtn) {
          searchBtn.disabled = false;
          searchBtn.textContent = 'Ubicar';
        }
      }
    }

    async function applyBarrioSelection(item) {
      if (!item) return;
      const prevLat = state.lat;
      const prevLng = state.lng;
      setBarrioValueUI(item.label, Boolean(item.isCountry));

      let lat = item.lat;
      let lng = item.lng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        const candidates = await resolveAddressToCoords(
          item.rawText || item.label,
          item.magicKey || '',
          '',
          config
        );
        if (candidates.length > 0) {
          lat = candidates[0].lat;
          lng = candidates[0].lng;
        }
      }

      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        // Si tenía escrita una calle de otro barrio (> 2 km de distancia), la limpiamos para evitar inconsistencias
        if (
          state.address &&
          Number.isFinite(prevLat) &&
          Number.isFinite(prevLng) &&
          haversineKm(prevLat, prevLng, lat, lng) > 2.0
        ) {
          state.address = '';
          if (addressInput) addressInput.value = '';
        }
        placePin(lat, lng, { pan: false });
        expandAndFocusMap(lat, lng, state.quote?.ok ? 13 : 12);
      } else {
        recomputeQuote();
      }
    }

    if (barrioSelect && isBarrioSelectTag) {
      barrioSelect.addEventListener('change', () => {
        state.barrio = barrioSelect.value;
        const preset = config.presets.find((p) => p.label === state.barrio);
        if (lotField) {
          lotField.classList.toggle('is-highlighted', Boolean(preset?.isCountry));
        }
        if (preset) {
          placePin(preset.lat, preset.lng, { pan: true, zoom: preset.id === 'otro-zona-norte' ? 11 : 13 });
        } else {
          recomputeQuote();
        }
      });
    } else if (barrioSelect && barrioSuggestionsList) {
      barrioAutocomplete = window.attachTequeBarrioAutocomplete({
        inputEl: barrioSelect,
        listEl: barrioSuggestionsList,
        config,
        showRingTags: true,
        onInput: (val) => {
          state.barrio = val;
        },
        onSelect: (item) => {
          applyBarrioSelection(item);
        }
      });
    }

    if (addressInput) {
      addressInput.addEventListener('input', () => {
        state.address = addressInput.value.trim();
        clearTimeout(searchTimer);
        if (activeAbort) activeAbort.abort();

        if (state.address.length >= 3) {
          searchTimer = setTimeout(async () => {
            activeAbort = new AbortController();
            const results = await fetchLiveSuggestions(
              state.address,
              state.barrio,
              config,
              activeAbort.signal
            );
            renderSuggestions(results);
          }, 320);
        } else {
          renderSuggestions([]);
        }
      });

      addressInput.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && currentSuggestions.length > 0) {
          e.preventDefault();
          activeSuggestionIdx = (activeSuggestionIdx + 1) % currentSuggestions.length;
          highlightActiveSuggestion();
          return;
        }
        if (e.key === 'ArrowUp' && currentSuggestions.length > 0) {
          e.preventDefault();
          activeSuggestionIdx =
            (activeSuggestionIdx - 1 + currentSuggestions.length) % currentSuggestions.length;
          highlightActiveSuggestion();
          return;
        }
        if (e.key === 'Escape') {
          renderSuggestions([]);
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (activeSuggestionIdx >= 0 && currentSuggestions[activeSuggestionIdx]) {
            selectSuggestion(currentSuggestions[activeSuggestionIdx]);
          } else {
            runAddressSearch();
          }
        }
      });

      addressInput.addEventListener('blur', () => {
        setTimeout(() => renderSuggestions([]), 180);
      });
    }

    if (searchBtn) {
      searchBtn.addEventListener('click', runAddressSearch);
    }

    if (lotInput) {
      lotInput.addEventListener('input', () => {
        state.lot = lotInput.value.trim();
      });
    }

    // Inicialización
    populateBarrioSelect();
    ensureMapInitialized();
    recomputeQuote();

    return {
      updateConfig(nextConfig) {
        if (!nextConfig) return;
        config = nextConfig;
        populateBarrioSelect();
        drawRingsOnMap();
        recomputeQuote();
      },
      setDeliveryMode(mode) {
        state.deliveryMode = mode === 'retiro' ? 'retiro' : 'envio';
        if (state.deliveryMode === 'envio') {
          setTimeout(() => {
            ensureMapInitialized();
            if (map) map.invalidateSize();
          }, 60);
        }
        recomputeQuote();
      },
      setBarrioFromExternal(barrioLabel) {
        if (!barrioLabel) return;
        state.barrio = barrioLabel;
        if (barrioSelect) barrioSelect.value = barrioLabel;
        const preset = config.presets.find((p) => p.label === barrioLabel);
        if (preset && !state.pinPlaced) {
          placePin(preset.lat, preset.lng, { pan: true, zoom: 13 });
        }
      },
      refresh() {
        if (map) map.invalidateSize();
        return recomputeQuote();
      },
      getState() {
        return {
          ...state,
          address: (addressInput?.value || state.address || '').trim(),
          lot: (lotInput?.value || state.lot || '').trim(),
          barrio: (barrioSelect?.value || state.barrio || '').trim()
        };
      }
    };
  };
})();
