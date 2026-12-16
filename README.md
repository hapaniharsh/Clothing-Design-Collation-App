# M Tanish

A React and TypeScript marketplace for machine embroidery designs. The Node server stores the catalog, accounts, orders, credits, and payments in SQLite. Public product images and private embroidery originals are stored separately.

## Run locally

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Home opens by default. Create an account with an email address and password. Checkout offers clearly labelled successful and failed demo payments. The seeded catalog uses generated embroidery photography. Demo downloads are ZIP archives containing a small example DST stitch file or several examples for bulk listings.

To enable the admin dashboard, copy `.env.example` to `.env`, configure an `ADMIN_EMAIL` and an `ADMIN_PASSWORD` of at least 12 characters, and restart. Sign in with that account and visit `/admin`. The server creates the administrator on first startup with these settings. Set the company logo, support details and messaging links under **Company settings**.

Use **Company settings** to update the storefront’s support details and social links. Newsletter signups are saved in SQLite and can be exported from the admin Overview. Customers can review eligible purchases from My Orders and optionally show a profile photo with their reviews.

## Password reset email

To enable password reset email, set `RESEND_API_KEY`, set `PASSWORD_RESET_FROM` to a sender on your verified Resend domain, and set `APP_ORIGIN` to the exact public origin, such as `https://your-marketplace.example`. Restart the server after changing these settings. Customers can request a link under **Forgot password?** on the sign-in page. Reset links expire after 30 minutes. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)

## Production and Razorpay

```sh
npm run build
npm start
```

Serve the app over HTTPS with a persistent, backed-up `DATA_DIR`. Set `APP_ORIGIN` to the public origin and enable `COOKIE_SECURE`. Set `TRUST_PROXY` only to the number of trusted reverse proxies between the browser and the application. Keep the application and its data on the same persistent host. To install the app, use the browser’s install command on the production build over HTTPS or localhost.

Deploy the production build and Node API together at the root of the same origin. The Express server serves direct page links, the API, authenticated downloads, and the Razorpay webhook. GitHub Pages can publish static assets, but this build requires a running Node server and a persistent disk. It also uses root-relative API, asset, and service worker paths. [GitHub Pages hosting documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

This repository uses SQLite and server-managed sessions. A Supabase deployment would require a separate database and auth migration and verification of its access policies and redirect URLs. Keep external credentials in the server environment.

Use a fresh production data directory so test accounts, orders, and wallet credits stay in the test environment. Upload real listings and original embroidery files through the admin dashboard. Seeded design listings are hidden when Razorpay is configured. Add your customer support details and review the store policy copy for your business before publishing.

Set `DEMO_PAYMENTS=false` and configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Enable automatic capture and subscribe to `payment.captured` at `/api/webhooks/razorpay`. Configure UPI and cards in your merchant account. The server verifies payment signatures and captured amounts before granting download access. Demo payments and demo credits can retrieve sample files. Test the integration with Razorpay test credentials before switching to live credentials. See the [Razorpay Standard Checkout integration guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps).

## Verification

Run `npm test` for the database, account, admin, payment, and download integration checks. For browser tests, run `npm run build`, install Chromium with `npx playwright install chromium`, then run `npm run test:browser`. The browser suite launches its own local server and uses a separate test database. Set `TEST_CHROME` to use an existing Chrome executable.

## Hero artwork

The homepage uses the built-in ImageGen tool output saved at `public/media/hero-model.png`.

### Generation prompt

> Photoreal luxury Indian embroidered fashion ecommerce editorial. Transparent background full-length cutout of one adult Indian woman fashion model on a minimal dark green upholstered low stool mostly hidden by fabric, seated gracefully in 3/4 view looking camera-left with relaxed confident expression, long dark hair loosely swept back. Wearing deep emerald green silk festive lehenga and an embroidered matching blouse with long sheer sleeves, exquisite fine gold and light pistachio thread floral detail and a draped softly folded embroidered dupatta. Full head visible with a little space above, dress cascades along the floor to lower right, feet subtly visible. Fits a landscape web hero right half with pose oriented toward headline on left. Full-length, entirely isolated as a single transparent cutout, no background graphics, no text, no frame, no props aside from mostly obscured stool. Dramatic soft editorial lighting, authentic Indian couture.
