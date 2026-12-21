# M Tanish

A React and TypeScript marketplace for machine embroidery designs. The Node server stores the catalog, accounts, orders, credits, and payments in SQLite by default, with Supabase PostgreSQL available for deployment. Public product images and private embroidery originals are stored separately.

## Run locally

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Home opens by default. Create an account with an email address and password. Checkout offers clearly labelled successful and failed demo payments. The seeded catalog uses generated embroidery photography. Demo downloads are ZIP archives containing a small example DST stitch file or several examples for bulk listings.

To enable the admin dashboard, copy `.env.example` to `.env`, configure an `ADMIN_EMAIL` and an `ADMIN_PASSWORD` of at least 12 characters, and restart. Sign in with that account and visit `/admin`. The server creates the administrator on first startup with these settings. Set the company logo, support details and messaging links under **Company settings**.

Use **Company settings** to update the storefront’s support details and social links. Newsletter signups are saved in the database and can be exported from the admin Overview. Customers can review eligible purchases from My Orders and optionally show a profile photo with their reviews.

## Password reset email

The Express app serves the reset form and the session API on the same origin. Configure the server with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `APP_ORIGIN` (the public HTTPS origin, without a path). Render can supply `RENDER_EXTERNAL_URL` instead. Keep the secret key on the server. Locally the default callback is `http://127.0.0.1:5173/reset-password` with the port taken from PORT.

1. In Supabase Authentication ? URL Configuration, set Site URL to the deployed marketplace origin. Add its exact `/reset-password` URL to Redirect URLs. For local testing, add the exact loopback URL with your port to your test project.
2. Under Authentication ? Email Templates ? Reset Password, use this link. The default confirmation link creates a browser session that this server-managed flow does not use.

   ```html
   <a href="{{ .RedirectTo }}#token={{ .TokenHash }}">Reset password</a>
   ```

3. Enable email authentication and configure production SMTP with link tracking disabled. Supabase controls link expiry. Restart the app after changing environment variables.
4. Once the full app is live, set the GitHub Actions repository variable `APP_ORIGIN` to its HTTPS origin and run the Pages workflow again. Verify `https://hapaniharsh.github.io/Clothing-Design-Collation-App/reset-password/` opens the marketplace reset screen. Add this URL including the trailing slash to Redirect URLs and set the server?s `PASSWORD_RESET_REDIRECT_URL` to it. Leave this override unset until the callback works.
5. Use a test marketplace account to request an email. Open the email in a private browser, set a different password and sign in. Verify that the previous password, old sessions and reused link fail. Avoid logging email links, request bodies or cookies.

The server provisions a Supabase identity for legacy accounts on first request. The existing login keeps working until a verified recovery succeeds. The server requires the identity's app_metadata.marketplace_id to match the marketplace user ID. If an existing Supabase identity conflicts, verify ownership and reconcile it administratively before retrying. Use a separate Supabase project for development.

## Production and Razorpay

```sh
npm run build
npm start
```

Serve the app over HTTPS with a persistent, backed-up `DATA_DIR`. Set `APP_ORIGIN` to the public origin and enable `COOKIE_SECURE`. Set `TRUST_PROXY` only to the number of trusted reverse proxies between the browser and the application. Keep the application and its data on the same persistent host. To install the app, use the browser’s install command on the production build over HTTPS or localhost.

Deploy the production build and Node API together at the root of the same origin. The Express server serves direct page links, the API, authenticated downloads and the Razorpay webhook.

### GitHub Pages

Use GitHub Actions as the Pages source. The workflow on `supabase-render-preview` publishes only `dist-pages/`. It stops before upload if the hosted account service is missing or misconfigured. Pages redirects to the hosted marketplace so the API and secure session cookies share one origin.

1. Deploy the same revision of `supabase-render-preview` to Render using the settings in `render.yaml`. Before replacing a SQLite deployment, back up and reconcile its accounts, orders and uploads with Supabase. Changing databases does not migrate existing records. Configure Supabase recovery as described above.
2. Verify `/api/auth/readiness` returns JSON with the exact HTTPS marketplace origin. Set the GitHub repository Actions variable `APP_ORIGIN` to that origin without a path. Keep database credentials and Supabase keys on Render.
3. Run the Pages workflow again. To reproduce its checks locally, export `APP_ORIGIN`, run `npm run build:pages -- --verify-host` and then `node tests/pages.mjs`. Set TEST_CHROME to a Chrome executable when Playwright Chromium is unavailable.

For offline catalog testing only, unset APP_ORIGIN and run `npm run build:catalog` followed by `node tests/pages.mjs`. This build deliberately disables accounts and checkout. Do not publish it as the marketplace.

Use a fresh production data directory so test accounts, orders, and wallet credits stay in the test environment. Upload real listings and original embroidery files through the admin dashboard. Seeded design listings are hidden when Razorpay is configured. Add your customer support details and review the store policy copy for your business before publishing.

Set `DEMO_PAYMENTS=false` and configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Enable automatic capture and subscribe to `payment.captured` at `/api/webhooks/razorpay`. Configure UPI and cards in your merchant account. The server verifies payment signatures and captured amounts before granting download access. Demo payments and demo credits can retrieve sample files. Test the integration with Razorpay test credentials before switching to live credentials. See the [Razorpay Standard Checkout integration guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps).

## Supabase database

SQLite is the default for local development. To use Supabase, keep the existing Node server and its sign-in system. The browser continues to call the Node API.

1. In the Supabase dashboard, open **Connect** and copy the direct PostgreSQL connection string. Use **Session pooler** if the server only supports IPv4. Set the connection string as `SUPABASE_DATABASE_URL` in the server environment or local `.env`. If your deployment needs the Supabase root certificate, point `SUPABASE_DB_CA_FILE` to that certificate. [Supabase database connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. For a new database, run `npm run db:setup` to create the private `mtanish_private` schema. For an existing store, stop writes to SQLite, back up the SQLite database and persistent `DATA_DIR`, then run `npm run db:setup -- --from-sqlite ./data/marketplace.sqlite` before first starting the app against PostgreSQL. Use the actual path if `DATA_DIR` differs. The import runs in a single transaction and requires empty destination tables.
3. Restart the server and verify sign-in, order history, wallet balances and downloads in the target environment before directing users to it. Keep the same `DATA_DIR` for uploaded images and originals, or transfer it to the deployment host.

Store the connection string only in the server?s secret settings. Keep the `mtanish_private` schema out of the Supabase Data API?s exposed schemas. The app connects directly to PostgreSQL and uses its existing account and session tables.


## Supabase file storage

The server can use a private Supabase Storage bucket for uploaded catalog images and embroidery originals. It serves images through `/uploads` and checks the current session and purchase before streaming any original.

Set `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SUPABASE_STORAGE_BUCKET=mtanish-files` in the server environment. Run `npm run storage:setup` before restarting the server. The command creates the private bucket, copies existing files from `DATA_DIR` and verifies their checksums. Keep the local copies until the application is verified. [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)

## Public preview on Render

The `render.yaml` Blueprint builds and starts the app as an HTTPS web service. connect this GitHub repository in the Render dashboard and create the Blueprint from the supabase-render-preview branch, and enter `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DATABASE_URL` and `SUPABASE_SECRET_KEY` in the service Environment settings. Use the **Session pooler** connection string when the deployment host cannot reach the direct IPv6 endpoint. Use a preview database for checkout and account testing. The preview disables demo payments, and live payments and reset emails require their separate provider settings. [Render web services](https://render.com/docs/web-services)

## Verification

Run `npm test` for the database, account, admin, payment, and download integration checks. For browser tests, run `npm run build`, install browsers with `npx playwright install chromium webkit`, then run `npm run test:browser`. The browser suite launches its own local server and uses a separate test database. Set `TEST_CHROME` to use an existing Chrome executable.

For PostgreSQL integration tests, set `TEST_POSTGRES_URL` to a fresh disposable database after running `npm run db:setup` there. Set `TEST_POSTGRES_IMPORT_URL` to a separate empty test database to run the SQLite import regression. Then run `npm test`.

## Hero artwork

The homepage uses the built-in ImageGen tool output saved at `public/media/hero-model.png`.

### Generation prompt

> Photoreal luxury Indian embroidered fashion ecommerce editorial. Transparent background full-length cutout of one adult Indian woman fashion model on a minimal dark green upholstered low stool mostly hidden by fabric, seated gracefully in 3/4 view looking camera-left with relaxed confident expression, long dark hair loosely swept back. Wearing deep emerald green silk festive lehenga and an embroidered matching blouse with long sheer sleeves, exquisite fine gold and light pistachio thread floral detail and a draped softly folded embroidered dupatta. Full head visible with a little space above, dress cascades along the floor to lower right, feet subtly visible. Fits a landscape web hero right half with pose oriented toward headline on left. Full-length, entirely isolated as a single transparent cutout, no background graphics, no text, no frame, no props aside from mostly obscured stool. Dramatic soft editorial lighting, authentic Indian couture.
