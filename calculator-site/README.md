# Standalone Cash App Payment Entry (Second Domain)

This folder (`calculator-site/`) is a zero-build, dark-themed payment entry page designed to be deployed on your second domain.

## How It Works
1. Customers enter their **Full Name** and choose a USD amount from the **Amount (USD)** dropdown (`$10.99` through `$599.99`, amounts only).
2. Clicking **Continue to payment** redirects to:
   `https://www.ashivox.net/pay?amount=XX.XX&name=...&order=...`
3. On `/pay`:
   - **Mobile devices** automatically launch the Cash App authorization flow directly.
   - **Desktop browsers** show only the live 10-second auto-refreshing Cash App QR scanner (with automatic settlement detection).
4. When opened locally on `localhost`, `127.0.0.1`, or `file://`, it automatically targets `http://localhost:3000/pay` for local end-to-end testing (or override with `?target=...`).

## Deployment Options
- **Vercel / Netlify / Cloudflare Pages / cPanel:** Upload/deploy the `calculator-site` directory as the root directory for your second domain. Zero build step or npm install is needed (`index.html` is completely self-contained).
