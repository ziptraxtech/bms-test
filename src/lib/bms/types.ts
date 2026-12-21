/** Vehicle category for traction packs; S = stationary: home storage or inverter-UPS. */
export type Category = "L" | "M" | "N" | "S";
export type TestOutcome = "pass" | "warn" | "fail" | "na";
export type VerdictName = "FIT" | "CONDITIONAL" | "UNFIT";
export type Grade = "A" | "B" | "C" | "D";

export interface Telemetry {
  packVoltage: number; // V
  current: number; // A, negative = discharge
  soc: number | null; // %
  cycles: number;
  nominalAh?: number;
  remainingAh?: number;
  manufactureDate?: string; // YYYY-MM-DD as reported by the BMS
  protectionBits: number;
  fetState: number | null; // bit0 charge on, bit1 discharge on
  cells: number[]; // V
  temps: number[]; // °C
  hardware?: string;
}

export interface Disclosure {
  chipset: string;
  profiles: string;
  services: string;
  pairingMethod: string;
  commands: string;
}

/** What the tester's device observed. The server turns this into test results. */
export interface Observations {
  deviceName: string;
  simulated: boolean;
  simulatorProfile?: string;
  services: string[];
  connectedWithoutPairing: boolean;
  dataReadWithoutAuth: boolean;
  dataChannelError?: string;
  configModeAccepted: boolean | null; // null = no config channel for this protocol
  mosCommandAccepted: boolean | null; // null = not probed
  mosSkippedReason?: string;
  dfuServiceExposed: boolean;
  defaultConfig: boolean;
  disclosure: Disclosure;
  telemetry: Telemetry | null;
}

export interface TestResult {
  id: number;
  outcome: TestOutcome;
  note: string;
}

export interface Uniformity {
  score: number | null;
  spreadMv: number | null;
  label: "Consistent" | "Suspect" | "Likely mixed" | null;
  outliers: boolean[];
}

export interface Evaluation {
  results: TestResult[];
  grade: Grade;
  verdict: VerdictName;
  uniformity: Uniformity;
}
