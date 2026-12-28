import { LegalPage, LEGAL_CONTACT } from "@/components/LegalPage";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" intro={<>This policy explains what personal data ZipsureAI CyberSafe collects, why, who processes it and the rights you have under the Digital Personal Data Protection Act, 2023.</>}>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> name, email address, mobile number, account type, and for businesses the company name and GSTIN. Your EV brand and model, if you give them.</li>
        <li><strong>Tests:</strong> what you enter about the asset (asset or pack ID, site name, make, model, tester name), the readings and network observations the test collects, and the resulting report.</li>
        <li><strong>Field agents:</strong> the agent&apos;s name, operating system and version, and the results it uploads. Network scans record addresses and services of devices in the range you authorize.</li>
        <li><strong>Payments:</strong> order amount, status and Razorpay payment ID. Card, UPI and bank details go to Razorpay directly; we never see or store them.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your tests, issue and verify reports, and keep each asset&apos;s report history.</li>
        <li>To manage credits, plans, invoices and payments.</li>
        <li>To prevent abuse, for example one free test per mobile number.</li>
        <li>To contact you about your account, tests and payments. We do not sell your data or use it for third-party advertising.</li>
      </ul>

      <h2>What is public</h2>
      <p>When you unlock a full report, its QR record is public to anyone with the link: asset ID, site name, tester name, make, model and results. Your email address and mobile number are never shown on a report.</p>

      <h2>Who processes it</h2>
      <ul>
        <li><strong>Clerk</strong>: sign-in and email or phone verification.</li>
        <li><strong>Neon</strong>: the database that stores accounts and reports.</li>
        <li><strong>Vercel</strong>: hosting of the app.</li>
        <li><strong>Razorpay</strong>: payments.</li>
      </ul>
      <p>The database and app servers are currently located in the United States. These providers process data only on our instructions and under their own security commitments.</p>

      <h2>How long we keep it</h2>
      <p>Account data is kept while your account is open. Reports are kept so that their signatures and QR records keep verifying for the people who rely on them, such as buyers, insurers and regulators. Payment records are kept as long as tax and accounting law requires.</p>

      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete your personal data, withdraw consent, or nominate someone to act for you, by writing to <a className="text-cobalt-600 hover:underline" href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>. If you delete your account, we remove your personal details. Unlocked reports stay verifiable, but your name and contact details are removed from our records except where we must keep them by law. If you are not satisfied with our response, you may complain to the Data Protection Board of India.</p>

      <h2>Security</h2>
      <p>Data is encrypted in transit, access is limited to staff who need it, and every report is signed so tampering can be detected. Tell us at once at the address below if you suspect a problem with your account.</p>
    </LegalPage>
  );
}
