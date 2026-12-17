# OptixData

Ten UK industry directories, one for each Optix brand that doesn't have one yet. They're built the same way as ScaffoldData and SolicitorData: firms come from the free Companies House bulk files, plus owners, filed accounts, charges and each firm's own website. They all run on **one shared engine and one data pipeline**.

| Site | Folder | Optix brand | Who's in (from Companies House) | Who to check a firm with |
|---|---|---|---|---|
| SocialCareData | `sites/care` | CareOptix | SIC 87900, 87200; names with *children's home*, *residential care* or *care home* | Ofsted / CIW / Care Inspectorate / RQIA |
| HaulageData | `sites/fleet` | FleetOptix | SIC 49410, 49420; names with *haulage*, *haulier*, *road transport* | Operator licence register (Traffic Commissioners) |
| BuilderData | `sites/build` | BuildOptix | SIC 41201; names with *builders* or *building contractors* | FMB, CHAS, SafeContractor, Constructionline |
| WasteData | `sites/waste` | WasteOptix | SIC 38110–38320, 39000; names with *waste*, *recycling* or *skips* | EA / NRW / SEPA / NIEA waste carrier registers |
| RecruiterData | `sites/agency` | AgencyOptix | SIC 78200; names with *recruitment*, *staffing*, *personnel* or *resourcing* | Gangmaster licence register (Fair Work Agency), REC, APSCo |
| CleaningData | `sites/clean` | CleanOptix | SIC 81210–81299; names with *cleaning* or *cleaners* (not dry cleaners) | BICSc, CSSA |
| FacilitiesData | `sites/facility` | FacilityOptix | SIC 81100; names with *facilities management* or *FM services* | IWFM, CHAS, Gas Safe |
| FireData | `sites/fire` | FireOptix | No SIC code of its own: names with *fire protection*, *fire safety*, *fire alarms* and similar | BAFE, FIRAS, LPCB, NSI, SSAIB |
| LettingsData | `sites/property` | PropertyOptix | SIC 68310; names with *lettings* or *estate agents* (not residents' management companies) | Redress schemes, Rent Smart Wales, Scottish Letting Agent Register |
| SecurityData | `sites/secure` | SecureOptix | SIC 80100; names with *security services*, *guarding* or *door supervisors* (not cyber security) | SIA approved contractors and licence holders |
| ScaffoldData | `sites/scaffold` | ScaffoldOptix | SIC 43991; names with *scaffold*, *scaffolding* or *scaffolders* (moved here from dboxx1/scaffolddata, Dec 2026; has the cost calculator) | NASC, CISRS cards |

Each site runs on its own `.uk` domain (registered at Cloudflare, Dec 2026). Change a name or domain in the site's `site.config.mjs` (`name`, `slug`, `url`, `email`).

## How it works

- **`engine/`**: the site builder. It started as ScaffoldData's `build.mjs` (ported from SolicitorData), so every section is here: directory, firm pages, towns, regions, rankings, consolidation, borrowing, market moves, the monthly Market Index, datasets, Data Explorer, API & MCP, badges and the dashboard. Industry wording is held in `⟪tokens⟫`, and everything specific to an industry comes from the site's config.
- **Design: SolicitorData's.** The framed-grid look (mono labels, bracket buttons, corner ticks, decode headings, the register character field), the homepage with six feature cards, the top bar and collapsible sidebar, the dashboard's Ask box, the search page and firm profiles with a Score were all ported from SolicitorData (its design commits after 12 December, applied three-way onto the engine). Law-only features (prices, practice areas, SRA and Land Registry research, talent, guides, reports) were left out. The Score uses an accreditation named on the firm's website where SolicitorData uses published prices.
- **Colour.** Each site's `color` becomes CSS variables (`brandCss` in `engine/config.mjs`): an accent for light mode (at least 4.5:1 on white), a brighter one for dark mode, and a four-stop gradient fanning out from the brand hue, in place of SolicitorData's green and orange-to-mint mix. Green still means good (active, checks passed).
- **Firm page layout.** `engine/src/fx.js` lays each firm page out (the same code runs in the browser on the data-driven firm page). At build time it runs in worker threads (`engine/src/fx-worker.mjs`, one per CPU; `FX_WORKERS=0` runs it in-process), so the biggest site builds in about two minutes.
- **`sites/<id>/site.config.mjs`**: one file per industry. It sets who's in (SIC codes and name rules), the wording (nouns, which regulator to check with, tips, about-page limits), accreditations and services the crawler looks for, brand colour and the Optix call to action. Every site has its own `data/` and `wrangler.jsonc`.
- **`build.mjs`**: fills the engine's tokens with one site's wording and builds it. `node build.mjs --site care` writes `sites/care/dist/`. Add `--preview` for a claude.ai preview build, or `--snapshot` to save the month's Index figures. With no data yet, it writes a holding page so deploys don't fail.
- **`tools/ch-pull.mjs`**: **one** pass over the Companies House company file (about 500 MB) and the owners file sorts every company into every site it belongs to. A company can be in more than one site. The accounts pull also reads each file once for all sites. Registers of charges come from the Companies House API, each site with its own key, in parallel jobs (see below).

ScaffoldData and SolicitorData stay in their own repos for now. `test/scaffold.config.mjs` describes ScaffoldData as an engine config; `test/parity.sh` proved the engine built ScaffoldData exactly as its own repo does, before the SolicitorData restyle (so it no longer matches).

## First run

1. **Add each site's Companies House API key as a secret** (Settings → Secrets and variables → Actions), for registers of charges. Each site has its own live application on the Companies House developer hub (CareData, HaulageData, ...), each with one REST key called "<Site> charges". Copy each key into the secret named for the site:

   | Site | Secret | Site | Secret |
   |---|---|---|---|
   | SocialCareData | `CH_API_KEY_CARE` | CleaningData | `CH_API_KEY_CLEAN` |
   | HaulageData | `CH_API_KEY_FLEET` | FacilitiesData | `CH_API_KEY_FACILITY` |
   | BuilderData | `CH_API_KEY_BUILD` | FireData | `CH_API_KEY_FIRE` |
   | WasteData | `CH_API_KEY_WASTE` | LettingsData | `CH_API_KEY_PROPERTY` |
   | RecruiterData | `CH_API_KEY_AGENCY` | SecurityData | `CH_API_KEY_SECURE` |

   Each site reads its charges in its own job, at about 500 requests every 5 minutes (the limit is 600 per key), for up to 50 minutes a night. The tool also waits whenever Companies House says fewer than 60 requests are left in the window. A site with no key of its own falls back to `CH_API_KEY`; with neither, its charges are skipped. Companies House bans applications that try to get round the limit, so keep one key per site and don't raise the request rate.
2. **Run "Companies House data"** from the Actions tab. The first run downloads both bulk files and fills every `sites/*/data/`, so allow up to two hours. After that it runs nightly at 03:23.
3. Optionally run **"Accounts backfill"** to read the last 36 months of filed accounts, and **"Firm websites"** to find each firm's site. The websites job runs weekly on Sundays anyway.
4. **Cloudflare** (Optix account): each site is a Worker connected to this repo (Workers Builds), named after its slug (`caredata`, `haulagedata`, ...). Its settings are at the top of `sites/<id>/wrangler.jsonc`.
   - **Production branch is `holding`**: a "coming soon" page, noindex, on the Worker's workers.dev address.
   - **Preview Builds are on**: every push to `main` (code changes and the nightly data) updates each site's **`main` Preview**, the full site on its own stable workers.dev URL, still noindex.
   - **Addresses** (account subdomain `optix-a9c.workers.dev`): production is `https://<worker>.optix-a9c.workers.dev`, and the `main` Preview is `https://main-<worker>.optix-a9c.workers.dev`, e.g. `main-caredata.optix-a9c.workers.dev`.
   - **Build budget:** the Optix account is on the Workers free plan: one build at a time, 20 minutes per build, 3,000 build minutes a month. Each nightly data commit rebuilds all 10 Previews one after another (about an hour in all, HaulageData the longest at about 10 minutes), so the nightly job uses roughly 1,500 to 2,000 minutes a month. Workers Paid ($5 a month) gives 6,000 minutes and 6 builds at once.
   - **To push a site live:** set `live: true` in its `site.config.mjs` (drops noindex), switch the Worker's production branch from `holding` to `main`, and add the custom domain under the Worker's Domains tab.

## What only the API has: the fill

**"Companies House API fill"** (`.github/workflows/api-fill.yml`, run by hand) reads, site by site with each site's own key, what the bulk files don't have. In each site's job the readers run one after another, so a key is never used twice at once, and the job stops after the minutes given and keeps what it read. Run it again to carry on: each reader skips firms it has already read.

| Reader | Writes | What it keeps |
|---|---|---|
| `tools/charges-pull.mjs` | `data/charges.json` | registers of charges (secured borrowing), holders only when they're organisations |
| `tools/insolvency-pull.mjs` | `data/insolvency.json` | cases (liquidation, administration, CVA, receivership) and their dates, for firms in an insolvency status; not the practitioners |
| `tools/officers-pull.mjs` | `data/officers.json` | each active firm's officers: name, role, appointed, resigned. No dates of birth, nationality, occupation, addresses or officer ids |
| `tools/accounts-api.mjs` | `data/accounts.json` (+ `accounts-api.json`, checked) | the two latest electronically filed accounts of firms the bulk files didn't give us; years we already have are never replaced |

They share `tools/ch-api.mjs` (one queue per key, 0.5 s apart, pausing when the main API says fewer than 60 requests are left in its window, retrying 429s, 5xx and 403s). The first fill of every site is about 400,000 requests (officers are most of it): at a key's ~100 a minute, HaulageData alone is about 18 hours. Run that while the repo is public (Actions minutes are free for public repos); on GitHub Free's 2,000 minutes a month a private repo can't afford it.

**Switches.** The nightly charges read and the weekly website crawl only run on schedule when the repository variables `CHARGES_NIGHTLY` and `WEB_CRAWL` are `on` (Settings > Secrets and variables > Actions > Variables); a run started by hand always runs. Officers are re-read after `OFFICERS_DAYS` (default 120).

**On the pages.** Firm pages show "Who runs <firm>" (current officers with roles and how long they've served, past officers folded away), creditors, retained profits and a profit and loss table when the accounts include one, director changes in the timeline, and a directors FAQ. Market moves has new directors, directors leaving (counted, not named) and insolvencies. Firms in liquidation, administration, a voluntary arrangement or receivership aren't listed anywhere (directory, rankings, towns, explorer, search), but each has a page: static when the file budget has room after every live firm, otherwise drawn by the data-driven page. Their pages lead with the insolvency card and drop the Score, market position and promo; static ones are in the sitemap, and Market moves links to them.

## Websites and phones: registers and search

The weekly crawl (`web-crawl.yml`) finds a firm's site by trying addresses made from its name, and only accepts one
whose pages show the firm's company number (or registered postcode and name). Two more ways in, both feeding
`data/web-seeds.json`, which the crawler tries first:

| Source | Tool and workflow | What it adds |
|---|---|---|
| CQC register (SocialCareData) | `tools/cqc-pull.mjs`, `cqc.yml` (monthly, 4th) | Matched by company number: CQC provider ID, phone, website, and each registered service with beds and latest rating (`data/cqc.json`). The CQC website counts without the company number check. Shown in the CQC card on firm pages. |
| Google search (Serper) | `tools/web-search.mjs`, `web-search.yml` (by hand) | For established firms with no site yet (2+ years old, more than micro accounts), biggest first: up to 4 possible sites each, which must pass the usual check. One credit per firm; each firm is searched once (`data/web-search.json`). Key: the `SERPER_API_KEY` secret. |

## Size and Cloudflare's file limit

Cloudflare Workers allow 20,000 files per site on the free plan and 100,000 on the paid plan. If a site has more live firms than fit, the build gives static pages to the best-documented firms. The rest open in one data-driven firm page (`/firm/?n=…`), and the build log says how many. The default budget is 19,500 files. Set `fileCap` in a site's config, or the `FILE_CAP` environment variable in Workers Builds, to `99000` on the paid plan.

The first pull logs each site's firm count and warns if a `firms.json` gets near GitHub's 100 MB file limit. Builders, letting agents and recruiters are the big ones. BuilderData starts with commercial contractors only (41201): adding domestic builders (41202) would multiply its size, so check the first counts before widening it.

## Day to day

```
npm ci
node tools/ch-pull.mjs --site care               # pull one site (downloads the bulk files)
node build.mjs --site care                       # build sites/care/dist
node build.mjs --site care --preview             # build sites/care/preview (under 512 files)
node tools/web-crawl.mjs --site care --firm 01234567   # try the website finder on one firm
node test/ch-sample.mjs                          # check who each site keeps, on sample companies
FX_PROF=1 node build.mjs --site care             # time the firm page layout (FIRM_LIMIT=N or FX_ONLY=<number> to narrow it)
```

**Adding an industry:** copy a folder in `sites/`, edit its `site.config.mjs` and `wrangler.jsonc`, and run the Companies House job. RetailOptix is in Optix Group's product list but has no marketing site yet, so it isn't here.

## What's not done yet

- **Calculators.** ScaffoldData's scaffold hire calculator is in the engine (`calc` in a config), but the new sites have none yet, so their calculator pages and links are switched off.
- **Regulator data.** Each site says who to check a firm with and links to the register, but doesn't yet pull it. The obvious next datasets are Ofsted's and CQC's provider lists (care), operator licences (haulage), waste carrier registers (waste), the gangmaster licence register (agency), the SIA's approved contractors (security), and Rent Smart Wales and the Scottish Letting Agent Register (lettings). Each config's `check.note` says which one.
- **Blog, paid reports and pricing pages** (SolicitorData's) aren't in the engine.
- **Website data.** Until the weekly website crawl has run, website, logo and accreditation figures read 0, the homepage logo strip is hidden, and no firm gets the Score's 15 website or 15 accreditation points.
