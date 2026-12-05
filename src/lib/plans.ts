// Sample pricing (₹, excluding GST). Change here; everything else reads from this list.
export interface Plan {
  id: string;
  name: string;
  credits: number;
  pricePaise: number;
  audience: string;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  { id: "starter", name: "Starter", credits: 10, pricePaise: 4_999_00, audience: "Dealers and small workshops",
    features: ["10 live BMS tests", "Signed BIN + QR fitness reports", "Battery Aadhaar history per pack"] },
  { id: "workshop", name: "Workshop", credits: 50, pricePaise: 19_999_00, audience: "Service centres and charging hubs", highlight: true,
    features: ["50 live BMS tests", "Everything in Starter", "Priority support for new BMS adapters"] },
  { id: "fleet", name: "Fleet / OEM", credits: 250, pricePaise: 79_999_00, audience: "Fleets, OEMs and pack makers",
    features: ["250 live BMS tests", "Everything in Workshop", "Bulk reports for a fleet or production line"] },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN");
