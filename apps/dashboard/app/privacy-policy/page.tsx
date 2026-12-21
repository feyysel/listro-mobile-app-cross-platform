import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | Listro",
  description: "Listro privacy policy",
};

export default function PrivacyPolicyPage() {
  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 20px 72px", lineHeight: 1.7 }}>
      <p style={{ color: "#2563eb", fontWeight: 700, letterSpacing: 0.4 }}>LISTRO</p>
      <h1 style={{ fontSize: 36, margin: "8px 0 12px" }}>Privacy Policy</h1>
      <p style={{ color: "#64748b", marginBottom: 28 }}>Last updated: April 9, 2026</p>

      <p>
        Listro ("we", "our", "us") provides shoe cleaning pickup, delivery, and order tracking services.
        This Privacy Policy explains what information we collect, how we use it, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account information:</strong> name, phone number, email address, and password (stored securely in hashed form).</li>
        <li><strong>Order information:</strong> pickup/return address, order items, service details, order status, and delivery updates.</li>
        <li><strong>Payment information:</strong> payment method, amount, transaction reference, and payment receipt images you submit for verification. We do not store full card numbers.</li>
        <li><strong>Notifications:</strong> device/browser push tokens used to send order and service updates you opt into.</li>
        <li><strong>Support and usage data:</strong> basic app/device and log information needed to operate, secure, and troubleshoot the service.</li>
      </ul>

      <h2>How we use information</h2>
      <ul>
        <li>To create and manage your account.</li>
        <li>To process, clean, deliver, and track orders.</li>
        <li>To verify payments and prevent fraud or abuse.</li>
        <li>To send order status and service notifications.</li>
        <li>To provide support and improve service reliability and safety.</li>
      </ul>

      <h2>How we share information</h2>
      <p>
        We share information only as needed to operate Listro: with staff assigned to your order (such as managers,
        operators, and delivery partners), and with service providers used for hosting, storage, and notifications.
        We do not sell your personal information.
      </p>

      <h2>Data retention and security</h2>
      <p>
        We keep information for as long as needed to provide the service, meet legal/accounting obligations, resolve
        disputes, and enforce our agreements. We use reasonable technical and organizational measures to protect data,
        but no system can be guaranteed 100% secure.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>You can update profile information in the app.</li>
        <li>You can control notification permissions in your device/browser settings.</li>
        <li>You can request account deletion as described on our <a href="/account-deletion">Account Deletion</a> page.</li>
      </ul>

      <h2>Children</h2>
      <p>
        Listro is not intended for children under 13, and we do not knowingly collect personal information from children.
      </p>

      <h2>Contact</h2>
      <p>
        For privacy questions or requests, contact Listro support through the contact details shown in the app.
      </p>

      <footer style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid #e5e7eb', fontSize: 12, color: '#64748b', textAlign: 'center' }}>
        <div>© {new Date().getFullYear()} Listro. All rights reserved.</div>
        <div style={{ marginTop: 4 }}>Powered by BFORA CREATIVE</div>
      </footer>
    </main>
  );
}
