import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account Deletion | Listro",
  description: "How to request Listro account deletion",
};

export default function AccountDeletionPage() {
  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 20px 72px", lineHeight: 1.7 }}>
      <p style={{ color: "#2563eb", fontWeight: 700, letterSpacing: 0.4 }}>LISTRO</p>
      <h1 style={{ fontSize: 36, margin: "8px 0 12px" }}>Account Deletion Request</h1>
      <p style={{ color: "#64748b", marginBottom: 28 }}>Last updated: April 9, 2026</p>

      <p>
        You can request deletion of your Listro account and associated personal data.
      </p>

      <h2>How to request deletion</h2>
      <ol>
        <li>Open the Listro app and go to <strong>Profile</strong>.</li>
        <li>Tap <strong>Delete account</strong>.</li>
        <li>Enter your current password and confirm deletion.</li>
      </ol>

      <p>
        If you cannot access the app, contact Listro support using the official support contact listed in the app store listing and request account deletion from your registered phone number or email address.
      </p>

      <h2>What will be deleted</h2>
      <ul>
        <li>Your account profile (name, phone number, email address).</li>
        <li>Saved addresses and app notification tokens.</li>
        <li>Other personal data associated with your account, except data we must keep.</li>
      </ul>

      <h2>What may be retained</h2>
      <p>
        Some records may be retained when required for legal, tax, fraud-prevention, security, or legitimate business
        purposes (for example completed transaction/payment records). Retained data is limited to what is necessary.
      </p>

      <h2>Processing time</h2>
      <p>
        We aim to review and process verified deletion requests within 30 days.
      </p>

      <footer style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid #e5e7eb', fontSize: 12, color: '#64748b', textAlign: 'center' }}>
        <div>© {new Date().getFullYear()} Listro. All rights reserved.</div>
        <div style={{ marginTop: 4 }}>Powered by BFORA CREATIVE</div>
      </footer>
    </main>
  );
}
