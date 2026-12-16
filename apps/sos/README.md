# Soup or Salad

SOS is a Vue reader and study API on a dedicated Cloudflare Worker. D1 holds study data, private R2 holds originals, and KV holds OAuth provider records. Games owns accounts and friendships. The production site is separate from this development setup.

## Production

Open [Games](https://games.byaidan.com) with your existing account. The SOS tile and [study site](https://sos.byaidan.com) use the pinned Games account and its currently accepted friendships. Production owner identity is stored in Games D1 sos_owner. Never repin it based on a mutable username alone. The service binding calls thecolorgame. The SOS Worker byaidan-sos uses separate production D1, R2 and OAuth KV resources.

Use https://sos.byaidan.com/mcp in a compatible client. The helper selects the matching environment from the SOS launch link. Only accept launches you initiated on the SOS site.

For an owner-authorized release, use the production environment on both Wrangler configs. Apply migrations before deploying and build both frontends. Keep the existing Games authentication secrets. The development commands below are separate.

## Agent uploads

For agent uploads, refresh the tool list and authorize read and contribute. Extract readable lectures into faithful Markdown with page or slide locators. Pass course, filename ending in .md and markdown to upload_source for an immediate draft. UTF-8 Markdown and text are limited to 80,000 characters per file. Split longer lectures at page boundaries. If the extraction misses important material or the original is requested, pass file directly or supply filename and content_base64. All paths accept up to 20 MiB decoded within the text limits. Native links are never stored.

For chunked base64, send independently encoded 1 MiB parts (last may be shorter) with the same course and filename. Include chunk with index starting at zero, count from 2 to 20 and lowercase hex sha256 of the complete original. Private temporary parts expire in KV after an hour. Send the last part last. Retry it after a minute if KV has not propagated earlier writes. Only a verified complete upload creates a source. Repeating the same bytes for the same user and course returns the existing source.

Check get_media_status with course using read access. Media scope adds extracted results. Queued files need a running paired PC. An authorized device session can outlive the process. Use review_import with the returned source before mapping claims and commit_import after review.

## Development sign-in

1. Register on [Games development](https://byaidan-games-dev.aidanboissonneault.workers.dev/) with the verified owner email, follow the verification link and choose aidan. The reservation checks both the account and username. The first successful capability check pins the ID in Games D1.
2. Friends must register in that same environment and have an accepted friendship with aidan. Existing production friendships do not grant development access. Open the SOS tile or [SOS development](https://byaidan-sos-dev.aidanboissonneault.workers.dev/). Sign into Games first, then return to SOS.
3. Connect a Streamable HTTP client to https://byaidan-sos-dev.aidanboissonneault.workers.dev/mcp using OAuth 2.1 with S256. Request read plus study, contribute and media as needed. In ChatGPT use the custom app connection if available in your workspace. Confirm the callback destination before allowing access. The developer-mode connection has not been tested in ChatGPT itself.
4. Start with “Use SOS to list my classes. Organize the attached notes into a draft with evidence and show me missing sections before sharing.” For practice, ask “Make five questions in SOS from my weakest concepts, save them for blind practice, and keep the answers hidden.” The connected model writes questions. The website can reuse a private question pool once the learner has generated questions.
5. Disconnect in SOS to expire browser, processor and linked app access for the current Games session. Remove the app in the client as well. All protected calls recheck the underlying Games session and accepted friendship.

## Local development

Run from the repository root after npm ci. Use Node 24. Tests use synthetic identities and an isolated local database. Never deploy the tests/local.jsonc fixture or expose it beyond loopback.

~~~powershell
npm.cmd run build -w @byaidan/sos
npm.cmd test -w @byaidan/sos
Set-Location apps/sos
../../node_modules/.bin/wrangler.cmd d1 migrations apply DB --local -c tests/local.jsonc
../../node_modules/.bin/wrangler.cmd dev -c tests/local.jsonc --port 8791 --ip 127.0.0.1
~~~

From a second terminal at the root run the following checks.

~~~powershell
node apps/sos/tests/browser.mjs
node apps/sos/tests/oauth.mjs
npm.cmd run test:workers -- accounts.test.ts
npm.cmd run deploy:check -w @byaidan/sos
~~~

The browser test covers desktop and narrow reduced-motion layouts, private R2 access, leases, review, grading and disconnect. The OAuth test registers a local client, follows consent, exercises MCP and verifies session revocation. Games Worker tests use real Better Auth with a simulated mail provider. No test should use production identities.

## Local processing

The PC can be offline while the class studies existing material. Files are shared with all eligible classmates as soon as submitted. Extracts are shared drafts. Only use authorized sources. Processing is local, but connected clients can retrieve and transmit class data to their configured models.

~~~powershell
python -m venv .wrangler/sos-python
.wrangler/sos-python/Scripts/python.exe -m pip install -r apps/sos/requirements.txt
.wrangler/sos-python/Scripts/python.exe -c "from faster_whisper import WhisperModel; WhisperModel('tiny.en', device='cpu', compute_type='int8')"
ollama pull gemma3:4b
.wrangler/sos-python/Scripts/python.exe -I -X utf8 apps/sos/processor.py --inspect path/to/authorized.pptx
~~~

For a new Windows installation run this once from the repository root. This registers the byaidan-sos URL protocol for the current user, without a startup task or a listening port.

~~~powershell
.wrangler/sos-python/Scripts/python.exe -I -X utf8 apps/sos/processor.py --install
~~~

Sign in as the moderator. Expand Media processor and select Connect this PC. Allow the browser to open the helper. A single-use ticket expires after one minute. The helper exchanges it for a credential kept only in memory. It checks for new class uploads every minute for up to 24 hours or until Games access expires. Disconnect processor revokes this session's device access immediately. The helper exits on its next authorization check. Reconnect after restarting Windows. The pairing status reflects authorization, not a live heartbeat.

Review the original and extraction. In MCP use get_media_status, begin_import with job, send_context, review_import and commit_import. The moderator must check machine-extracted claims against the original before approving them for testing. Link only confirmed duplicates. Sampled video may omit details. Treat OCR, speech and visual descriptions as fallible. Audio uses English tiny.en. Extraction bounds are 20 MiB per upload, 15 minutes and 60 sampled frames per clip, 100 PDF pages, 100 MiB expanded PPTX and about 74 KB of extracted text. Split longer sources. External links are not fetched. The helper uses isolated Python mode, sanitized child environment and temporary directories, not a full OS sandbox. Use an isolated low-privilege environment for untrusted files. Jobs are leased for 30 minutes and results are submitted per file. An interrupted job is eligible for a new lease after expiry.

## API and storage

All tool operations map to JSON POST /api/v1/{tool_name}. Signed-in browser requests require a matching Origin and X-SOS header. GET /api/v1/openapi.json, sos://api and sos://guide describe the tools. The UI uses additional session, pairing and upload routes. Processor credentials are limited to lease, file and result calls. Client applications should use MCP rather than cookies. The schema stores hierarchical labels on evidence rows and calculates mastery from personal events. It does not require a separate user account table. Evidence can be traced to originals through source and job IDs.

## Development release

Use root npm run types, typecheck, test, test:workers, test:e2e, deploy:check and deploy:check:production. The latter is a dry run. Confirm development resources and back up data before migrations. Do not redeploy production. For a new environment deploy the bridge first with SOS_LAUNCH off. The existing development configuration has it on. Never reuse the local fixture for remote deployment.

~~~powershell
node_modules/.bin/wrangler.cmd whoami
node_modules/.bin/wrangler.cmd d1 migrations apply DB --remote
npm.cmd run build
node_modules/.bin/wrangler.cmd deploy
node_modules/.bin/wrangler.cmd d1 migrations apply DB --remote -c apps/sos/wrangler.jsonc
npm.cmd run deploy:check -w @byaidan/sos
node_modules/.bin/wrangler.cmd deploy -c apps/sos/wrangler.jsonc
~~~

Set Games secrets with Wrangler only. Development uses BETTER_AUTH_URL, BETTER_AUTH_SECRET, RESEND_API_KEY, EMAIL_FROM and SOS_OWNER_EMAIL. An explicit SOS_OWNER ID takes precedence. Set SOS_ORIGIN and SOS_LAUNCH per environment. Check Games /api/sos/access and SOS /api/v1/openapi.json, /mcp, /.well-known/oauth-authorization-server and /.well-known/oauth-protected-resource/mcp. Validate anonymous denial before checking the signed-in flow.

To roll back, hide the launcher and remove SOS_ORIGIN to close the bridge, revoke SOS sessions, then restore compatible Worker versions using Wrangler deployment history. Keep both databases and R2 intact. The owner manages subsequent production releases.


## Verification on 2026-12-15

Development deployment 27c7609c-2116-4f00-b6d9-649f2f1bbf19 served the login page and both discovery endpoints. Unauthenticated API, file and MCP requests returned 401. Games advertised email login and withheld the launcher from guests. No live owner was pinned at the time of the check. Completing signup and testing the actual ChatGPT client remain outstanding.

Root typecheck, 173 unit tests, 32 Worker tests, all 53 Playwright tests and both Games deployment dry runs passed. SOS passed three domain tests, two local browser viewports, a local OAuth/MCP client test and a Wrangler dry run. The local browser tests use a fixture identity service. Games tests separately exercise the real Better Auth flow and single-use handoff with simulated verification mail.

For the media fixture, create .wrangler/speech.wav with a synthetic voice saying “The red circle represents the first stage. The blue square represents the second stage.” Run tests/media.py from the repository root with the helper interpreter and inspect .wrangler/fixture.pptx. The local test recovered both spoken sentences, slide notes, STAGE 1 at 0 seconds and STAGE 2 at 3 seconds. Vision identified the two shapes but also suggested a spurious black rectangle. This is why a moderator must check media-derived claims. There is no semantic guarantee for generated questions. Exact evidence checks and moderation complement human review.

Remaining engineering limits include per-file retries instead of segmented checkpoints, conservative line-level coverage, in-memory ranking over a class, and no automatic sandbox provision for untrusted decoders. Full imports and generated test creation are not globally idempotent. Before scaling to large classes, add per-operation replay keys, more granular evidence locators, incremental extraction checkpoints and bounded SQL ranking.
