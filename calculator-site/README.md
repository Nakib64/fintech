# Standalone Calculator App (Second Domain)

This folder (`calculator-site/`) is a zero-build, mobile-first green calculator web app designed to be deployed on your second domain.

## How It Works
1. Customers use the green calculator keypad (or quick presets) to calculate/enter their USD amount (minimum `$0.50 USD`).
2. Clicking **Pay $X.XX →** generates a unique transaction reference and redirects to:
   `https://www.ashivox.net/pay?amount=X.XX&order=...&return_url=...`
3. When opened locally on `localhost` or `127.0.0.1`, it automatically points to `http://localhost:3000/pay` for local end-to-end testing (you can also pass `?target=https://www.ashivox.net/pay` anytime).

## Deployment Options
- **Vercel / Netlify / Cloudflare Pages / cPanel:** Upload/deploy the `calculator-site` directory as the root directory for your second domain. Zero build step or npm install is needed (`index.html` is completely self-contained).
