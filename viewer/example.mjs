// Fictional data with seven levels (the root is level zero).
// Kept as text so the example can also demonstrate exact numeric lexemes.
export const EXAMPLE_JSON = `{
  "project": "Shade Observatory",
  "version": 1.0,
  "archives": [],
  "palette": {
    "pink": "#F7C8D8",
    "blue": "#CFE6FF",
    "mint": "#D7F7F0"
  },
  "identifier": 900719925474099312345,
  "monitoring": {
    "station": "Aurora",
    "signal": { "strength": 0.94, "stable": true },
    "alert": null
  },
  "observations": [
    {
      "sector": "Dew",
      "color": "#F7C8D8",
      "measurements": { "temperature": -18.4, "brightness": 0.82 },
      "notes": "A pink cloud lit from within."
    },
    {
      "sector": "Mist",
      "color": "#CFE6FF",
      "measurements": { "temperature": -31.2, "brightness": 0.64 },
      "notes": "Blue and green reflections."
    }
  ],
  "crew": [
    {
      "name": "Camille",
      "role": "Mapping",
      "skills": ["navigation", "observation"],
      "available": true
    },
    {
      "name": "Alex",
      "role": "Engineering",
      "skills": ["maintenance", "energy"],
      "available": false
    }
  ],
  "expedition": {
    "destination": "Pastel Nebula",
    "ship": {
      "name": "Aurora",
      "systems": {
        "navigation": {
          "destination": {
            "coordinates": {
              "x": 125.75,
              "y": -42.5,
              "z": 8.125
            },
            "distance": 1.20e+6,
            "beaconActive": true
          },
          "mode": "exploration"
        },
        "power": {
          "reserve": 87,
          "sources": ["solar", "batteries"],
          "alert": null
        }
      }
    }
  }
}`;
