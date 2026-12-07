# OncoRecords (Health Records)

A web app for oncologists. Photograph or upload a patient's reports. Claude reads each one, pulls out the key facts with the exact source line, and the doctor approves them. Approved facts build a case summary, a timeline and a list of flags (possible errors, inconsistencies, missing tests).

The AI never writes to the patient record on its own. Every fact passes through the doctor first.

## How a visit works

1. Doctor opens the patient (or adds a new one).
2. Taps **Upload or take photo** and adds pathology, imaging, labs, prescriptions or RT plans.
3. Claude Sonnet reads each report and returns facts like `Ki-67: 70%`, each with its source quote and a confidence score.
4. Doctor checks the facts against **View original**, edits anything wrong and taps **Approve**.
5. **Generate summary** sends only approved facts to Claude Opus. The summary cites its sources. Click any `src` chip to jump to the fact.
6. Every action lands in `audit_log`.

## Setup (about 15 minutes)

### 1. Supabase
1. Create a project at supabase.com. For data residency, pick the Singapore or Mumbai region.
2. Go to **SQL Editor** and run `supabase/migrations/0001_init.sql`, then `0002_handwritten.sql`. This creates the tables, the security rules and a private `reports` storage bucket.
3. Go to **Authentication > Users > Add user** and create the doctor's account. Turn off public sign-ups under **Authentication > Providers > Email**.

### 2. Environment
```bash
cp .env.example .env.local
# fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
# leave ANTHROPIC_API_KEY empty to start in Demo AI mode
```

### 3. Run
```bash
npm install
npm run dev
```
Open http://localhost:3000 and sign in.

### 4. Deploy to Cloudflare Workers

The app runs on Cloudflare Workers through the OpenNext adapter (`@opennextjs/cloudflare`).

**Cloudflare dashboard > Workers & Pages > Create > Import a repository**
1. Pick this GitHub repo.
2. Build command: `npx opennextjs-cloudflare build`
3. Deploy command: `npx opennextjs-cloudflare deploy`
4. **Build variables** (Settings > Build > Variables). The build bakes `NEXT_PUBLIC_*` values into the app:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. **Runtime secret** (Settings > Variables and Secrets, type Secret):
   - `ANTHROPIC_API_KEY`. Leave unset for Demo AI mode.
6. Every push to `main` now redeploys.

Then in **Supabase > Authentication > URL Configuration**, set Site URL to your `*.workers.dev` URL.

Manual deploy from your laptop: `npx wrangler login`, then `npm run deploy`.
Local Worker test: copy `.dev.vars.example` to `.dev.vars`, then `npm run preview`.

**Cloudflare notes**
- Photos are resized in the browser before upload. Workers cannot run native image libraries like sharp.
- There is no proxy/middleware file. Pages check login on the server, and a small client component keeps the session fresh. Node middleware is experimental on Workers.
- Cache Components are off. They are not fully supported on Workers yet, and every page here is per-doctor anyway.
- On the Workers Free plan, a request gets 10 ms of CPU time. Waiting on Claude does not count toward that, but large PDFs being encoded might. If extraction fails with a CPU limit error, move to the $5/month Paid plan.

## Handwritten prescriptions

Most input is a handwritten oncology prescription pad. The extraction step handles this in four ways:

- **Two columns:** reads both the history column (C/C, HPE, IHC, treatment so far) and the Rx column.
- **Shorthand:** knows local oncology abbreviations (NACT, ALND, BCS, #, cGy, ypT0, -ve/+ve).
- **Alternative readings:** when a number or word reads two ways, the fact shows "Could also read: ...". One tap picks the right reading.
- **Secondhand facts:** results the doctor copied onto the pad from another report get a `noted` tag. The summary flags key results with no original report on file.

The summary step separates a misreading from a writing error. A flag on a handwritten fact says "check the original: misread or writing error".

## Demo AI mode

With no `ANTHROPIC_API_KEY`, every upload returns the same de-identified sample breast cancer case. The sample includes a planted dose typo, so you can show the full flow (review, approve, summary, flags) at no cost. A yellow **Demo AI** badge shows in the header. Add the key to switch to real reading.

## Test accuracy before the pilot

```bash
mkdir -p eval/reports    # add 50+ de-identified reports
ANTHROPIC_API_KEY=sk-... npm run eval
```
This writes `eval/results.csv`. Ask the oncologist to mark each fact correct or wrong and to list missed facts. Aim for 95%+ fact accuracy before real patients. The `eval/` folder is in `.gitignore` so reports never reach GitHub.

## Project map

| Path | What it does |
|---|---|
| `supabase/migrations/0001_init.sql` | Tables, row-level security, storage bucket |
| `src/lib/ai/prompts.ts` | Extraction and summary instructions (versioned) |
| `src/lib/ai/schemas.ts` | Zod schemas, also sent to Claude as tool schemas |
| `src/lib/ai/claude.ts` | Model calls, image resizing, demo mode |
| `wrangler.jsonc`, `open-next.config.ts` | Cloudflare Workers config |
| `src/app/actions.ts` | Server actions: upload, extract, review, summarise, audit |
| `src/app/patients/[id]/` | Patient page: upload, report review, summary panel |
| `scripts/eval-extraction.ts` | Batch accuracy test |

## Design rules

- **Doctor approves first.** Summaries use verified facts only.
- **Sources for every claim.** Facts store the exact quote and page. Summary items cite fact IDs.
- **Nothing is overwritten.** Raw model output stays in `documents.raw_extraction`. Summaries keep every version.
- **Errors are visible.** A failed or invalid AI response marks the report as Failed, with a retry button.
- **Typos are kept as written.** The model records `10 cGy` as written, lowers its confidence and leaves the flag to the summary step.

## Hospital rollout (phase 2)

- Add `hospitals` and `memberships (user_id, hospital_id, role)` tables. Add `hospital_id` to each table and switch the policies from `doctor_id = auth.uid()` to hospital membership.
- Roles: oncologist (full), registrar (upload and review), admin (users only, no clinical data).
- Move extraction to a background queue (Supabase Edge Functions or Inngest) for batch uploads.
- Add patient consent capture and a data processing agreement with the hospital.
- Store files in the region the hospital requires.
