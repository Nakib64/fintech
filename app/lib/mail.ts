import nodemailer from "nodemailer";

export interface OrderEmailData {
  orderId: string;
  fullName: string;
  email: string;
  company?: string;
  country: string;
  address?: string;
  planName: string;
  planPrice: string;
  currency?: string;
  planCycle: string;
  paymentMethod: "stripe" | "cashapp" | "wire" | "invoice";
  features?: string[];
  isPaid?: boolean;
}

export interface ContactEmailData {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  service: string;
  details: string;
  nda: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatAmountWithCents(priceStr: string, currency: string): string {
  const cleanCurrency = currency.toUpperCase();
  if (cleanCurrency === "USD") {
    const numeric = Number(priceStr.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(numeric) && numeric > 0) {
      return `$${numeric.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USD`;
    }
    return `${priceStr} USD`;
  }
  return priceStr;
}

function formatCycleLabel(cycle: string): string {
  const trimmed = (cycle || "/project").trim();
  if (trimmed === "/project") return "/ project";
  if (trimmed === "/mo") return "/ mo";
  return trimmed.replace(/^\//, "/ ");
}

function toShortCountryLabel(country: string): string {
  const trimmed = (country || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower.includes("united states") || lower === "usa") return "US";
  if (lower.includes("united kingdom") || lower === "uk") return "UK";
  if (lower.includes("canada")) return "CA";
  if (lower.includes("australia")) return "AU";
  if (lower.includes("germany")) return "DE";
  if (lower.includes("france")) return "FR";
  if (lower.includes("united arab emirates") || lower === "uae") return "AE";
  if (lower.includes("singapore")) return "SG";
  if (trimmed.length === 2) return trimmed.toUpperCase();
  return trimmed;
}

// Create SMTP transporter if credentials exist
function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
  });
}

const COMPANY_NAME = "ASHIVOX LLC";
const COMPANY_EMAIL = process.env.COMPANY_EMAIL || "support@ashivox.net";
const COMPANY_PHONE = "+1 (505) 528-9302";
const COMPANY_REG_NUMBER = "0008132694";
const COMPANY_ADDRESS =
  "1209 Mountain Road PL NE, Ste R, Albuquerque, NM 87110, USA";

// Always reference the public HTTPS logo URL (no MIME attachment so Gmail never displays logo.png chips in preview)
const EMAIL_LOGO_URL =
  process.env.EMAIL_LOGO_URL?.trim() || "https://www.ashivox.net/logo.png";

const WORKSPACE_CTA_URL =
  process.env.NEXT_PUBLIC_SITE_URL &&
  !process.env.NEXT_PUBLIC_SITE_URL.includes("localhost")
    ? `${process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/contact`
    : "https://www.ashivox.net/contact";

/**
 * Sends a concise Order Confirmation email to the client stating our team will reach out shortly
 * (for ACH / Wire corporate invoice requests), and an alert to agency support.
 */
export async function sendInvoiceOrderEmail(data: OrderEmailData) {
  const transporter = getTransporter();
  const fromAddress =
    process.env.SMTP_FROM || `"${COMPANY_NAME}" <${COMPANY_EMAIL}>`;

  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const safeName = escapeHtml(data.fullName);
  const safeEmail = escapeHtml(data.email);
  const safeOrderId = escapeHtml(data.orderId);
  const safePlanName = escapeHtml(data.planName);
  const safePlanPrice = escapeHtml(data.planPrice);
  const safePlanCycle = escapeHtml(data.planCycle);

  const clientInvoiceHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Order Request Confirmation - ${safeOrderId}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f6f6f9; color: #1a1c1f; margin: 0; padding: 24px; }
    .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e2e6; box-shadow: 0 4px 20px rgba(0,0,0,0.04); }
    .header { background-color: #160430; padding: 26px 20px; text-align: center; }
    .header img { height: 36px; width: auto; max-width: 170px; display: inline-block; vertical-align: middle; }
    .content { padding: 32px 28px; }
    .badge { display: inline-block; padding: 4px 12px; background: #ebdcff; color: #270058; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 16px; }
    .title { margin: 0 0 12px 0; font-size: 20px; font-weight: 800; color: #1a1c1f; letter-spacing: -0.3px; }
    .message { font-size: 14px; line-height: 1.6; color: #4b4455; margin: 0 0 20px 0; }
    .summary-card { background: #f9f8fd; border: 1px solid #e7e2f5; border-radius: 12px; padding: 18px; margin: 20px 0; }
    .summary-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
    .summary-table td { padding: 7px 0; border-bottom: 1px solid #ede8f7; color: #4b4455; }
    .summary-table tr:last-child td { border-bottom: none; }
    .summary-table td:last-child { text-align: right; font-weight: 700; color: #1a1c1f; }
    .reachout-box { background: #f4efff; border-left: 3px solid #7015e2; padding: 14px 16px; border-radius: 8px; font-size: 13px; color: #270058; line-height: 1.5; margin: 24px 0 12px 0; }
    .footer { padding: 20px 24px; background: #fafafc; border-top: 1px solid #ededf1; font-size: 12px; color: #7c7487; line-height: 1.6; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <img src="${EMAIL_LOGO_URL}" alt="${COMPANY_NAME}" />
    </div>

    <div class="content">
      <span class="badge">Order Request Confirmed</span>
      <h1 class="title">Thank You, ${safeName}</h1>
      <p class="message">
        We have successfully received your order request for the <strong>${safePlanName}</strong> package.
      </p>

      <div class="summary-card">
        <strong style="color: #270058; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Request Details</strong>
        <table class="summary-table">
          <tr>
            <td>Reference ID</td>
            <td>${safeOrderId}</td>
          </tr>
          <tr>
            <td>Package</td>
            <td>${safePlanName}</td>
          </tr>
          <tr>
            <td>Amount</td>
            <td style="color: #7015e2; font-size: 14px;">${safePlanPrice} USD ${safePlanCycle}</td>
          </tr>
          <tr>
            <td>Status</td>
            <td style="color: #059669;">Pending Review</td>
          </tr>
          <tr>
            <td>Date</td>
            <td>${dateStr}</td>
          </tr>
        </table>
      </div>

      <div class="reachout-box">
        <strong>What Happens Next?</strong><br>
        Our creative executive team is reviewing your requirements and <strong>will reach out to you shortly</strong> (within 24 business hours) at <strong>${safeEmail}</strong> to finalize your project scope and kick off onboarding.
      </div>
    </div>

    <div class="footer">
      <strong>${COMPANY_NAME}</strong> (Business Reg #: ${COMPANY_REG_NUMBER}) &bull; ${COMPANY_ADDRESS}<br>
      Direct Support: <a href="mailto:${COMPANY_EMAIL}" style="color: #7015e2; text-decoration: none;">${COMPANY_EMAIL}</a> &bull; Tel: ${COMPANY_PHONE}<br>
      &copy; 2026 ${COMPANY_NAME}. All rights reserved.
    </div>
  </div>
</body>
</html>
`;

  const internalNotificationHtml = `
    <h2>New Client Order Request: ${safeOrderId}</h2>
    <p><strong>Client:</strong> ${safeName} (${safeEmail})</p>
    <p><strong>Company:</strong> ${escapeHtml(data.company || "N/A")}</p>
    <p><strong>Country:</strong> ${escapeHtml(data.country)}</p>
    <p><strong>Package:</strong> ${safePlanName} (${safePlanPrice} USD ${safePlanCycle})</p>
    <p><strong>Payment Method Preference:</strong> ${escapeHtml(data.paymentMethod)}</p>
    <p><strong>Date:</strong> ${dateStr}</p>
  `;

  if (!transporter) {
    console.log(
      `[SMTP SIMULATION] Transporter not configured. Confirmation email recorded for ${data.email}: ${data.orderId}`
    );
    return { success: true, simulated: true, orderId: data.orderId };
  }

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: data.email,
      subject: `[${COMPANY_NAME}] Order Request Confirmation - ${data.orderId}`,
      html: clientInvoiceHtml,
    });

    await transporter.sendMail({
      from: fromAddress,
      to: COMPANY_EMAIL,
      subject: `[NEW ORDER] ${data.orderId} - ${data.fullName} (${data.planPrice} USD)`,
      html: internalNotificationHtml,
    });

    return { success: true, simulated: false, orderId: data.orderId };
  } catch (error) {
    console.error("[SMTP Error] Failed to send order email:", error);
    return {
      success: false,
      error: (error as Error).message,
      orderId: data.orderId,
    };
  }
}

/**
 * Sends a clean, modern Stripe payment confirmation receipt matching the ASHIVOX LLC
 * minimalist card design, with zero MIME attachments so inbox previews stay clean.
 */
export async function sendPurchaseConfirmationEmail(data: OrderEmailData) {
  const transporter = getTransporter();
  const fromAddress =
    process.env.SMTP_FROM || `"${COMPANY_NAME}" <${COMPANY_EMAIL}>`;

  const upperDateStr = new Date()
    .toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
    .toUpperCase();

  const safeName = escapeHtml(data.fullName);
  const safeEmail = escapeHtml(data.email);
  const safeOrderId = escapeHtml(data.orderId);
  const safePlanName = escapeHtml(data.planName);
  const safeCompany = data.company ? escapeHtml(data.company) : "";
  const safeCountry = escapeHtml(data.country);
  const currencyCode = (data.currency || "USD").toUpperCase();

  const formattedHeroAmount = escapeHtml(
    formatAmountWithCents(data.planPrice, currencyCode)
  );
  const formattedCycle = escapeHtml(formatCycleLabel(data.planCycle));
  const methodDisplay =
    data.paymentMethod === "cashapp" ? "CASH APP PAY" : "STRIPE (3D SECURE)";
  const railSubtitle =
    data.paymentMethod === "cashapp"
      ? "Cash App Pay"
      : "Stripe Secure Checkout";
  const shortCountry = toShortCountryLabel(data.country);
  const customerDisplay = shortCountry
    ? `${safeName.toUpperCase()} (${escapeHtml(shortCountry)})`
    : safeName.toUpperCase();

  const clientPurchaseHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Payment Confirmed - ${safeOrderId}</title>
</head>
<body style="margin: 0; padding: 28px 14px; background-color: #f3f7fc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; -webkit-font-smoothing: antialiased;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border: 1px solid #dde6f0; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);">
    <!-- Top Card Header Bar -->
    <tr>
      <td style="padding: 18px 22px; background-color: #f8fafd;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="28%" style="font-size: 1px; line-height: 1px;">&nbsp;</td>
            <td width="44%" align="center" valign="middle">
              <div style="display: inline-block; background-color: #160430; padding: 7px 14px; border-radius: 8px;">
                <img src="${EMAIL_LOGO_URL}" alt="${COMPANY_NAME}" height="20" style="height: 20px; width: auto; max-width: 130px; display: block; border: 0;" />
              </div>
            </td>
            <td width="28%" align="right" valign="middle" style="text-align: right;">
              <div style="font-size: 9px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; white-space: nowrap;">
                <span style="color: #2dd4bf;">&#9679;</span> ORDER ID:
              </div>
              <div style="font-size: 11px; font-weight: 700; color: #475569; margin-top: 2px; white-space: nowrap;">
                ${safeOrderId}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Inner Receipt Card Container -->
    <tr>
      <td style="padding: 0 14px 14px 14px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #fbfdff; border: 1px solid #e5edf6; border-radius: 12px;">
          <tr>
            <td style="padding: 32px 26px 26px 26px; text-align: center;">
              <!-- PAID Status Pill -->
              <span style="display: inline-block; padding: 5px 14px; background-color: #ecfdf9; border: 1px solid #99e2d8; border-radius: 9999px; color: #0f766e; font-size: 11px; font-weight: 700; letter-spacing: 0.7px; text-transform: uppercase;">
                &#10003; PAID
              </span>

              <!-- Greeting -->
              <h1 style="margin: 18px 0 8px 0; font-size: 26px; font-weight: 400; color: #1e293b; letter-spacing: -0.4px; line-height: 1.25;">
                Thank you, ${safeName}!
              </h1>

              <!-- Large Hero Settlement Amount -->
              <div style="margin: 6px 0 12px 0; line-height: 1.15;">
                <span style="font-size: 38px; font-weight: 800; color: #0f172a; letter-spacing: -1px;">${formattedHeroAmount}</span>
                <span style="font-size: 13.5px; font-weight: 500; color: #64748b; margin-left: 3px;">${formattedCycle}</span>
              </div>

              <!-- Confirmation Subtitle -->
              <p style="margin: 0 auto; max-width: 350px; font-size: 13.5px; line-height: 1.55; color: #475569;">
                Your <strong>${safePlanName}</strong> package has been activated via ${railSubtitle}.
              </p>

              <!-- Horizon Divider -->
              <div style="height: 1px; background-color: #e2e8f0; background: linear-gradient(90deg, rgba(226,232,240,0) 0%, #93c5fd 50%, rgba(226,232,240,0) 100%); margin: 26px 0 18px 0;"></div>

              <!-- 2-Column Receipt Details Grid -->
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="text-align: left; border-collapse: separate; border-spacing: 0;">
                <tr>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      ORDER REF
                    </div>
                    <div style="font-size: 12.5px; font-weight: 600; color: #0f172a;">
                      ${safeOrderId}
                    </div>
                  </td>
                  <td width="4%" style="font-size: 1px;">&nbsp;</td>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      DATE
                    </div>
                    <div style="font-size: 12.5px; font-weight: 600; color: #0f172a;">
                      ${upperDateStr}
                    </div>
                  </td>
                </tr>

                <tr>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      PACKAGE
                    </div>
                    <div style="font-size: 12px; font-weight: 600; color: #0f172a; line-height: 1.35;">
                      ${safePlanName.toUpperCase()}
                    </div>
                  </td>
                  <td width="4%" style="font-size: 1px;">&nbsp;</td>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      METHOD
                    </div>
                    <div style="font-size: 12.5px; font-weight: 600; color: #0f172a;">
                      ${methodDisplay}
                    </div>
                  </td>
                </tr>

                <tr>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      CUSTOMER
                    </div>
                    <div style="font-size: 12px; font-weight: 600; color: #0f172a; line-height: 1.35;">
                      ${customerDisplay}
                    </div>
                  </td>
                  <td width="4%" style="font-size: 1px;">&nbsp;</td>
                  <td width="48%" valign="top" style="padding: 10px 0; border-bottom: 1px solid #e6edf5;">
                    <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; margin-bottom: 3px;">
                      EMAIL
                    </div>
                    <div style="font-size: 12px; font-weight: 600; color: #0f172a; word-break: break-all;">
                      ${safeEmail}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Workspace Ready CTA -->
              <p style="margin: 26px 0 16px 0; font-size: 13px; line-height: 1.5; color: #334155;">
                Your production team and studio brief portal are ready.<br />
                Launch your workspace.
              </p>

              <a href="${WORKSPACE_CTA_URL}" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 11px 24px; border-radius: 8px; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);">
                Launch website &rarr;
              </a>

              <!-- Minimal Footer -->
              <div style="margin-top: 22px; font-size: 10.5px; color: #64748b; line-height: 1.65;">
                Securely processed. <a href="mailto:${COMPANY_EMAIL}" style="color: #475569; text-decoration: none;">${COMPANY_EMAIL}</a><br />
                &copy; 2026 ${COMPANY_NAME}.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const internalAlertHtml = `
    <h2>New Paid Order Confirmed: ${safeOrderId}</h2>
    <p><strong>Package:</strong> ${safePlanName} (${formattedHeroAmount} ${formattedCycle})</p>
    <p><strong>Client:</strong> ${safeName} (${safeEmail})</p>
    <p><strong>Company:</strong> ${safeCompany || "N/A"}</p>
    <p><strong>Country:</strong> ${safeCountry}</p>
    <p><strong>Payment Rail:</strong> ${escapeHtml(railSubtitle)} (Settled)</p>
    <p><strong>Date:</strong> ${upperDateStr}</p>
    <p><strong>Action Required:</strong> Set up client Google Drive / Frame.io workspace and reach out within 2&ndash;4 hours.</p>
  `;

  if (!transporter) {
    console.log(
      `[SMTP SIMULATION] Purchase confirmation email recorded for ${data.email}: ${data.orderId}`
    );
    return { success: true, simulated: true, orderId: data.orderId };
  }

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: data.email,
      subject: `[${COMPANY_NAME}] Payment Confirmed: ${data.planName} (Order #${data.orderId})`,
      html: clientPurchaseHtml,
    });

    await transporter.sendMail({
      from: fromAddress,
      to: COMPANY_EMAIL,
      subject: `[PAID ORDER] ${data.orderId} - ${data.fullName} (${formattedHeroAmount} via ${railSubtitle})`,
      html: internalAlertHtml,
    });

    return { success: true, simulated: false, orderId: data.orderId };
  } catch (error) {
    console.error(
      "[SMTP Error] Failed to send purchase confirmation email:",
      error
    );
    return {
      success: false,
      error: (error as Error).message,
      orderId: data.orderId,
    };
  }
}

/**
 * Sends a contact / project discovery notification.
 */
export async function sendContactInquiryEmail(data: ContactEmailData) {
  const transporter = getTransporter();
  const fromAddress =
    process.env.SMTP_FROM || `"${COMPANY_NAME}" <${COMPANY_EMAIL}>`;

  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const safeService = escapeHtml(data.service);

  const clientHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Project Inquiry Received</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f6f6f9; color: #1a1c1f; margin: 0; padding: 24px;">
  <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e2e6;">
    <div style="background-color: #160430; padding: 26px 20px; text-align: center;">
      <img src="${EMAIL_LOGO_URL}" alt="${COMPANY_NAME}" style="height: 36px; width: auto; max-width: 170px; display: inline-block; vertical-align: middle;" />
    </div>
    <div style="padding: 32px 28px;">
      <h2 style="margin: 0 0 12px 0; font-size: 20px; color: #1a1c1f;">Thank You for Reaching Out, ${safeName}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #4b4455; margin: 0 0 20px 0;">
        We received your project brief for <strong>${safeService}</strong>. Our executive creative producer will review your specifications and reach out to you within <strong>2 business hours</strong>.
      </p>
      <div style="background: #f9f8fd; border: 1px solid #e7e2f5; border-radius: 12px; padding: 18px; margin: 20px 0;">
        <strong style="color: #270058; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Inquiry Summary</strong>
        <p style="margin: 8px 0 4px 0; font-size: 13px; color: #4b4455;"><strong>Service:</strong> ${safeService}</p>
        <p style="margin: 4px 0; font-size: 13px; color: #4b4455;"><strong>Bilateral NDA:</strong> ${data.nda ? "Requested" : "Standard Agency SLA"}</p>
      </div>
    </div>
    <div style="padding: 20px 24px; background: #fafafc; border-top: 1px solid #ededf1; font-size: 12px; color: #7c7487; line-height: 1.6; text-align: center;">
      <strong>${COMPANY_NAME}</strong> (Business Reg #: ${COMPANY_REG_NUMBER}) &bull; ${COMPANY_ADDRESS}<br>
      Direct Support: <a href="mailto:${COMPANY_EMAIL}" style="color: #7015e2; text-decoration: none;">${COMPANY_EMAIL}</a> &bull; Tel: ${COMPANY_PHONE}
    </div>
  </div>
</body>
</html>
  `;

  const agencyHtml = `
    <h2>New Project Discovery Submission</h2>
    <p><strong>Name:</strong> ${safeName}</p>
    <p><strong>Email:</strong> ${safeEmail}</p>
    <p><strong>Company:</strong> ${escapeHtml(data.company || "N/A")}</p>
    <p><strong>Phone:</strong> ${escapeHtml(data.phone || "N/A")}</p>
    <p><strong>Service:</strong> ${safeService}</p>
    <p><strong>Bilateral NDA:</strong> ${data.nda ? "Yes" : "No"}</p>
    <p><strong>Details:</strong><br>${escapeHtml(data.details)}</p>
  `;

  if (!transporter) {
    console.log(
      `[SMTP SIMULATION] Contact inquiry recorded from ${data.email}`
    );
    return { success: true, simulated: true };
  }

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: data.email,
      subject: `[${COMPANY_NAME}] Project Intake Confirmation - ${data.name}`,
      html: clientHtml,
    });

    await transporter.sendMail({
      from: fromAddress,
      to: COMPANY_EMAIL,
      subject: `[NEW INQUIRY] ${data.name} - ${data.service}`,
      html: agencyHtml,
    });

    return { success: true, simulated: false };
  } catch (error) {
    console.error("[SMTP Error] Failed to send contact email:", error);
    return { success: false, error: (error as Error).message };
  }
}
