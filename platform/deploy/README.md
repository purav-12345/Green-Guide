# Free Green Guide portfolio deployments

These profiles use GitHub Pages, Tailscale Personal, Render Free, MongoDB Atlas M0, and Vercel Hobby. The source repository is `purav-12345/Green-Guide`. Use `main` as the application branch. Keep the portfolio project personal and non-commercial for Vercel Hobby.

## 1. GitHub Pages portfolio

The static source is `platform/portfolio/`. Publish its contents to the root of `gh-pages` and select that branch and `/ (root)` in **Settings → Pages**. This page includes a captioned recording, a system diagram, offline benchmarks, and source links. It does not require a running application or database.

## 2. On-request Tailscale link

On the Docker machine you intend to keep running, install Tailscale and authenticate with your Personal account. Enable Funnel and HTTPS certificate support in that tailnet when prompted. From the project root, run `bash platform/deploy/share-demo.sh start`. The script starts a dedicated Compose project, waits for health, and prints the HTTPS Funnel URL. Keep the machine awake during the interview. Run `bash platform/deploy/share-demo.sh stop` when finished. This stops Green Guide’s Funnel mapping and the Compose services while preserving the demo's volumes.

The script binds the web port to loopback and leaves MongoDB, Express, and the legacy Flask service on the internal Docker network. Use the fresh demo volumes and sample inputs for public demonstrations. A Funnel URL created on a temporary development host only works while that host is running.

## 3. Render Free interactive site and backend

Create an **M0 Free** Atlas cluster in a region near your Render service. Create a database user with `readWrite` scoped to `green_guide_demo`. Add the outbound CIDRs listed for your Render service to the Atlas IP access list. Copy the Atlas `mongodb+srv://` driver connection string into Render’s private `MONGO_URL` environment variable. The Atlas IP ranges and database user are project setup, and the password never belongs in Git.

In Render create a Blueprint from this repository and branch. `render.yaml` declares **one Free web service**. If the setup offers a paid plan, select **Free** before deploying. The Docker build exports the Next storefront as static files, which Express serves alongside the API, and runs the polling Python worker in the same container. The API health check is `/api/v1/health`, the operations page is `/operations/`, and the site home is `/`. The deployed service's `onrender.com` origin serves both the full hosted demo and the backend for Vercel.

The hosted profile keeps jobs, baskets, and content-addressed model artifacts in Atlas across container restarts. Shoppers can run the real OCR and pack pipeline on supplied public sample fixtures. The full Compose profile accepts private uploads and includes the legacy household, pantry, and history app. The hosted demo limits write requests and retains guest data for up to 30 days. Render’s Free service sleeps after 15 minutes of inactivity. Give the first request time to wake it up. Atlas M0 has a 512 MB data and index limit. All budgets and prices in this demo are historical or simulated.

## 4. Vercel Hobby frontend

Import the repository under a personal Hobby workspace. Set **Framework Preset** to **Next.js**, **Root Directory** to `platform`, and the **Production Branch** to `main`. Set `GREEN_GUIDE_API_URL` in Vercel's Production environment to the HTTPS origin of the backend, with no `/api` suffix. The backend can use an on-demand Tailscale Funnel or a hosted service such as Render. Set this variable in Vercel's Preview environment as well if you want pull request builds. Use a separate demo backend for previews if they need to test writes.

In the backend's `GREEN_GUIDE_PUBLIC_HOST`, add the Vercel production hostname with no scheme. If you use Clerk, add the full Vercel production origin to the backend's `CLERK_AUTHORIZED_PARTIES`. The browser calls `/api/v1` on its current storefront domain and Vercel forwards it to the backend, including the guest session cookie. For Tailscale, keep the Docker machine and Funnel running while visitors use the interactive demo.

## Verification after publication

1. Open the portfolio from a signed-out browser and play the walkthrough with captions.
2. On both Render and Vercel, search for oats, compare a pack, add it to a basket, apply a budget plan, and prepare the retailer list. Reload and confirm the basket persists in the same browser session.
3. In the storefront's scan panel, run the sample barcode and PDF. A matched product and a price with its source page should appear.
4. For the Funnel link, verify from a second device outside the tailnet, then use the HTTPS address shown by Tailscale when sharing.

## Clerk sign-in

Configure these environment variables on the Express service or in the Compose project’s local `.env` file. Keep secrets out of git.

- `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` must come from the same Clerk application.
- `CLERK_AUTHORIZED_PARTIES` is a comma-separated list of complete trusted frontend origins, such as `https://your-demo.example`. Include the exact HTTPS address used by the browser.
- For Compose weekly-list sync, set `GREEN_GUIDE_WEEKLY_BRIDGE_SECRET` to the same random secret on Express and the legacy Flask service. Compose forwards it to both services. The browser never receives this secret.

For a public demo use a Clerk application configured for the final public origin. The storefront supports guest shopping without Clerk credentials. With Clerk enabled, the first signed-in weekly visit attaches the unlinked guest workspace on that browser to the account. The storefront guest basket and signed-in basket remain separate.
