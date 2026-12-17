import { defineConfig } from "./src/lib/config";
import { daysAgo, inDays } from "./src/lib/dates";

/*
  this is the only file you need to touch.

  everything below is a made-up person (alex) so you can see how it looks.
  swap it for your own stuff, save, and the app updates.

  dates are "YYYY-MM-DD". inDays(30) and daysAgo(10) just mean
  "30 days from today" and "10 days ago", so the sample never goes stale.
  once you're using it for real, write actual dates.
*/

export default defineConfig({
  name: "Alex",
  currency: "$",

  // day 1. nothing before this counts.
  start: daysAgo(27),

  // true = fake history so the dashboard isn't empty. set to false when you start for real.
  demo: true,

  // what each stat is called. quests and goals point at these ids.
  stats: {
    body: "Body",
    health: "Health",
    work: "Work",
    money: "Money",
    mind: "Mind",
  },

  // the daily list. keep it short. 5 to 8 is plenty.
  quests: [
    { id: "train", name: "Train", stat: "body", xp: 60, type: "check" },
    {
      id: "outreach",
      name: "Reach out",
      stat: "work",
      xp: 80,
      type: "count",
      target: 10,
      step: 1,
      adaptive: true,
      note: "anyone who could use what you're building",
    },
    { id: "steps", name: "10k steps", stat: "health", xp: 30, type: "check" },
    { id: "spanish", name: "Spanish", stat: "mind", xp: 30, type: "count", target: 15, step: 5, unit: "min", adaptive: true },
    { id: "read", name: "Read", stat: "mind", xp: 30, type: "count", target: 10, step: 5, unit: "pages" },
    { id: "water", name: "2L water", stat: "health", xp: 20, type: "check" },
    { id: "sleep", name: "In bed by 11", stat: "health", xp: 30, type: "check" },

    // bonus: extra xp, never held against you
    { id: "journal", name: "A page in the notebook", stat: "mind", xp: 20, type: "check", bonus: true },
    { id: "nospend", name: "No-spend day", stat: "money", xp: 20, type: "check", bonus: true },
  ],

  // after 3 bad days the app goes easy: only these count, and they pay 1.25×.
  comeback: ["train", "outreach", "sleep"],

  // delete this whole block if you don't track weight.
  weight: {
    unit: "kg",
    start: 84,
    goal: 76,
    from: daysAgo(27),
    by: inDays(85),
    waist: { unit: "in", start: 36, goal: 32 },
  },

  // the long game. each goal can have steps, and the app always shows the next one.
  goals: [
    {
      name: "First 10 users",
      stat: "work",
      unit: "users",
      start: 0,
      target: 10,
      current: 2,
      from: daysAgo(27),
      by: inDays(60),
      steps: [
        { name: "List 50 people who have the problem", done: true },
        { name: "Landing page live", done: true },
        { name: "5 calls with people on the list", due: inDays(10), weekly: "book 2 calls from the list", daily: "send one follow-up" },
        { name: "First person pays", due: inDays(30), weekly: "ask every call for the sale" },
        { name: "10 users", due: inDays(60) },
      ],
    },
    {
      name: "Save 5k",
      stat: "money",
      unit: "$",
      start: 0,
      target: 5000,
      current: 1350,
      from: daysAgo(40),
      by: inDays(140),
    },
    {
      name: "Read 12 books",
      stat: "mind",
      unit: "books",
      start: 0,
      target: 12,
      current: 3,
      from: daysAgo(90),
      by: inDays(270),
    },
    {
      name: "Hold a real conversation in Spanish",
      stat: "mind",
      unit: "steps",
      start: 0,
      target: 3,
      current: 1,
      by: inDays(120),
      steps: [
        { name: "Finish the beginner course", done: true },
        { name: "10 calls with a tutor", due: inDays(35), weekly: "2 tutor calls" },
        { name: "15 minutes, no English", due: inDays(120), weekly: "one call where you don't switch to English" },
      ],
    },
    {
      name: "Run a 10k",
      stat: "body",
      unit: "km",
      start: 3,
      target: 10,
      current: 5,
      from: daysAgo(27),
      by: inDays(75),
    },
  ],

  // dates you're counting down to (or up from, if they've passed).
  countdowns: [
    { label: "Launch", date: inDays(18), note: "public, no more excuses" },
    { label: "Trip", date: inDays(52) },
    { label: "End of the quarter", date: inDays(85) },
  ],
});
