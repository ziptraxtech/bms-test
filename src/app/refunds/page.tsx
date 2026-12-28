import { LegalPage, LEGAL_CONTACT } from "@/components/LegalPage";

export const metadata = { title: "Refunds and cancellations" };

export default function RefundsPage() {
  return (
    <LegalPage title="Refunds and cancellations" intro={<>This page covers credit packs, report unlocks, audit reports and annual plans bought on ZipsureAI CyberSafe.</>}>
      <h2>Refunds are decided case by case</h2>
      <p>We do not offer automatic refunds, but we review every request fairly. Write to <a className="text-cobalt-600 hover:underline" href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a> with your account email, the Razorpay payment ID or order shown on your Billing page, and the reason. We reply within 7 working days.</p>
      <p>We take into account, for example:</p>
      <ul>
        <li>whether credits from the purchase are still unused;</li>
        <li>whether a test failed to complete because of a fault on our side;</li>
        <li>duplicate or accidental payments, which we always refund;</li>
        <li>for annual plans, how much of the plan has been used.</li>
      </ul>

      <h2>How refunds are paid</h2>
      <p>Approved refunds go back to the original payment method through Razorpay, usually within 5–7 working days of approval, depending on your bank. Any credits refunded are removed from your account. We may instead add credits back to your account if you prefer.</p>

      <h2>Failed payments</h2>
      <p>If money left your account but the purchase does not show on your Billing page, the payment did not complete. Razorpay normally returns it automatically within 5–7 working days. If it does not, contact us with the payment details.</p>

      <h2>Cancelling a plan</h2>
      <p>Annual plans do not renew automatically. You can stop using the service at any time; any refund for the unused part of a plan follows the review above.</p>
    </LegalPage>
  );
}
