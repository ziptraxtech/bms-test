import Link from "next/link";
import { LegalPage, LEGAL_ENTITY } from "@/components/LegalPage";

export const metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" intro={<>These terms apply to anyone who creates an account on ZipsureAI CyberSafe, runs a test, buys credits or a plan, or relies on a Zipsure report. By creating an account you accept them.</>}>
      <h2>1. What the service is</h2>
      <p>CyberSafe runs security and fitness checks on battery packs, EV chargers, connected devices, energy-storage sites, grid plants and vehicles, and issues signed reports with a public QR record. Checks run in your browser (Bluetooth), on a Zipsure field agent you install, or on files you upload.</p>
      <p>A Zipsure report is a point-in-time field assessment of the asset as it was tested. It is not a type approval, certification, CEA cyber audit or an entry in the government Battery Pack Aadhaar registry, and it does not guarantee that the asset is free of other vulnerabilities. Where a result depends on information you or a manufacturer declared, the report says so.</p>

      <h2>2. Authorization to test</h2>
      <p>You may only test devices, networks, plants and vehicles that you own, or that you have the owner&apos;s written permission to test. You confirm this before every test. Testing without permission may be an offence under the Information Technology Act, 2000. You are responsible for that permission and for any effect a test has on the asset; follow the on-screen safety notes, especially on live plants and vehicles.</p>

      <h2>3. Your account</h2>
      <ul>
        <li>Give accurate details. One account per person or organisation, and one account per mobile number.</li>
        <li>Keep your sign-in and any field-agent pairing codes private. Activity from your account or its paired agents is treated as yours.</li>
        <li>We may suspend an account that tests without authorization, abuses the free test, tries to forge or tamper with reports, or interferes with the service.</li>
      </ul>

      <h2>4. Reports and the public record</h2>
      <p>Reports are signed with Zipsure&apos;s key so anyone can check that they have not been altered. When you unlock a full report, its QR link becomes public: anyone with the link or the QR code can see the asset ID, site name, tester name, make and model, the results and earlier reports for the same asset. Do not enter information in those fields that you do not want shown. Altering a report, or presenting a simulated or limited report as a full live test, is not allowed.</p>

      <h2>5. Prices and payment</h2>
      <p>Prices are shown on the Billing page in Indian rupees, excluding GST unless stated. Payments are processed by Razorpay. Each live test uses one credit; simulator runs and sample sessions are free. Annual plans run for 12 months from purchase, do not renew automatically, and a plan bought before the current one ends starts when it ends. Refunds follow the <Link className="text-cobalt-600 hover:underline" href="/refunds">refund policy</Link>.</p>

      <h2>6. Field agent and software</h2>
      <p>The field agent is provided for running Zipsure tests on assets you are authorized to test. Network tests connect only to the address range you authorize for that test. Grid-plant and vehicle tests only listen, except where a test step asks you to confirm an active check. Do not use it, or the service, against assets you are not authorized to test.</p>

      <h2>7. Liability</h2>
      <p>The service is provided with reasonable care and skill, but on an &quot;as is&quot; basis. To the extent the law allows, {LEGAL_ENTITY} is not liable for indirect or consequential loss, or for loss caused by tests run without authorization or against the safety notes, and its total liability for any claim is limited to the amount you paid for the test or purchase concerned.</p>

      <h2>8. Changes and law</h2>
      <p>We may update these terms; the date at the top shows the latest version, and material changes are shown in the app before they apply. These terms are governed by the laws of India, and the courts at Gurugram, Haryana have jurisdiction.</p>
    </LegalPage>
  );
}
