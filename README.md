# To-Do App

A daily planner in the browser, with a checklist, a time schedule, a Pomodoro timer and a weekly planner, all styled with a "liquid glass" look. It's built with plain HTML, CSS and JavaScript, with no frameworks and no build step.

## Features

### Landing page (`index.html`)
- **Animated wallpaper** drawn on a `<canvas>`: a clock that shows your real local time, copper gears turning together, and task cards that float up and tick themselves off.
- A frosted-glass welcome card with a **Start!** button that takes you to the workspace.
- If JavaScript is off, a background photo shows instead of the animation.

### Workspace (`workspace.html`)
- **Pomodoro timer**: work and break sessions that switch automatically, with a short beep when each one ends. You can set the length of each (work 1–180 min, break 1–60 min). The timer runs off the system clock, so it stays accurate even in a background tab.
- **Today's checklist**: tick tasks off, add new ones with **+ Add Task**, and remove any you don't need.
- **Daily schedule**: a task/time table with hour, minute and second dropdowns. Add or remove rows as you go, and press **Enter** to jump to the next box.
- **Weekly planner**: a card for each day from Monday to Sunday, with today's card highlighted. Type a task and press **Enter** (or **+ Add**), tick it off when it's done, or remove it.
- **Liquid glass UI**: panels that blur and bend the background behind them like real glass.

## Getting started

```bash
git clone https://github.com/AnasBadawi19/To-Do-App.git
cd To-Do-App
```

Then open `index.html` in your browser, or right-click it in VS Code and choose **Open with Live Server**. Click **Start!** to open the workspace.

No installs or dependencies are needed.

## Project structure

```
To-Do-App/
├── index.html         # Landing page
├── workspace.html     # Workspace: Pomodoro, checklist, schedule, weekly planner
├── style.css          # Layout, colors and fonts for both pages
├── liquid-glass.css   # Glass panel styles
├── liquid-glass.js    # Glass refraction effect
├── wallpaper.js       # Animated canvas wallpaper on the landing page
├── script.js          # Checklist, schedule, Pomodoro timer and weekly planner logic
└── images/            # Background photos (JPG + WebP) and favicon
```

## How it works

- **Adding rows and tasks:** `script.js` builds each new checklist row, table row and weekly task with `document.createElement`, and gives it a remove button.
- **Enter-to-next-box:** one `keydown` listener sits on the schedule table (event delegation), so rows added later work too. Pressing Enter moves focus to the next input.
- **Accurate timer:** the Pomodoro timer saves the time the current session ends and works out what's left from `Date.now()` on every tick, instead of counting down by one each second. Browsers slow down timers in background tabs, so counting down would drift.
- **Highlighting today:** JavaScript's `getDay()` counts Sunday as 0. The code shifts it with `(getDay() + 6) % 7` so Monday is 0, which matches the planner's order.
- **Wallpaper:** every frame is drawn from a single time value at 30 fps, so the clock, gears and cards always stay in sync.

## Roadmap

- [ ] Save tasks with `localStorage` so they stay after you refresh the page
- [ ] Light theme toggle
- [ ] Better layout on phones

## Credits

The glass refraction in `liquid-glass.js` is a port of [liquid-glass-js](https://github.com/dashersw/liquid-glass-js) by Armagan Amcalar, used under the MIT License.

## About

Built by [Anas Badawi](https://github.com/AnasBadawi19) as a learning project while studying HTML, CSS and JavaScript.
