// A country of two states and four municipalities, small enough to add up by hand.
export function tinyCountry() {
  const f = (key, agg, format = "int", unit = "") => ({ key, label: key, label_en: key, format, unit, year: 2022, basis: "residence", agg, source: "sidra", description: "" });
  return {
    world: {
      states: [{ abbr: "AA", fips: "11", name: "Alfa", region: "Norte" }, { abbr: "BB", fips: "12", name: "Beta", region: "Sul" }],
      counties: [["1100001", "São José"], ["1100002", "Água Boa"], ["1100003", "Zebra"], ["1200001", "Beta Velha"]].map(([geoid, name]) => ({ geoid, name })),
      owner: [], tables: { biome: [] },
    },
    munis: {
      fields: [f("population", "sum"), f("households", "sum"), f("sewage", "sum"), f("gdp", "sum", "brl", "brl"), f("income_pc", "mean", "brl", "brl"), f("y_food", "sum", "brl", "brl"),
        f("degree", "sum"), f("adults25", "sum"), f("median_age", "mean", "years")],
      cols: {
        state: [0, 0, 0, 1], cbsa: ["1100001", "1100001", null, "1200001"], region: ["110001", "110001", "110002", "120001"], tier: [1, 4, 4, null], gap_reason: [null, "farm", null, null], cell: [0, 1, 2, 3],
        population: [900, 100, 50, 200], households: [300, 50, 20, 100], sewage: [270, 5, null, 50], gdp: [9000, 5000, 500, 4000],
        income_pc: [1000, 500, 400, 1500], y_food: [10, 3000, 100, null], degree: [180, 5, 1, 60], adults25: [600, 60, 30, 120], median_age: [30, 40, 35, null],
      },
      regions: { 110001: "Alfa Norte", 110002: "Alfa Sul", 120001: "Beta" },
    },
    cities: [{ id: "1100001", name: "São José", full: "São José/AA", states: ["AA"], tier: "2B" }, { id: "1200001", name: "Beta Velha", full: "Beta Velha/BB", states: ["BB"], tier: "3A" }],
    states: [], nation: { nation: {} },
  };
}
