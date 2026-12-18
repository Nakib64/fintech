# Standalone Package Calculator App (Second Domain)

This folder (`calculator-site/`) is a zero-build, mobile-first calculator web app designed to be deployed on your second domain.

## How It Works
1. Customers enter a target amount on the keypad.
2. The calculator automatically matches the nearest service package whose price is greater than or equal to the typed amount (`$10.99` through `$95.99`, capping at `$95.99` Competitor Analysis & Report above `$95.99`).
3. Clicking **Pay** redirects directly to the checkout page with that selected package:
   `https://www.ashivox.net/checkout?plan=<package-id>&price=<package-price>`
4. When opened locally on `localhost`, `127.0.0.1`, or `file://`, it automatically targets `http://localhost:3000/checkout` for local end-to-end testing (or override with `?target=...`).

## Deployment Options
- **Vercel / Netlify / Cloudflare Pages / cPanel:** Upload/deploy the `calculator-site` directory as the root directory for your second domain. Zero build step or npm install is needed (`index.html` is completely self-contained).
