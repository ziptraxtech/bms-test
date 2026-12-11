import { TESTS as BMS_TESTS, type TestDef } from "../bms/suite.ts";
import { CHARGER_TESTS } from "./charger.ts";
import { BESS_TESTS } from "./bess.ts";
import { VEHICLE_TESTS } from "./vehicle.ts";
import type { ProductCode } from "../report/bin.ts";

export interface ProductDef {
  id: ProductCode;
  label: string;
  short: string;
  /** browser: Web Bluetooth in the tester's browser. agent: the Zipsure field agent on site. */
  runsOn: "browser" | "agent";
  assetLabel: string;
  standard: string;
  tests: TestDef[];
}

export const PRODUCTS: ProductDef[] = [
  { id: "bms", label: "EV battery BMS", short: "Battery BMS", runsOn: "browser", assetLabel: "BPAN",
    standard: "AIS-156 Clause 6.12 pre-compliance", tests: BMS_TESTS },
  { id: "ev_charger", label: "EV charger on site", short: "EV charger", runsOn: "agent", assetLabel: "Charger serial",
    standard: "On-site wireless and network screening, OCPP security profiles", tests: CHARGER_TESTS },
  { id: "bess_ems", label: "BESS / EMS site under 50 MW", short: "BESS / EMS", runsOn: "agent", assetLabel: "Site or EMS asset ID",
    standard: "On-site OT network screening (below the CEA 50 MW threshold)", tests: BESS_TESTS },
  { id: "vehicle_can", label: "EV car or e-bus (CAN)", short: "Vehicle CAN", runsOn: "agent", assetLabel: "VIN",
    standard: "Listen-only CAN assessment: ISO 11898, SAE J1939, ISO 15765-4 / SAE J1979, ISO 14229", tests: VEHICLE_TESTS },
];

export const productOf = (id: string): ProductDef => PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];
