# Event Calendar

Build a product for a client who wants relevant events. A user can tell the calendar what they like, set attendance and availability constraints, rate a suggestion, and add events to an agenda.

## Open this starter from Slack

1. Sign in to GitHub with your own school-approved account and open the starter link from Slack.
2. Partner A selects **Use this template → Create a new repository** and creates one **public** repository for the pair or trio. Teammates watch the setup. Partner A shares the team repo link and invites every teammate through **Settings → Collaborators**. Each teammate accepts with their own account.
3. On Day 1, each student opens **Code → Local → HTTPS** in the **team repository** and copies its clone URL. In Terminal, replace the example URL and folder name with your team’s values.

   ```sh
   git clone https://github.com/TEAM-OWNER/TEAM-REPO.git
   cd TEAM-REPO
   ```

4. Run the starter locally. Each student creates an individual branch such as `day-1/fern-first-change` and uses approved Claude Code (`claude`) or the GitHub Copilot CLI backup (`copilot`) to make one visible change. Open the pull request against your **team repository’s `main`**. Have a teammate review your diff and run the branch locally or open its Vercel preview when available, then merge.

In your Build Log, save the team repository link and your own pull request. Add the deployed app link on Day 2.

## Run on your own laptop

Install Node.js 24 LTS, open the folder containing this README in Terminal, then run:

```sh
npm ci
npm test
npm start
```

The current starter reports **26 passing tests and 0 failures**. Open the address printed by `npm start`, normally `http://127.0.0.1:3000`. If port 3000 is busy, stop the earlier server with **Ctrl+C** or run `PORT=3001 npm start` if that port is free. The local server uses SQLite and creates `.classroom/data.sqlite` automatically. The classroom sample works offline with Node 24.

## Try the complete example

1. Click **Try private demo**. Keep the classroom catalog for your first search.
2. Enter an interest such as `robotics`, save your preferences, and click **Suggest an event**. Open the explanation, rate the offer, then start a fresh round. Adding an event to your agenda and rating it are separate actions.
3. Try a different weekday or attendance requirement. Use MIT or Stanford for real listings. A status message identifies the classroom sample when a live service is unavailable. **Export .ics** downloads your saved agenda.

## Tuesday: test a shared room

Your instructor hosts the team's live link (Vercel with a Neon database), so there is nothing to set up. To host it yourself, import the repository into Vercel with the **Other** framework preset, connect one Neon Postgres database, set `DATABASE_URL` as a server-side secret for **Production**, then redeploy. Keep credentials out of the public repo, browser code, screenshots and Build Log, and use fictional aliases and data.

Open the live link twice: on two laptops, or on one laptop in a normal window and a private (incognito) window. Each window signs in separately. Working solo? Do both sides yourself, or ask your reviewer or instructor to join.

1. In the first window, select **Create account**, use a fictional alias and classroom-only password, and leave the room-code box empty to create a room. Copy the generated code; share it only with your partner or reviewer.
2. In the second window, create **a separate** account on the same link using the same room code. Both open the shared room panel. The group can choose Arts, Science or Community.
3. In the first window, change the room choice and click **Save room choice**. The second window shows the new value without refreshing; check the separate room activity list for the alias, action and time. Reverse roles and record three changes. Refresh and confirm the latest value still appears.
4. Save an individual preference and sign in as a different learner. Individual inputs stay private. Room members can see the shared choice and general activity descriptions.

**Private demo** uses this browser tab and works for Day 1. On Day 2, use separate accounts in the same room on the Neon-backed deployment for the shared activity test. Each local server has its own SQLite file.

## Build your feature across the week

Pick a different feature for each teammate. This track has three starting points: `first-choice`, `online-plan`, `short-visit`. The feature files are in `src/features/`. Use one personal branch and pull request per day. Keep your own Build Log and demo the feature you changed.

| Day | Your work | Evidence to keep |
| --- | --- | --- |
| Monday | Name your user. Make one visible, useful change to the feature they will use. | Your commit and reviewed pull request. |
| Tuesday | Read the code behind your feature. Write a failing test, then implement one change that makes the user’s choice survive reload. Check a second alias and show room activity. | Your failing and passing test results and the partner review. |
| Wednesday | Read the feedback code. Write a failing test, then make one change that connects feedback to the next suggestion. Hold the inputs fixed and try opposite ratings. Have a classmate try your feature without coaching. | Your failing and passing test results, the controlled comparison, and the partner review. |
| Thursday | Demo your feature, adapt it to the new request, and explain one decision and one test. | Your pull request and test, one release tag for the team, and an app link or recording with run instructions. |

Follow the [individual workshop instructions](exercises/README.md) and [database walkthrough](docs/storage.md). Use `node exercises/check.mjs 1 first-choice` for the first feature checkpoint. Substitute your feature ID and day number (1–3). These checks build on earlier days and report the first unfinished exercise. Run `npm test` again before asking your teammate to review.

## Where the pieces live

| File | Role |
| --- | --- |
| `public/index.html`, `public/track.mjs`, `public/track.css` | The track’s page, user interactions and appearance. |
| `src/features/`, `public/student-feature.mjs` | Individual feature exercises and their interface. |
| `src/track.mjs`, `src/bandit.mjs` | Track decisions and the contextual recommendation model. |
| `src/service.mjs`, `src/storage.mjs` | Account sessions, room membership, saved records and action history. |
| `server.mjs`, `api/classroom.mjs`, `vercel.json` | The local web server and the deployed API. |

`src/event-feeds.mjs` reads two public event feeds and `data/classroom-events.json` supplies the repeatable classroom catalog.

[Create a repository from a GitHub template](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template) · [Vercel Git deployment](https://vercel.com/docs/git) · [Connect Neon to Vercel](https://neon.com/docs/guides/vercel-overview)
