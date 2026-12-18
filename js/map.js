// ---------------------------------------------------------------------------
// Map logic. Layer settings (fields, colors, breaks, text) live in config.js.
//
// What happens when the page loads:
//   1. Fetch the basemap style (fall back to a plain background if it fails).
//   2. Fetch the tract and cooling-center GeoJSON.
//   3. Work out the classes that come from the data: quantile breaks, and the
//      bivariate class of every tract.
//   4. Add the layers, the layer picker, the legend, and hover/click behaviour.
// ---------------------------------------------------------------------------

const FALLBACK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#eeeeec" } }],
};

// ---------- small helpers ----------

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

function formatValue(value, format) {
  if (typeof value !== "number") return "No data";
  if (format === "pct") return `${value.toFixed(1)}%`;
  if (format === "min") return `${Number.isInteger(value) ? value : value.toFixed(1)} min`;
  if (format === "m") return `${Math.round(value).toLocaleString()} m`;
  if (format === "rank") return value.toFixed(2);
  return String(value);
}

// True if a hex color is dark enough that text on it should be white
function isDark(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

// Value below which a share p of the sorted values fall (p between 0 and 1)
function quantile(sorted, p) {
  return sorted[Math.floor(p * (sorted.length - 1))];
}

// ---------- classes computed from the data ----------

// Quantile layers: 5 classes with roughly equal numbers of tracts.
// Duplicate breaks (e.g. many tracts at 0%) are removed, so a layer can end up with fewer classes.
function addQuantileBreaks(layer, features) {
  const values = features.map((f) => f.properties[layer.field])
    .filter((v) => typeof v === "number")
    .sort((a, b) => a - b);
  const breaks = [0.2, 0.4, 0.6, 0.8].map((p) => quantile(values, p));
  layer.breaks = [...new Set(breaks)].filter((b) => b > values[0]);
  layer.colors = layer.colors.slice(layer.colors.length - layer.breaks.length - 1);
}

// Bivariate layer: vulnerability thirds (1-3) and walking-distance bands (1-3).
// Saves the class as a "bivar" property on each tract, e.g. "32".
function addBivariateClasses(features) {
  const sem = features.map((f) => f.properties.sem_index).sort((a, b) => a - b);
  const lowCut = quantile(sem, 1 / 3);
  const highCut = quantile(sem, 2 / 3);
  const counts = {};

  for (const f of features) {
    const p = f.properties;
    const vuln = p.sem_index <= lowCut ? 1 : p.sem_index <= highCut ? 2 : 3;
    const access = p.walk_m <= CONFIG.halfMile ? 1 : p.walk_m <= CONFIG.oneMile ? 2 : 3;
    p.bivar = `${vuln}${access}`;
    counts[p.bivar] = (counts[p.bivar] || 0) + 1;
  }
  return counts;
}

// ---------- paint expressions ----------

// MapLibre "step" expression: color 0 below the first break, color 1 up to the next, ...
function fillColor(layer) {
  if (layer.type === "bivariate") {
    const pairs = Object.entries(CONFIG.bivariateColors).flat();
    return ["match", ["get", "bivar"], ...pairs, CONFIG.noDataColor];
  }
  const steps = [layer.colors[0]];
  layer.breaks.forEach((b, i) => steps.push(b, layer.colors[i + 1]));
  return [
    "case",
    ["==", ["typeof", ["get", layer.field]], "number"],
    ["step", ["get", layer.field], ...steps],
    CONFIG.noDataColor,
  ];
}

// ---------- legend ----------

function renderLegend(layer, bivariateCounts) {
  const legend = document.getElementById("legend");

  if (layer.type === "bivariate") {
    // 3 x 3 grid: rows = access (far at top), columns = vulnerability (high at right)
    let cells = "";
    for (const access of [3, 2, 1]) {
      for (const vuln of [1, 2, 3]) {
        const key = `${vuln}${access}`;
        const color = CONFIG.bivariateColors[key];
        const dark = isDark(color) ? " dark" : "";
        cells += `<div class="bivar-cell${dark}" style="background:${color}">${bivariateCounts[key] || 0}</div>`;
      }
    }
    legend.innerHTML = `
      <div class="legend-title">Vulnerability × walking distance</div>
      <div class="bivar">
        <div class="bivar-y">
          <span>&gt; 1 mi</span><span>½–1 mi</span><span>&lt; ½ mi</span>
        </div>
        <div class="bivar-grid">${cells}</div>
        <div></div>
        <div class="bivar-x"><span>Low</span><span>Mid</span><span>High</span></div>
      </div>
      <div class="legend-note">Across: SEM index thirds. Up: walk to nearest center.</div>`;
    return;
  }

  const rows = layer.colors.map((color, i) => {
    const lo = i === 0 ? null : layer.breaks[i - 1];
    const hi = i === layer.breaks.length ? null : layer.breaks[i];
    let text;
    if (lo === null) text = `under ${formatValue(hi, layer.format)}`;
    else if (hi === null) text = `${formatValue(lo, layer.format)} or more`;
    else text = `${formatValue(lo, layer.format)} – ${formatValue(hi, layer.format)}`;
    if (layer.breakLabels && hi !== null) text += ` <span class="muted">(${layer.breakLabels[i]})</span>`;
    return `<div class="legend-row"><span class="swatch" style="background:${color}"></span>${text}</div>`;
  });
  legend.innerHTML = `<div class="legend-title">${layer.label}</div>${rows.join("")}`;
}

// ---------- layer picker and explanation box ----------

function renderPicker(onChange) {
  const picker = document.getElementById("layer-picker");
  let html = "";
  let group = null;
  for (const layer of CONFIG.layers) {
    if (layer.group !== group) {
      group = layer.group;
      html += `<div class="picker-group">${group}</div>`;
    }
    const checked = layer.id === CONFIG.defaultLayer ? "checked" : "";
    html += `<label><input type="radio" name="layer" value="${layer.id}" ${checked}> ${layer.label}</label>`;
  }
  picker.innerHTML = html;
  picker.addEventListener("change", (e) => onChange(e.target.value));
}

function renderExplainer(layer) {
  document.getElementById("explainer-title").textContent = layer.label;
  document.getElementById("explainer-text").textContent = layer.text;
}

// ---------- main ----------

async function init() {
  let style;
  try {
    style = await fetchJson(CONFIG.basemapUrl);
  } catch (err) {
    console.warn("Basemap failed to load, using a plain background.", err);
    style = FALLBACK_STYLE;
  }

  const [tracts, cooling] = await Promise.all([fetchJson(CONFIG.tractsUrl), fetchJson(CONFIG.coolingUrl)]);

  const bivariateCounts = addBivariateClasses(tracts.features);
  CONFIG.layers.filter((l) => l.type === "quantile").forEach((l) => addQuantileBreaks(l, tracts.features));

  const map = new maplibregl.Map({ container: "map", style, center: [-87.68, 41.84], zoom: 9.5 });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  // On small screens, start with the layer panel closed
  if (window.innerWidth < 700) document.getElementById("layer-panel").open = false;

  map.on("load", () => {
    // Put tract layers under the first label layer so street names stay readable
    const firstLabel = map.getStyle().layers.find((l) => l.type === "symbol")?.id;

    map.addSource("tracts", { type: "geojson", data: tracts, promoteId: "GEOID" });
    map.addSource("cooling", { type: "geojson", data: cooling });

    let active = CONFIG.layers.find((l) => l.id === CONFIG.defaultLayer);

    map.addLayer({
      id: "tract-fill", type: "fill", source: "tracts",
      paint: { "fill-color": fillColor(active), "fill-opacity": 0.85 },
    }, firstLabel);

    map.addLayer({
      id: "tract-line", type: "line", source: "tracts",
      paint: {
        "line-color": ["case", ["boolean", ["feature-state", "hover"], false], "#111111", "#ffffff"],
        "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 2, 0.3],
      },
    }, firstLabel);

    map.addLayer({
      id: "cooling-points", type: "circle", source: "cooling",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2.5, 14, 6],
        "circle-color": "#1b1b1b",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1,
      },
    });

    // Fit the map to the tracts
    const bounds = new maplibregl.LngLatBounds();
    const extend = (coords) => (typeof coords[0] === "number" ? bounds.extend(coords) : coords.forEach(extend));
    tracts.features.forEach((f) => extend(f.geometry.coordinates));
    // On wide screens, leave room for the layer panel (left) and legend (right)
    const wide = window.innerWidth >= 700;
    const padding = { top: 20, bottom: 20, left: wide ? 260 : 20, right: wide ? 240 : 20 };
    map.fitBounds(bounds, { padding, duration: 0 });

    // Switching layers
    const switchLayer = (id) => {
      active = CONFIG.layers.find((l) => l.id === id);
      map.setPaintProperty("tract-fill", "fill-color", fillColor(active));
      renderLegend(active, bivariateCounts);
      renderExplainer(active);
    };
    renderPicker(switchLayer);
    switchLayer(active.id);

    // Cooling-center checkbox
    document.getElementById("toggle-cooling").addEventListener("change", (e) => {
      map.setLayoutProperty("cooling-points", "visibility", e.target.checked ? "visible" : "none");
    });

    // Hover: outline the tract and show its value for the active layer
    const tooltip = document.getElementById("tooltip");
    let hoveredId = null;

    map.on("mousemove", "tract-fill", (e) => {
      const f = e.features[0];
      if (hoveredId !== null) map.setFeatureState({ source: "tracts", id: hoveredId }, { hover: false });
      hoveredId = f.id;
      map.setFeatureState({ source: "tracts", id: hoveredId }, { hover: true });

      const p = f.properties;
      const value = active.type === "bivariate"
        ? `SEM index ${formatValue(p.sem_index, "rank")} · ${formatValue(p.walk_m, "m")} walk`
        : formatValue(p[active.field], active.format);
      tooltip.innerHTML = `<strong>Tract ${p.GEOID}</strong><br>${value}`;
      tooltip.style.left = `${e.point.x + 12}px`;
      tooltip.style.top = `${e.point.y + 12}px`;
      tooltip.hidden = false;
    });

    map.on("mouseleave", "tract-fill", () => {
      if (hoveredId !== null) map.setFeatureState({ source: "tracts", id: hoveredId }, { hover: false });
      hoveredId = null;
      tooltip.hidden = true;
    });

    // Click a cooling center: name, type, address, hours
    map.on("click", "cooling-points", (e) => {
      const p = e.features[0].properties;
      new maplibregl.Popup({ maxWidth: "260px" })
        .setLngLat(e.features[0].geometry.coordinates)
        .setHTML(`<strong>${p.site_name}</strong><br><span class="muted">${p.site_type}</span><br>${p.address}<br><small>${p.hours_of_operation || ""}</small>`)
        .addTo(map);
    });

    // Click a tract (but not on a cooling center): all indicator values
    map.on("click", "tract-fill", (e) => {
      if (map.queryRenderedFeatures(e.point, { layers: ["cooling-points"] }).length) return;
      const p = e.features[0].properties;
      const rows = CONFIG.popupFields
        .map((r) => `<tr><td>${r.label}</td><td>${formatValue(p[r.field], r.format)}</td></tr>`)
        .join("");
      new maplibregl.Popup({ maxWidth: "280px" })
        .setLngLat(e.lngLat)
        .setHTML(`<strong>Tract ${p.GEOID}</strong><table class="popup-table">${rows}</table>`)
        .addTo(map);
    });

    for (const id of ["tract-fill", "cooling-points"]) {
      map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
    }
  });
}

init().catch((err) => {
  console.error(err);
  document.getElementById("map").innerHTML =
    `<p class="map-error">The map data couldn't be loaded. If you opened this file directly, run <code>python -m http.server</code> in the site folder and open http://localhost:8000/map.html.</p>`;
});
