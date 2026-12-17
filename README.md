# 0→1

your life as a game. daily quests, xp, levels, ranks, and the long-term goals they're all for.

i built this for myself because every habit app i tried, i'd fall off in a week. this one doesn't punish you for falling off. it notices, goes easy for a few days, and gets you back.

<p>
  <img src="docs/phone-today.png" width="260" alt="today's quests" />
  <img src="docs/phone-goals.png" width="260" alt="goals" />
  <img src="docs/phone-stats.png" width="260" alt="stats" />
</p>

---

## what it does

- **today's quests.** your daily list. tick things off, type in numbers (pages, minutes, reps), log your weight.
- **xp, levels, ranks.** E → D → C → B → A → S. every rank has three tiers so the next one's never far.
- **modes.** it reads your last 7 days:
  - **push** (85%+): targets go up 10% every monday
  - **steady**: just do the list
  - **recover** (under 50%): targets ease off
  - **comeback** (3 bad days): only 2–3 quests count, and they pay 1.25×
- **1.5× quests.** anything you missed yesterday, plus one random pick a day.
- **goals.** the long game. break each one into steps and it always shows you the next one, and what to do this week to stay on pace.
- **weight.** 7-day average, a straight line to your goal, and a checkpoint every sunday.
- **track record.** stats, a weekly report card (S to F), and a completion heatmap.

the sample is a made-up person called alex, so you can see it all working before you change anything.

---

## run it

you need [node](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/Tahaxahmad/zero-to-one-system.git
cd zero-to-one-system
npm install
npm run dev
```

open [localhost:3000](http://localhost:3000). that's it.

---

## make it yours

everything lives in one file: **`zero-to-one.config.ts`**. open it, change things, save. the app updates.

**1. turn off the demo** once you're ready to start for real:

```ts
demo: false,
start: "2027-01-01",   // day 1
```

**2. your quests.** two kinds:

```ts
{ id: "train", name: "Train", stat: "body", xp: 60, type: "check" },
{ id: "read",  name: "Read",  stat: "mind", xp: 30, type: "count", target: 10, step: 5, unit: "pages" },
```

- `check` = done or not done
- `count` = a number. add `adaptive: true` and the target moves with how your week went
- add `bonus: true` for nice-to-haves that never count against you

keep it to 5–8. more than that and you'll stop doing all of them.

**3. your goals.** start, target, where you are now, and a deadline:

```ts
{
  name: "Save 5k",
  stat: "money",
  unit: "$",
  start: 0, target: 5000, current: 1350,
  from: "2027-01-01", by: "2027-06-30",
  steps: [
    { name: "open a separate account", done: true },
    { name: "first 1k", weekly: "move $100 on payday" },
  ],
}
```

you can update `current` from the app too, just tap the number on the goals tab.

**4. weight** is optional. delete the `weight` block if you don't want it.

**5. stats** are whatever you want them to be. `body`, `mind`, `work`, `money`, `faith`, `craft`… just make sure every quest's `stat` matches one.

---

## where your data goes

by default, **nowhere.** it's saved in your browser. nothing to set up, no account.

the catch: it's per browser. your phone and laptop won't see each other's ticks.

### want it on every device? use google sheets (optional)

1. make a new google sheet. copy the id from the url: `docs.google.com/spreadsheets/d/`**`THIS_PART`**`/edit`
2. in [google cloud console](https://console.cloud.google.com), make a project, turn on the **google sheets api**, and create a **service account**. download its json key.
3. share your sheet with the service account's email (the `...@...iam.gserviceaccount.com` one) as an **editor**.
4. copy `.env.example` to `.env.local` and fill in the three values from the json key and the sheet.
5. restart `npm run dev`. the button in the top right turns green and says **sync**.

the app makes a `Log` tab on its own, with a column for every quest. you can type in it directly too.

if you want to update goal numbers from the sheet, add a `Goals` tab with the goal name in column A and the current number in column B.

---

## put it online

easiest is [vercel](https://vercel.com):

1. push this to your own github
2. import it on vercel
3. if you're using sheets, add the same three env vars in the project settings

then add it to your phone's home screen and it feels like an app.

---

## how the numbers work

if you're curious:

- level `n` takes `250 × 1.07^(n−1)` xp. early levels take about a day, level 40 about two weeks.
- a finished goal is worth 500 xp. a goal step's weekly task is 100, a daily one 30.
- going past a count target pays a bit extra, up to half the quest's xp.
- a goal's weekly pace is just *what's left ÷ weeks left*, so it goes up when you're behind and down when you're ahead.

it's all in `src/lib/game.ts` if you want to change it.

---

zero to one first. one is a long way off. start anyway.
