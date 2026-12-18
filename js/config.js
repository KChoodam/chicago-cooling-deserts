// ---------------------------------------------------------------------------
// Map settings. This is the file to edit when you want to change a layer's
// field, colors, breaks or explanation text. map.js reads everything from here.
// ---------------------------------------------------------------------------

const CONFIG = {
  tractsUrl: "data/tracts.geojson",
  coolingUrl: "data/cooling_centers.geojson",
  basemapUrl: "https://tiles.openfreemap.org/styles/positron",

  defaultLayer: "bivariate",
  noDataColor: "#cccccc",

  // Walking-distance bands for the bivariate map (metres)
  halfMile: 805,
  oneMile: 1609,

  // 3 x 3 bivariate colors from the Bivariate Color Generator (Observable, angiehjort), "Multiply" mode.
  // Key = vulnerability class (1-3) + access class (1-3), e.g. "31" = high vulnerability, within 0.5 mi.
  // Red increases with vulnerability (across), blue with walking distance (up).
  bivariateColors: {
    "11": "#c5c5c5", "21": "#b8777b", "31": "#a3000b",
    "12": "#99a8d2", "22": "#8f6583", "32": "#7f000b",
    "13": "#6b89e0", "23": "#64538c", "33": "#59000c",
  },
  // "Darken" mode from the same generator, if you want to compare:
  //   "11": "#e0e0e0", "21": "#d1878c", "31": "#ba000c",
  //   "12": "#aebfe0", "22": "#ae878c", "32": "#ae000c",
  //   "13": "#7a9ce0", "23": "#7a878c", "33": "#7a000c",

  // Layer picker. "group" sets the heading it appears under.
  // type:
  //   "bivariate" - SEM index terciles x walking-distance bands (computed in map.js)
  //   "fixed"     - you give the breaks
  //   "quantile"  - 5 classes with equal numbers of tracts, breaks computed from the data
  layers: [
    {
      id: "bivariate", group: "Results", label: "Climate deserts (vulnerability × access)",
      type: "bivariate",
      text: "Each tract is placed in one of nine groups. Across: SEM vulnerability index, split into thirds of tracts (low, middle, high). Numbers in the legend are tract counts.",
    },
    {
      id: "sem", group: "Results", label: "SEM vulnerability index",
      type: "fixed", field: "sem_index", format: "rank",
      breaks: [0.2, 0.4, 0.6, 0.8],
      colors: ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"],
      text: "Average of five indicator percentile ranks (chronic illness, older adults living alone, limited English, no vehicle, low tree canopy), ranked again from 0 to 1. Higher means more vulnerable.",
    },
    {
      id: "chronic", group: "Individual", label: "Chronic illness",
      type: "fixed", field: "r_chronic", format: "rank",
      breaks: [0.2, 0.4, 0.6, 0.8],
      colors: ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"],
      text: "Combined rank of three CDC PLACES estimates for adults: coronary heart disease, COPD and diabetes. PLACES values are model-based estimates.",
    },
    {
      id: "alone", group: "Interpersonal", label: "Older adults living alone",
      type: "quantile", field: "pct_65alone", format: "pct",
      colors: ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"],
      text: "Share of all households that are a person aged 65 or older living alone (ACS 2020–2024).",
    },
    {
      id: "lep", group: "Interpersonal", label: "Limited-English households",
      type: "quantile", field: "pct_lep", format: "pct",
      colors: ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"],
      text: "Share of households where no one aged 14 or older speaks only English or speaks English “very well” (ACS 2020–2024).",
    },
    {
      id: "noveh", group: "Community", label: "Households without a car",
      type: "quantile", field: "pct_noveh", format: "pct",
      colors: ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"],
      text: "Share of households with no vehicle available (ACS 2020–2024).",
    },
    {
      id: "canopy", group: "Community", label: "Tree canopy",
      type: "quantile", field: "canopy_cover_mean", format: "pct",
      colors: ["#f7fcf5", "#c7e9c0", "#74c476", "#31a354", "#006d2c"],
      text: "Average tree canopy cover in the tract (NLCD 2024). Here darker green means more shade.",
    },
    {
      id: "walk10", group: "Access", label: "Walking time at 1.0 m/s",
      type: "fixed", field: "walk_higher_min", format: "min",
      breaks: [6.7, 13.4, 20.1, 26.8],        // ¼, ½, ¾ and 1 mile at 1.0 m/s
      breakLabels: ["¼ mi", "½ mi", "¾ mi", "1 mi"],
      colors: ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"],
      text: "Walking time along the street network from the tract's population-weighted center to the nearest cooling center, at 1.0 m/s.",
    },
    {
      id: "walk08", group: "Access", label: "Walking time at 0.8 m/s",
      type: "fixed", field: "walk_lower_min", format: "min",
      breaks: [8.4, 16.8, 25.1, 33.5],        // ¼, ½, ¾ and 1 mile at 0.8 m/s
      breakLabels: ["¼ mi", "½ mi", "¾ mi", "1 mi"],
      colors: ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"],
      text: "Walking time along the street network from the tract's population-weighted center to the nearest cooling center, at 0.8 m/s.",
    },
  ],

  // Rows shown when you click a tract
  popupFields: [
    { field: "sem_index", label: "SEM index", format: "rank" },
    { field: "chd", label: "Coronary heart disease", format: "pct" },
    { field: "copd", label: "COPD", format: "pct" },
    { field: "diabetes", label: "Diabetes", format: "pct" },
    { field: "pct_65alone", label: "65+ living alone", format: "pct" },
    { field: "pct_lep", label: "Limited English", format: "pct" },
    { field: "pct_noveh", label: "No vehicle", format: "pct" },
    { field: "canopy_cover_mean", label: "Tree canopy", format: "pct" },
    { field: "walk_m", label: "Walk distance", format: "m" },
    { field: "walk_higher_min", label: "Walk at 1.0 m/s", format: "min" },
    { field: "walk_lower_min", label: "Walk at 0.8 m/s", format: "min" },
  ],
};
