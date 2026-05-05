# 🌱 Hapto — Habit Tracker App

A beautifully designed habit tracker with themes, streaks, and a clean dashboard.

## Features
- **Authentication** — Register/Login with session-based auth
- **Habit Tracker** — Add habits with name, category, frequency, and color. View 5 most recent.
- **Dashboard** — Full habit list with filters (All, Pending, Completed, Daily, Weekly). Completed habits move to a separate section.
- **Streak Tracking** — 🔥 streaks grow every time you complete a habit
- **4 Themes** — Forest, Ocean, Dusk, Midnight
- **About Page** — App info and philosophy
- **In-Memory Database** — No DB setup needed; data lives in server arrays

## Setup

```bash
npm install
npm start
```

Visit: http://localhost:3000

## Stack
- **Backend**: Node.js + Express + express-session + bcryptjs
- **Frontend**: Tailwind CSS + Vanilla JS + Google Fonts (Fraunces + DM Sans)
- **Database**: In-memory arrays (no setup needed)

## Pages
| Page | Path | Auth Required |
|------|------|--------------|
| Login/Register | `/#auth` | No |
| Habit Tracker | `/#tracker` | Yes |
| Dashboard | `/#dashboard` | Yes |
| About | `/#about` | No |
| Theme | `/#theme` | No |

## Enhancements Included
- Color-coded habits
- Category badges with emojis
- Streak counters per habit
- Toast notifications
- Mobile-responsive navbar with hamburger menu
- Enter key to submit forms, Escape to close modals
- Smooth theme transitions
- Staggered card animations
