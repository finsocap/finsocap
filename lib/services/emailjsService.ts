import emailjs from "@emailjs/browser";

const SERVICE_ID = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || "";
const PUBLIC_KEY = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || "";
const APPROVAL_TEMPLATE_ID = process.env.NEXT_PUBLIC_EMAILJS_APPROVAL_TEMPLATE_ID || "";
const REJECTION_TEMPLATE_ID = process.env.NEXT_PUBLIC_EMAILJS_REJECTION_TEMPLATE_ID || "";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface EmailSendResult {
  sent: boolean;
  error?: string;
}

function validateConfig(templateId: string): string | null {
  if (!SERVICE_ID || !PUBLIC_KEY || !templateId) {
    return "EmailJS credentials are missing. Please configure NEXT_PUBLIC_EMAILJS_* environment variables.";
  }
  return null;
}

function validateRecipient(email?: string): string | null {
  const trimmed = (email || "").trim();
  if (!trimmed) return "Partner email address is missing.";
  if (!EMAIL_REGEX.test(trimmed)) return `Invalid recipient email address: ${trimmed}`;
  return null;
}

export async function sendPartnerApprovalEmail(params: {
  toEmail?: string;
  toName: string;
  partnerId: string;
}): Promise<EmailSendResult> {
  const configErr = validateConfig(APPROVAL_TEMPLATE_ID);
  if (configErr) return { sent: false, error: configErr };

  const recipientErr = validateRecipient(params.toEmail);
  if (recipientErr) return { sent: false, error: recipientErr };

  try {
    await emailjs.send(
      SERVICE_ID,
      APPROVAL_TEMPLATE_ID,
      {
        to_email: params.toEmail!.trim(),
        to_name: params.toName.trim() || "Partner",
        partner_id: params.partnerId,
        company_name: "FinSoCap",
        support_email: "support@finsocap.com",
        website: "https://finsocap.com",
      },
      { publicKey: PUBLIC_KEY }
    );
    return { sent: true };
  } catch (err: any) {
    console.warn("[EmailJS] Approval email failed:", err);
    return { sent: false, error: err?.text || err?.message || "EmailJS delivery failed" };
  }
}

export async function sendPartnerRejectionEmail(params: {
  toEmail?: string;
  toName: string;
  partnerId: string;
  rejectionReason: string;
}): Promise<EmailSendResult> {
  const configErr = validateConfig(REJECTION_TEMPLATE_ID);
  if (configErr) return { sent: false, error: configErr };

  const recipientErr = validateRecipient(params.toEmail);
  if (recipientErr) return { sent: false, error: recipientErr };

  try {
    await emailjs.send(
      SERVICE_ID,
      REJECTION_TEMPLATE_ID,
      {
        to_email: params.toEmail!.trim(),
        to_name: params.toName.trim() || "Partner",
        partner_id: params.partnerId,
        rejection_reason: params.rejectionReason.trim(),
        support_email: "support@finsocap.com",
        website: "https://finsocap.com",
      },
      { publicKey: PUBLIC_KEY }
    );
    return { sent: true };
  } catch (err: any) {
    console.warn("[EmailJS] Rejection email failed:", err);
    return { sent: false, error: err?.text || err?.message || "EmailJS delivery failed" };
  }
}

