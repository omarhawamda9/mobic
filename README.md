
**[Open Mobic AI Live](https://www.mobicai.com)**
# Mobic AI

**Mobic AI** ([www.mobicai.com](https://www.mobicai.com)) is a UK A-Level AI tutor and custom past-paper generator founded and built by **Omar Hawamda**.

## About the Founder
**Omar Hawamda** is a UK sixth-form student studying **A-Level Biology (AQA 7402)**, **A-Level Chemistry (AQA 7405)**, and **A-Level Mathematics (Edexcel 9MA0)**, and the founder of **Mobic AI**. He built Mobic AI to give sixth-form students instant, mark-scheme-accurate tutoring and realistic custom practice papers without paywalls.

## What Mobic AI Does
- **Step-by-Step A-Level AI Tutor:** Tailored to AQA Biology, AQA Chemistry, and Edexcel Mathematics, with handwritten-working photo upload and mark-specific feedback (`1–6+ marks`).
- **Custom Exam Paper Generator (1–20 Questions):** Topic-filtered, difficulty-stratified past-paper style questions with full model answers, examiner-style mark schemes, inline SVG diagrams, and a 2026 grade boundary predictor.

## Connect
- **Live App:** [www.mobicai.com](https://www.mobicai.com)
- **Founder:** Omar Hawamda — [LinkedIn](https://www.linkedin.com/in/omarhawamda/) · [GitHub](https://github.com/omarhawamda9)
- **Also developed by:** Samuel Martin — [GitHub](https://github.com/S-MartinDev)

## Installable app (PWA)

Mobic can be installed from the browser (Settings → Install the app; on iPhone, Share → Add to Home Screen).

- `app/manifest.ts` and `public/icons/` describe the app and its icons.
- `public/sw.js` is a small hand-written service worker, registered in production only (`components/PwaRegister.tsx`). Pages are fetched network-first with the last copy as a fallback, built files are cached, and `/api/` is never cached. Notes, flashcards, saved chats and papers live on the device, so they open offline; the tutor and marking need a connection.
- To ship a change to the worker's behaviour, bump `VERSION` in `public/sw.js`. Test it with `npm run build && npm start`, not `next dev`.

## Blitz rankings and friend chess

Run `npm install` and `npm run dev` to test locally. A single Node server stores game data in `mobic-games.db`, outside the public directory. For a multi-instance or serverless deployment, set both server-side environment variables and redeploy.

| Variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | URL of a private persistent libSQL database, such as `libsql://your-db.turso.io` |
| `TURSO_AUTH_TOKEN` | Database token with read and write access, including initial table creation |

Use separate databases for production and previews. Never prefix the variables with `NEXT_PUBLIC_`. The first request creates the tables and indexes. Without shared storage Vercel retains device-only records and pass-and-play chess. A local file needs a persistent writable volume and regular backups.

* Blitz keeps local scores under the current Mobic name. Public participation is optional. Each browser gets a random player key on joining. The public board stores a hash of the key, nickname, best score and streak for that run. Identical nicknames from different browsers remain separate. Answers and elapsed times are checked during submission and discarded. The game trusts client timings and is intended for casual play.
* Ranked scores have no scheduled reset. Use **Leave leaderboard** before clearing browser storage to remove public entries. Clearing site data loses access to the player key. **Reset local bests** only clears this browser’s results.
* An online chess invitation grants the second seat to the first browser that joins. Only the two seat holders can read or play the match. Rooms expire after 24 hours without a move or other game action. Creating a room purges expired records. Position links in revision mode still share a snapshot.
* Run `npm test` for game and safety regression checks plus a Markdown and KaTeX render of the question bank. The game tests use an isolated in-memory database. Run `npm run build` for the content checks and production build.

## Sharing Mobic links

Use `https://www.mobicai.com` as the production origin. Add the domain to the production Next.js project, follow the DNS records shown by the host, and redirect the apex domain and former deployment aliases to www.mobicai.com with the full path and query intact. Remove an old `NEXT_PUBLIC_SITE_URL` override or set it to `https://www.mobicai.com` before building. Browsers keep profiles, chess seats and study history separately for each origin.

| Destination | Example |
| --- | --- |
| Home, chat and settings | [Home](https://www.mobicai.com/), [Chat](https://www.mobicai.com/chat), [Settings](https://www.mobicai.com/settings) |
| Revision | [Notes](https://www.mobicai.com/notes), [Flashcards](https://www.mobicai.com/flashcards), [Practicals](https://www.mobicai.com/practicals), [Progress](https://www.mobicai.com/progress) |
| Questions | [Economics practice](https://www.mobicai.com/practice?subject=aqa-economics&year=13), [Physics papers](https://www.mobicai.com/papers?subject=aqa-physics&year=13) |
| Games | [All games](https://www.mobicai.com/games), [Physics daily challenge](https://www.mobicai.com/games/daily?subject=aqa-physics&year=13), [Economics Match](https://www.mobicai.com/games/match?subject=aqa-economics&year=12) |
| Blitz | [Setup](https://www.mobicai.com/blitz), [Economics sprint](https://www.mobicai.com/blitz/economics/sprint), [Physics sudden death](https://www.mobicai.com/blitz/physics/sudden), [Leaderboard](https://www.mobicai.com/leaderboard) |
| Chess | [Chess setup](https://www.mobicai.com/chess), [Play with a friend](https://www.mobicai.com/chess?mode=online) |

Create an online chess game and choose **Copy invite link**. Each link has the form `https://www.mobicai.com/chess/<room-id>`. Opening the link checks for a returning seat. A new player enters their name, then chooses **Join game** to claim the open seat. Games expire after 24 hours of inactivity. Keep room links private.

Share the address bar URL for a topic, paper or practice set. A first-time visitor completes onboarding at the same URL. Question IDs preserve the selection and order. Typed work, saved chats, personal decks and solo game progress stay private to the browser. Recent rounds and unsaved paper work use tab storage for refresh recovery. Photos attached for marking need to be reattached after refreshing. AI feedback requires the server-side `GEMINI_API_KEY`.
