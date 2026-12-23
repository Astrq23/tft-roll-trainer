import type { ChampionDef, ChampionPack } from "../../domain/game/types";

// Original roster for the trainer. Names, traits and portraits are invented for
// this project. Replace or extend via "Champion Pack" import (see packSchema.ts).

const SET_ID = "rt-s1";

type Row = [name: string, cost: number, traits: string[]];

const ROWS: Row[] = [
  // 1-cost
  ["Brannik", 1, ["Ironroot", "Vanguard"]],
  ["Sela", 1, ["Tidecaller", "Arcanist"]],
  ["Tovric", 1, ["Emberborn", "Duelist"]],
  ["Mirelle", 1, ["Duskveil", "Marksman"]],
  ["Okko", 1, ["Skyforged", "Warden"]],
  ["Garran", 1, ["Ironroot", "Duelist"]],
  ["Pell", 1, ["Voidtouched", "Shade"]],
  ["Ivra", 1, ["Tidecaller", "Marksman"]],
  ["Dask", 1, ["Emberborn", "Vanguard"]],
  ["Lumo", 1, ["Skyforged", "Arcanist"]],
  ["Hesk", 1, ["Duskveil", "Shade"]],
  ["Corra", 1, ["Voidtouched", "Warden"]],
  // 2-cost
  ["Fenwick", 2, ["Ironroot", "Marksman"]],
  ["Ashtorn", 2, ["Emberborn", "Warden"]],
  ["Velk", 2, ["Voidtouched", "Duelist"]],
  ["Quill", 2, ["Skyforged", "Marksman"]],
  ["Rhosyn", 2, ["Duskveil", "Arcanist"]],
  ["Marrow", 2, ["Voidtouched", "Vanguard"]],
  ["Tiber", 2, ["Tidecaller", "Duelist"]],
  ["Nysa", 2, ["Duskveil", "Warden"]],
  ["Kaeldun", 2, ["Ironroot", "Shade"]],
  ["Odrin", 2, ["Skyforged", "Vanguard"]],
  ["Saffi", 2, ["Emberborn", "Arcanist"]],
  ["Grell", 2, ["Tidecaller", "Shade"]],
  // 3-cost
  ["Morwen", 3, ["Duskveil", "Duelist"]],
  ["Isolde", 3, ["Tidecaller", "Warden"]],
  ["Taren", 3, ["Ironroot", "Arcanist"]],
  ["Cassik", 3, ["Voidtouched", "Marksman"]],
  ["Bryndle", 3, ["Skyforged", "Duelist"]],
  ["Orla", 3, ["Emberborn", "Shade"]],
  ["Zephyrine", 3, ["Skyforged", "Shade"]],
  ["Mott", 3, ["Ironroot", "Warden"]],
  ["Ilvane", 3, ["Duskveil", "Vanguard"]],
  ["Rookan", 3, ["Emberborn", "Marksman"]],
  ["Severin", 3, ["Voidtouched", "Arcanist"]],
  ["Junosark", 3, ["Tidecaller", "Vanguard"]],
  // 4-cost
  ["Aurelith", 4, ["Skyforged", "Arcanist"]],
  ["Kestrel", 4, ["Duskveil", "Marksman"]],
  ["Vossa", 4, ["Voidtouched", "Duelist"]],
  ["Thane Ardent", 4, ["Emberborn", "Vanguard"]],
  ["Nimsol", 4, ["Tidecaller", "Arcanist"]],
  ["Grimward", 4, ["Ironroot", "Warden"]],
  ["Lirael", 4, ["Duskveil", "Shade"]],
  ["Castellan", 4, ["Ironroot", "Vanguard"]],
  ["Oberra", 4, ["Tidecaller", "Marksman"]],
  ["Sivren", 4, ["Emberborn", "Duelist"]],
  // 5-cost
  ["Solenne", 5, ["Skyforged", "Warden"]],
  ["Myrrhak", 5, ["Voidtouched", "Vanguard"]],
  ["Valdis", 5, ["Ironroot", "Duelist"]],
  ["Eidra", 5, ["Tidecaller", "Shade"]],
  ["Corvane", 5, ["Duskveil", "Arcanist"]],
  ["Ysolde", 5, ["Emberborn", "Marksman"]],
  ["Atheron", 5, ["Skyforged", "Duelist"]],
  ["Halvard", 5, ["Voidtouched", "Warden"]],
];

function toId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export const DEFAULT_CHAMPIONS: ChampionDef[] = ROWS.map(([name, cost, traits]) => ({
  id: toId(name),
  name,
  cost,
  traits,
  setId: SET_ID,
  isEnabled: true,
}));

export const DEFAULT_PACK: ChampionPack = {
  id: "default",
  name: "Roll Trainer — Original Roster",
  version: "1.0.0",
  champions: DEFAULT_CHAMPIONS,
  traitColors: {
    Ironroot: "#7a9a4a",
    Tidecaller: "#3aa6c9",
    Emberborn: "#e0663a",
    Duskveil: "#8f6bd1",
    Skyforged: "#d9b84a",
    Voidtouched: "#c04a9e",
    Vanguard: "#8b98a8",
    Duelist: "#d65a5a",
    Arcanist: "#5a7de0",
    Marksman: "#5ac08a",
    Warden: "#b0905a",
    Shade: "#6a6a8a",
  },
};
