import { TESTS as BMS_TESTS, type TestDef } from "../bms/suite.ts";
import { CHARGER_TESTS } from "./charger.ts";
import { BESS_TESTS } from "./bess.ts";
import { VEHICLE_TESTS } from "./vehicle.ts";
import { IOT_TESTS } from "./iot.ts";
import { PLANT_TESTS } from "./plant.ts";
import { CROSSCHECK_TESTS } from "./crosscheck.ts";
import type { ProductCode } from "../report/bin.ts";

export interface ProductDef {
  id: ProductCode;
  label: string;
  short: string;
  /** browser: Web Bluetooth in the tester's browser. agent: the Zipsure field agent on site. upload: files compared on the server. */
  runsOn: "browser" | "agent" | "upload";
  /** One line on the "New test" picker. */
  how: string;
  assetLabel: string;
  standard: string;
  tests: TestDef[];
}

export const PRODUCTS: ProductDef[] = [
  { id: "bms", label: "Battery BMS: EV, e-bus, home storage", short: "Battery BMS", runsOn: "browser", how: "Bluetooth, from this browser", assetLabel: "BPAN",
    standard: "AIS-156 Clause 6.12 pre-compliance", tests: BMS_TESTS },
  { id: "ev_charger", label: "EV charger on site", short: "EV charger", runsOn: "agent", how: "Wi-Fi and network via a field agent, plus the CMS", assetLabel: "Charger serial",
    standard: "On-site wireless and network screening, OCPP security profiles", tests: CHARGER_TESTS },
  { id: "charger_crosscheck", label: "Charger two-channel cross-check", short: "Charger cross-check", runsOn: "upload", how: "Zeflash readings vs the charger's OCPP meter values", assetLabel: "Charger serial",
    standard: "Independent-channel metering check: Zeflash sensor vs OCPP MeterValues", tests: CROSSCHECK_TESTS },
  { id: "iot_device", label: "Wi-Fi and connected devices", short: "Connected device", runsOn: "agent", how: "Solar dongles, ACs, appliances, meters, Zeflash, via a field agent", assetLabel: "Device serial",
    standard: "Consumer and field IoT baseline: ETSI EN 303 645 / TEC 31318", tests: IOT_TESTS },
  { id: "bess_ems", label: "BESS / EMS site under 50 MW", short: "BESS / EMS", runsOn: "agent", how: "Wi-Fi and network via a field agent", assetLabel: "Site or EMS asset ID",
    standard: "On-site OT network screening (below the CEA 50 MW threshold)", tests: BESS_TESTS },
  { id: "grid_plant", label: "Grid-scale BESS / solar plant (50 MW+)", short: "Grid plant", runsOn: "agent", how: "Listen-only site agent on a mirror port, never transmits", assetLabel: "Plant ID",
    standard: "Passive OT traffic assessment toward the CEA Cyber Security Regulations, 2026 (IEC 62443, IEC 62351)", tests: PLANT_TESTS },
  { id: "vehicle_can", label: "EV car or e-bus (CAN)", short: "Vehicle CAN", runsOn: "agent", how: "CAN bus, listen-only, via a field agent", assetLabel: "VIN",
    standard: "Listen-only CAN assessment: ISO 11898, SAE J1939, ISO 15765-4 / SAE J1979, ISO 14229", tests: VEHICLE_TESTS },
];

export const productOf = (id: string): ProductDef => PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];
