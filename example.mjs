// Fictional data with seven levels (the root is level zero).
// Kept as text so the example can also demonstrate exact numeric lexemes.
export const EXAMPLE_JSON = `{
  "projet": "Observatoire des nuances",
  "expedition": {
    "destination": "Nébuleuse Pastel",
    "vaisseau": {
      "nom": "Aurore",
      "systemes": {
        "navigation": {
          "destination": {
            "coordonnees": {
              "x": 125.75,
              "y": -42.5,
              "z": 8.125
            },
            "distance": 1.20e+6,
            "baliseActive": true
          },
          "mode": "exploration"
        },
        "energie": {
          "reserve": 87,
          "sources": ["solaire", "batteries"],
          "alerte": null
        }
      }
    }
  },
  "equipage": [
    {
      "nom": "Camille",
      "role": "Cartographie",
      "competences": ["navigation", "observation"],
      "disponible": true
    },
    {
      "nom": "Alex",
      "role": "Ingénierie",
      "competences": ["maintenance", "énergie"],
      "disponible": false
    }
  ],
  "observations": [
    {
      "secteur": "Rosée",
      "couleur": "#F7C8D8",
      "mesures": { "temperature": -18.4, "luminosite": 0.82 },
      "notes": "Un nuage rose, traversé de lumière."
    },
    {
      "secteur": "Brume",
      "couleur": "#CFE6FF",
      "mesures": { "temperature": -31.2, "luminosite": 0.64 },
      "notes": "Des reflets bleus et verts."
    }
  ],
  "palette": ["#F7C8D8", "#FAD7F0", "#CFE6FF", "#D7F7F0", "#FFF1C9"],
  "identifiant": 900719925474099312345,
  "version": 1.0,
  "archives": [],
  "commentaire": null
}`;
