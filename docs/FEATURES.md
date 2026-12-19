# MLOps MENA Academy: feature guide

The business guide to everything the academy at **academy.mlopsmena.com** does: who uses each
feature, why, how to use it step by step, its rules and limits, the emails it sends and where it
is live. It is written for the owner, the team, partners and sponsors. How it is built is in
[ENGINEERING.md](ENGINEERING.md); admin accounts are in [ADMIN-ROLES.md](ADMIN-ROLES.md); the
points scheme is in [POINTS.md](POINTS.md).

> **Keeping this document current.** Every pull request that adds or changes a user-visible
> feature must update this file in the same PR: the feature's section, the "Who can do what"
> matrix if access changes, its status, and a line in the [Changelog](#changelog). The PR
> template has a checklist item for it. A feature that isn't described here doesn't exist as
> far as the team, partners and sponsors are concerned.

## Status legend

Every feature carries one status. As of 27 Oct 2026:

| Status | Meaning | What it contains |
|---|---|---|
| #206 | **Logo loading animation** ([2. Public site](#2-public-site), Motion): the round spinner is replaced by the academy logo with a light running along its infinity sign, on page loading, busy buttons and the "Loading…" lines across admin, teach, learn and points. SVG/CSS (`LogoLoader`), plain logo under "reduce motion". No migration | Pending |
| — | **All the website's roadmaps in the academy** ([2.3](#23-roadmaps)): `/roadmaps` shows the eight published roadmaps of the mlopsmena.com CMS instead of three: classical machine learning, deep learning/NLP/CV/generative AI, AI architecture and design patterns, GPU utilization and AWS AI Practitioner (AIF-C01) are new, in English and Arabic. `pnpm roadmaps:sync` now reads the CMS (`https://admin.mlopsmena.com/api/public/content`; `CMS_API_URL`, `--file` for a saved snapshot) because the website moved its roadmaps from `content/roadmaps/*.md` to the CMS; the Arabic overview moved from `content/roadmaps-ar.ts` into each file's front matter; order follows the CMS. The Learn menu lists the first four roadmaps. No migration | Pending |
| — | **Business address on Contact and About** (Paymob checklist): the business details show the full office address (Nasr City, Administrative Office F, 7th Floor, 1 Mostafa El Nahas St., intersection with Main Abbas El Akkad St., Cairo) in English and Arabic instead of "Cairo, Egypt", under the label Address / العنوان. No migration | Pending |
| — | **Tax registration number on Contact and About** (Paymob website checklist): the business details on `/contact` and `/about` add the company on the tax card (Opsedia) and its tax registration number, 774-206-292, in both languages (the number stays left-to-right in Arabic). One place to edit: `apps/web/src/content/business-details.ts`. No migration | Pending |
| **Live** | In production at academy.mlopsmena.com | Release `v2026.10.24-1`: everything up to and including PR #85 |
| **Staging** | Released to academy-staging.mlopsmena.com, waiting for promotion to production | Release `v2026.10.26-1`: PRs #86–#88 |
| **Merged** | On `main`, waiting for the next release | PRs #89–#93, #95, #97–#99 (#94 was reverted) |
| **Pending** | An open pull request, not merged | Telegram course groups |

Releases go tag → staging → test → the same tag to production (see [ENGINEERING.md](ENGINEERING.md#14-cicd-and-release)).
When a release reaches staging, change its "Merged" entries to "Staging"; when it is promoted, change every "Staging" to "Live".

## Contents

1. [Who can do what](#1-who-can-do-what)
2. [Public site](#2-public-site)
   - [Course catalog and course pages](#21-course-catalog-and-course-pages) · [Learning paths](#22-learning-paths) · [Roadmaps](#23-roadmaps) · [Speakers](#24-speakers) · [Live sessions and the recordings archive](#25-live-sessions-and-the-recordings-archive) · [Calendars](#26-calendars) · [Certificate verification](#27-certificate-verification) · [What's new, policies and contact](#28-whats-new-policies-and-contact) · [Community events](#29-community-events-events-section-qr-check-in)
3. [Accounts](#3-accounts)
   - [Sign up as a student or a speaker](#31-sign-up-as-a-student-or-a-speaker) · [Google sign-in](#32-google-sign-in) · [Email verification](#33-email-verification) · [Passwords and sign-in security](#34-passwords-and-sign-in-security) · [Onboarding and the profile](#35-onboarding-and-the-profile) · [Account settings, data export and deletion](#36-account-settings-data-export-and-deletion) · [Notifications](#37-in-app-notifications)
4. [Applications and admissions](#4-applications-and-admissions)
   - [Applying](#41-applying) · [Statuses](#42-application-statuses) · [Reviewing applications](#43-reviewing-applications-admin) · [CVs](#44-cvs) · [Payments](#45-payments-paid-courses) · [Google Drive access](#46-google-drive-access-paid-courses) · [Enrol by email](#47-enrol-by-email) · [Waiting list](#48-waiting-list-notify-me)
5. [The learn page](#5-the-learn-page)
   - [Course Q&A](#51-course-qa)
   - [Ratings and reviews](#52-ratings-and-reviews)
   - [Study plan](#53-study-plan-self-paced-courses)
6. [Assessments](#6-assessments-quizzes-labs-assignments)
   - [Placement test](#61-placement-test)
7. [Certificates](#7-certificates)
   - [What to learn next](#72-what-to-learn-next)
8. [Points, badges and leaderboards](#8-points-badges-and-leaderboards)
   - [Cohort challenges](#81-cohort-challenges)
   - [Quiz games](#82-quiz-games)
   - [Learning streak](#87-learning-streak)
9. [The speaker portal](#9-the-speaker-portal)
   - [Consultations](#95-consultations-paid-11-calls)
10. [Live sessions (admin side)](#10-live-sessions-admin-side)
11. [The admin panel](#11-the-admin-panel)
   - [Course automation rules](#111-course-automation-rules) · [Telegram course groups](#112-telegram-course-groups)
12. [Emails and notifications](#12-emails-and-notifications)
13. [Privacy and data](#13-privacy-and-data)
14. [Staging vs production](#14-staging-vs-production)
15. [Changelog](#changelog)

---

## 1. Who can do what

Roles: a **visitor** has no account; a **student** and a **speaker** are the two self-service account
types (one role per account; speakers can also study like students); an **admin** has one or more permission presets.

✓ = can do it. "own" = only for themselves. "assigned" = only for courses they are assigned to.
"staff³" = course staff (any account: student, speaker or admin) in the courses whose staff they are
on, when their role there has the permission (see [9.4](#94-course-staff-and-the-teaching-area)).
"S" = staging only.

| Feature | Visitor | Student | Speaker | SUPER | ACADEMIC | CONTENT | ADMISSIONS | SPEAKERS | FINANCE |
|---|---|---|---|---|---|---|---|---|---|
| Browse courses, paths, roadmaps, speakers, sessions, recordings | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Verify a certificate | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Register for a free live session | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Join a course waiting list | ✓ (account needed once #62 ships) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Apply to a course, pay, learn | | ✓ | ✓ | ✓¹ | ✓¹ | ✓¹ | ✓¹ | ✓¹ | ✓¹ |
| Take quizzes, submit work, see own grades, points, certificates | | own | own | own¹ | own¹ | own¹ | own¹ | own¹ | own¹ |
| Rate and review a finished course (5.2) | | own | own | own¹ | own¹ | own¹ | own¹ | own¹ | own¹ |
| Preview any course's learn page and assessments | | staff³ | staff³ | ✓ | ✓ | | | | |
| Speaker application, slots, bookings | | | own | | | | | | |
| Announce to enrolled students / session registrants | | staff³ | staff³ / own sessions | ✓ (courses) | ✓ (courses) | | | | |
| Create and grade assessments, gradebook | | staff³ | staff³ | ✓ | ✓ | | | | |
| Course Q&A: ask, answer, vote, follow, accept an answer to own question | | enrolled | enrolled | ✓ | ✓ | enrolled¹ | enrolled¹ | enrolled¹ | enrolled¹ |
| Course Q&A: answer as the course team, accept any answer, pin, close, hide (Q&A tab) | | staff³ | staff³ | ✓ | ✓ | | | | |
| Award or remove course points | | staff³ | staff³ | ✓ | ✓² | | | | |
| See challenges, finisher counts and opted-in finisher names | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Enter a challenge (open to all members, or of an enrolled course) | | own | own | own¹ | own¹ | own¹ | own¹ | own¹ | own¹ |
| Course challenges: create and edit (Manage assessments), review entries (Grade) | | staff³ | staff³ | ✓ | ✓ | | | | |
| Admin → Challenges: any challenge, review queue | | | | ✓ | ✓ | | | | |
| Play quiz games (speed round, daily challenge, join a live game) of an enrolled course | | own | own | own¹ | own¹ | own¹ | own¹ | own¹ | own¹ |
| Host a live quiz game (Teaching → Games, Manage assessments) | | staff³ | staff³ | ✓ | ✓ | | | | |
| Edit session materials (what we cover, recording, links) | | staff³ | staff³ | ✓ | ✓ | ✓ (media fields only, S) | | | |
| Courses: create, edit, sessions, questions, status | | | | ✓ | ✓ | | read | | |
| Course staff and roles (Staff tab) | | | | ✓ | ✓ | | | | |
| Course Telegram group (pick the group) | | | | ✓ | ✓ | | | | |
| Connect Telegram, join the course's group | | own | own | own¹ | own¹ | own¹ | own¹ | own¹ | own¹ |
| Course details, sessions, applications, enrolment, certificates, roster of one course | | staff³ | staff³ | ✓ | ✓ | | | | |
| Live sessions: create, edit, publish, registrations | | | | ✓ | ✓ | covers only (S) | | | |
| Certificates: rule, issue, revoke, re-issue | | | | ✓ | ✓ | | | | |
| Reviews: approve or reject ratings and testimonials (Admin → Reviews, course Testimonials tab) | | | | ✓ | ✓ | | | | |
| Points CSV import, badges, leaderboards (admin) | | | | ✓ | ✓ | | | | |
| Applications: review, shortlist, accept, reject, notes | | | | ✓ | | | ✓ | | |
| Students: list, profile, CV, notes, edit, add, delete | | | | ✓ | | | ✓ | | |
| Enrol by email, waiting lists, saved views | | | | ✓ | | | ✓ | | |
| Enrolled students list, Drive access | | | | ✓ | ✓ | | ✓ | | |
| Payments: review, approve, reject | | | | ✓ | | | | | ✓ |
| Speaker profiles, applications, availability, bookings, assign courses | | | | ✓ | | | | ✓ | |
| Switch an account between student and speaker | | | | ✓ | | | ✓ | ✓ | |
| Invite or link a speaker's sign-in account | | | | ✓ | | | | ✓ | |
| Admin → Media (image uploads, covers, photos, recording links) | | | | ✓ | upload | ✓ (S) | | upload | |
| Admin dashboard (funnel and counts) | | | | ✓ | ✓ | | ✓ | | ✓ |
| Team, Settings, Audit log | | | | ✓ | | | | | |

**Course builder** (`COURSE_BUILDER`, PR #184): Admin → Courses only, to create and edit courses (details, questions,
sessions and lessons, videos, files, in-video questions, quizzes and assignments). No people: no applications, students,
waiting lists, grades or payments ([ADMIN-ROLES.md](ADMIN-ROLES.md#1-the-presets)). **Payments** (amounts, receipts,
coupons) are FINANCE and SUPER only: ADMISSIONS sees an application's status, not the payment records.

¹ An admin can try the student flow on their own account. ² Award through the points CSV import; the
per-student "Award or adjust points" box sits on the student page, which needs ADMISSIONS too (see
[ADMIN-ROLES.md](ADMIN-ROLES.md#known-gaps)). ³ Course staff with per-course roles (PR #70) replaced
"assigned speakers"; an assigned speaker became their course's Main instructor or a Co-instructor.

---

## 2. Public site

Everything here is public, needs no account, works in English, Arabic (full right-to-left
layout) and French (`/fr`; text the team writes per course, session or speaker shows in English there until a French version exists), and is fast for everyone because pages are cached at the edge (an admin edit shows publicly
within about 2–3 minutes).

**After a deploy (stale tabs).** **Status:** Pending. A tab opened before a deploy still runs the old
build's JavaScript; when it opens another page, that page's code is gone from the new server. Instead of
Next's "Application error: a client-side exception" screen, the page reloads once by itself and shows the
new version. Any other page crash in the browser shows "This page didn't load" with a **Reload the page**
button inside the site's header and footer (en/ar/fr).

**Motion (animations).** **Status:** Pending. Light CSS animations, no animation library:

- **Home hero:** the eyebrow, title (word by word), subtitle, buttons and trust list rise in; soft
  logo-colour light drifts behind; a small live diagram shows data flowing Data → Train → Deploy →
  Monitor beside the hero (above "Coming up" when there are dates).
- **Home numbers and topics:** a band under the hero counts up real figures when it scrolls into view
  (learners enrolled = sum of public enrolled counts, courses, speakers and instructors, session
  recordings; a figure that is 0 is left out, the band needs at least two), and a strip of topics
  scrolls on its own (pauses on hover or keyboard focus).
- **Cards:** every catalog card (courses, paths, sessions, recordings) lifts slightly with a light
  sweep on hover.
- **Calls to action:** "Explore courses" on the home page and **Apply / Enrol** on an open course pulse
  three times, then stay still.
- **Progress:** progress bars (learn page, my courses, learning paths, topic scores) grow from empty on
  load; each domain plan on **My roadmap** rises in one after another.
- **Badges:** badges on the dashboard, Profile → Points and a challenge page pop in.
- **Loading:** every loading state shows the logo with a light running along its infinity sign: the
  page loader, a busy button (in the button's text colour, beside "Loading…"/"Paying…" etc.) and the
  "Loading…" lines of admin, teach, learn and points sections. With "reduce motion" the plain logo
  is shown instead.
- **Scroll reveal:** home sections rise in as they scroll into view, in browsers that support
  scroll-driven animations (others show them at once).
- **Reduced motion:** with the system's "reduce motion" setting, none of this runs: the page is shown
  finished and still, and the topic strip becomes a plain wrapped list.

### 2.1 Course catalog and course pages

**Status:** Live. **Who:** visitors, students. **Business use:** the shop window; the main site links
each course card here (`/courses/<slug>?ref=main-site`, see [INTEGRATION.md](../INTEGRATION.md)).

- **Catalog** (`/courses`): every course that isn't a draft or archived. Filters: level (Junior, Mid,
  Senior, Lead), price (free/paid), language, status. Filters run in the browser and live in the URL,
  so a filtered view can be shared. A filter applies as soon as it changes (the Apply button is only
  there before the page is interactive). Three cards per row on wide screens.
- **Course card** (catalog, home, "Courses for you"): a coloured thumbnail on top with the status
  ("Start any time", "Opening soon", "Applications closed"…) and the price. The thumbnail shows, in
  this order: the course's **Cover image** (Admin → Courses → {course}, or Admin → Media); otherwise
  the instructors' speaker photos (Admin → Speakers), up to four, side by side with a gap between
  them, blended into the course colour; otherwise the course colour and a line icon picked from its
  topics. No names are written on the thumbnail. Each course keeps its own colour (one hue, picked
  from its slug). Under the thumbnail: **who teaches it**, each instructor's round photo and name
  (Arabic name on the Arabic site); an instructor with a speaker profile is a link to it (who they
  are and their courses). Then the title, a two-line description, the facts as plain text with small
  icons (level, duration or "Self-paced", language, start date, seats left), then the rating and the
  call to action. The number of enrolled students sits on the thumbnail, in a white pill at the
  bottom end corner ("78 students", read out as "78 students enrolled").
  A closed course's thumbnail is muted. The public API's course summary has `cardInstructors`
  (name, Arabic name, photo, speaker profile slug) for this.
- **Course page** (`/courses/<slug>`): outline, schedule in the visitor's own time zone, instructors
  (linked to their speaker pages), price, seats left, who it's for and not for, prerequisites,
  "Before the course starts", what's included, FAQ, and the certificate rule.
  **Header:** two columns on wide screens. On the start side: status and price, title, rating,
  enrolled count, short description, the instructors (round photo and name, linked to their speaker
  profile), and the facts (format or duration, level, language, price…) separated by thin lines. On
  the end side: the course's **intro video** when Admin sets one (Admin → Courses → {course} →
  **Intro video**, a YouTube link of about a minute on what the course covers; it plays in place,
  loading YouTube only when pressed); otherwise the course's banner, larger: status and price on top,
  "With <instructors>" on the start side and the photos (or the cover image, or the course colour and
  icon) kept to the end side, so the words never sit on anyone's face. On phones the video or banner
  comes first, under "← Courses", and the status line is not repeated.
- **Enrolled count and seats left:** the course page (under the title) and its cards in the catalog
  and on the home page say "**N students enrolled**" (on a card: "**N students**" on the banner), plus "**X seats left**" (or "**Course
  full**") while applications are open and the course has a capacity. Only the number is public,
  never who. It counts active enrolments of accounts that aren't deleted; seats left use the same
  seat rule as admissions. Nothing shows while no student is enrolled (no "No students enrolled
  yet"). Enrolling, withdrawing, a claimed invite and a deleted account refresh the pages
  within seconds. The course team can hide the count per course: Admin → Courses → {course} →
  Schedule → **Show enrolled count publicly** (on by default). The public API returns
  `enrolledCount` (null when hidden) and `seatsLeft`.
- **Enrolled totals for admins:** admins always see each course's number of enrolled students,
  the same count as the public one, even when the course hides it publicly. Admin → Courses has
  an **Enrolled students** column ("12 / 30" with a capacity, "12" without); Admin → Courses →
  {course} shows "**12 enrolled · 18 seats left**" (or "12 enrolled", or "Course full") under the
  title, and the Enrolled students tab carries the count; each course card on the admin dashboard
  shows **Enrolled students N** beside the application status counts. Visible to the presets that
  already open those pages (ACADEMIC and ADMISSIONS for the courses, the dashboard presets for the
  dashboard).
- **Course statuses** (set by the course team in Admin → Courses):

| Status | Public? | What visitors can do |
|---|---|---|
| Draft | No | Nothing (admins only) |
| Coming soon | Yes | Read the page, **Notify me** (waiting list); unknown details show "Will be announced soon" |
| Open | Yes | **Apply** (or **Enrol** when no approval is needed); shows "Opening soon" until "applications open at" |
| Closed | Yes | Read; no new applications |
| Completed | Yes | A past cohort: syllabus, instructors and recordings stay public, no applications |
| Archived | No | Hidden; kept for records once anyone has applied |

- **Private courses (visible to specific accounts only):** Admin → Courses → {course} → Schedule →
  **Visible only to these accounts** (one email per line, at most 50; empty = a normal public course).
  A private course never appears in the public catalog, home, Learn menu, learning paths, speaker
  pages, recordings or the sitemap. Listed accounts, once signed in, see it at the top of
  **Courses** (`/courses`) under **Courses for you**, with the price as a large orange tag at the top of each card (fetched in the browser with their session, so
  the cached page stays the same for everyone and nobody else sees it). Its page (`/courses/<slug>`) shows the course (title,
  description, the price in EGP, what you'll learn, syllabus, instructors, Apply / Pay) only to a
  signed-in account whose **confirmed** email is on the list; anyone else sees "sign in" or "This
  course isn't available to your account", and the page is never indexed. Applying and the waiting
  list refuse non-listed accounts (404), so they can't apply or pay. Listed students find it on their
  dashboard under **Courses for you**. Admin → Courses shows a **Private** badge; the list itself is
  admin-only (never in a public API answer, not shown to course staff in Teaching → Details, who
  can't change it). API: `GET /api/courses/:slug/private` (`{ private: true }` or 404, uncached: says
  only that a private course exists), `GET /api/me/private-courses`; a private course's
  `GET /api/courses/:slug` answer is `private, no-store`.
- **Free sample lessons** (Pending, this PR): the course team ticks **Free sample lesson** on a lesson
  (Admin → Courses → Sessions). A public course then shows **Try a free lesson** on its page, and anyone,
  signed in or not, can watch or read it at `/courses/<slug>/lessons/<order>`, which ends with a call to
  enrol (**Enrol for free** or **See the full course**) and the course's other free lessons. Only YouTube
  videos and reading lessons can be samples (videos the academy hosts privately, Drive links and private
  courses never are); the lesson's files, quizzes and checkpoint questions stay enrolled-only, and a
  sample counts for nothing until the student enrols. API: `GET /api/courses/:slug/lessons/:order/preview`
  (public, 404 for any lesson that isn't a sample); `freePreview` on each session of the course page.
- **Prices** show in Egyptian pounds unambiguously: "EGP 5,000" in English, "5,000 جنيه مصري" in Arabic.
- **Tracking:** `ref` and UTM parameters are kept through sign-up and stored on the application.
- **Current courses:** *AI Architecture Design* (free, Open, 6 live sessions on Sundays from 18 Oct
  2026) and *Kubernetes Mastery* (paid, Coming soon).

### 2.2 Learning paths

**Status:** Live. **Who:** everyone. **Use:** guided routes for people who don't know where to start.

`/learning-paths` lists paths; each path page (`/learning-paths/<slug>`) is an ordered list of steps:
an academy course, a past live session recording, a lesson of a course with public recordings, or a
YouTube video. Signed-in students see their progress through the course steps. Steps that aren't
public are left out automatically. Paths are edited in code (`apps/web/src/lib/paths.ts`).

### 2.3 Roadmaps

**Status:** Live. **Who:** everyone. **Use:** the community's open-source career roadmaps, shown in
the academy with links to matching paths.

`/roadmaps` and `/roadmaps/<slug>`: every published roadmap of the mlopsmena.com CMS
(admin.mlopsmena.com, Roadmaps), copied into `apps/web/src/content/roadmaps/*.md` with
`pnpm roadmaps:sync` (the English and Arabic overview and the CMS order in the front matter, the
English body unchanged). Eight today, in the CMS order: classical machine learning, basic MLOps
engineer, DevOps to MLOps, deep learning/NLP/CV/generative AI, AI architecture and design patterns,
GPU utilization, AWS AI Practitioner (AIF-C01), senior MLOps engineer. The Learn menu lists the
first four and links to all. Edit roadmaps in the CMS, never in the academy;
`pnpm roadmaps:sync --check` reports a stale copy.

Arabic pages show the full roadmap in Arabic, right to left, with a short note that it is the
academy's translation (resource titles, tools and code stay in English). The translations are the
academy's own, in `apps/web/src/content/roadmaps/ar/<slug>.md` (the CMS has only the English
body, and `pnpm roadmaps:sync` never touches that folder). Each keeps the same headings and links
as the English body, so phase anchors and links from **My roadmap** work in both languages. Its
`source:` is the hash of the English body it translates: when a sync changes the English, the script
lists the stale translations and that Arabic page shows the English body (with the English notice)
until the translation and its `source` are updated. French pages show the English body.

### 2.4 Speakers

**Status:** Live. **Who:** everyone. **Use:** credit for the people who teach; a reason to become a
speaker.

`/speakers` lists every instructor and live-session speaker with a public course or session, plus
anyone an admin ticked **Show on the speakers page** (Admin → Speakers → edit). Speakers with an
**Order on the home page** number come first (1 first), on the home page (the first 7, then a **See more speakers** tile with how many others there are) and on
`/speakers`; the rest follow, most active first. `/speakers/<slug>` shows photo, title,
bio, LinkedIn/GitHub, their courses and sessions (upcoming and past, with recordings). A speaker who
takes consultations (an enabled expert in Admin → Consultations → Experts, so listed on `/consultations`)
gets a **Book a consultation** box right under the bio, linking to their `/consultations/<slug>` page. The page links
to the speaker portal sign-up ("I'm a speaker"). Old slugs redirect to the new one. Speaker records
come from Admin → Speakers, the speaker portal (approved applications) and the archive import of the
community website.

### 2.5 Live sessions and the recordings archive

**Status:** Live. **Who:** everyone; registering needs an account with a confirmed email.

- **Sessions list** (`/sessions`): upcoming free live sessions (talks, hands-on, workshops, Q&A,
  podcasts) with the next one highlighted, then past ones.
- **Session page** (`/sessions/<slug>`): description, speaker(s), hosts and guests, time in your
  zone, language, platform, seats left. **Register (free)** → you're registered, get a confirmation
  email, and reminders 24 h and 1 h before. The **join link** appears on the page for registered
  people from 60 minutes before the start (Settings → live link window). **Add to calendar** (Google
  or `.ics`). **Cancel registration** frees your seat. After it ends: the recording, when set.
  Cancelled sessions say so.
- **Recordings library** (`/sessions/recordings`): every public recording (past live sessions and
  lessons of courses with public recordings), with search and filters by topic and category
  (hands-on, industry, talk, course recording).

### 2.6 Calendars

**Status:** Live. There is no embedded Google community calendar in the academy: the community-wide
calendar is on mlopsmena.com/sessions (website repository). The academy offers:

- **Per session:** "Add to calendar" (Google Calendar link or `.ics`) on live session pages and on
  each course session in the learn page; "Whole course" `.ics` on the learn page.
- **Private calendar subscription** (Profile → Account → Calendar, or the learn page calendar menu):
  a personal `webcal` link with all your course sessions, the live sessions you registered for and
  the study days of your self-paced study plans (next 8 weeks, see [Study plan](#53-study-plan-self-paced-courses)).
  It updates by itself (calendar apps poll it, Apple/Outlook every 6 h, Google on its own schedule).
  **Reset link** revokes the old URL at once. It never contains join links or your name.
  Cloudflare keeps each feed for up to 30 minutes (only when the edge purge is configured), so
  calendar polls don't wake the API and database; a schedule edit, a link reset or a deleted
  account purges it within seconds. Saving or deleting a study plan does not purge it (that would empty the whole edge cache): its study blocks catch up within 30 minutes. Other changes (a new enrolment, a session passing) can take
  up to 30 minutes to reach the feed, well inside how often calendar apps poll anyway.

### 2.7 Certificate verification

**Status:** Live. **Who:** anyone (employers, recruiters). **Use:** proves a certificate is genuine.

**Verify a certificate** (`/verify-certificate`, linked in the footer): type the certificate ID or
scan the QR code with the camera. It opens the certificate's page. `?code=<ID>` opens it directly (the
website's old verify tool redirects here). The scanner reads both the bare IDs printed on certificates
issued before the academy and the links in the academy's own QR codes.

`/certificates/<serial>` (serial like `MMA-2026-XXXXXXXX`, `MLOPS-01-2026-00023`, any case) shows the
name (English and Arabic), the course, issue date, instructors, grade, serial, issuer and status
(**Valid** or **Revoked**), with a public PDF download for valid ones and **Add to LinkedIn**.
Certificates issued before the academy (imported, see §7) show the same, without a PDF or a course
link. Unknown IDs show "No certificate with this ID" and a way to try another. The page is never
cached, so a revocation shows at once; it is `noindex`. Limits: 30 lookups a minute per visitor; 10
PDF downloads a minute per IP.

### 2.8 What's new, policies and contact

**Status:** Live. `/whats-new` is a short changelog for users (the header shows a dot until you open
it). Pages: `/about` (About us), `/contact`, `/privacy`, `/terms`, `/refund-policy` (Refund &
Cancellation Policy, with a "How to cancel" section), `/delivery-policy` (Delivery & Shipping Policy:
everything is digital, access is delivered to the student's account normally within 1–2 business days
after the payment is verified; the number is `ACCESS_DELIVERY_BUSINESS_DAYS` in
`apps/web/src/content/policies.ts`) and `/code-of-conduct`, in both languages, all linked from the
footer's Academy column and listed in the sitemap. The Contact and About pages always show the
business email, phone, address (Nasr City, Cairo), company (Opsedia) and its tax registration number from
`apps/web/src/content/business-details.ts`; the support email and WhatsApp from Settings are shown too when
set (empty means not shown). These cover the payment provider's (Paymob) website checklist.

### Share image (I attended …)

**Status:** Pending (community events, `/events`). An attendee of a community event (someone with
an attendance from the venue QR check-in or added by the team) sees a **Share that you attended**
panel on the event page (`EventSharePanel`). Nobody else sees it, and it shows nothing to visitors.

- **The image** is drawn in the attendee's browser on a `<canvas>` (no server rendering) from the
  event's template (`LiveEvent.shareTemplate`, only `classic` so far): the attendee's photo in a round
  frame ringed with the logo's four colours (the MLOps MENA logo there when they added no photo), the
  line from `LiveEvent.shareTextEn` with `{event}` replaced by the event title (default "I attended
  {event} with MLOps MENA"), their name and headline from the check-in form, the date (Cairo time),
  venue and city, the partner ("In partnership with …"), the logo and `academy.mlopsmena.com`. English
  only; long names shrink, then wrap, then end with "…"; Arabic names are drawn right to left. The team
  can set a custom background (`LiveEvent.shareBackgroundKey`), shown under a dark veil behind the photo.
- **Download image**: a landscape 1200×627 PNG (LinkedIn link size) and a square 1080×1080 PNG (to post
  as a photo). A tip says posting the downloaded image directly gets more reach. Without a photo, a hint
  points to the check-in details in the "You attended" panel.
- **Share on LinkedIn**: the landscape PNG is uploaded (PNG only, exactly 1200×627, at most 2 MB) and
  kept behind a random 22-character link; LinkedIn's share dialog then opens in a new tab on the
  attendee's own account with the public page `/en/events/share/<id>`, whose preview (Open Graph and
  Twitter card) is the image. One card per attendance: sharing again replaces the image, the link stays.
- **Public page** `/{en,ar}/events/share/<id>`: the image, "<name> attended <event> with MLOps MENA",
  the headline, date, links to the event and to the academy. `noindex`, never cached, and gone (404,
  image too) as soon as the attendee chooses **Delete public page** or their account is deleted.
  robots.txt allows `/api/event-share/cards/` so LinkedIn's crawler can fetch the image.
- **API** (`apps/api/src/event-share`): `GET /api/event-share/events/:slug/me` (what the template needs,
  or `{ attending: false }`), `GET …/me/photo` (their own check-in photo), `PUT …/me/card` (multipart
  `file`, 10 a minute), `DELETE …/me/card`; public `GET /api/event-share/events/:slug/background`,
  `GET /api/event-share/cards/:id` (page data) and `GET /api/event-share/cards/:id/image.png`
  (`public, max-age=600`, never stored at the edge).
- **Personal data:** the card (name, headline, photo in the image) is public only through its link. It
  is listed in the data export (`eventShareImages`), deleted with the account at once (soft delete),
  and again checked at anonymisation.

---

### 2.9 Community events (Events section, QR check-in)

**Status:** Live (from the GDG Assiut workshop, 10 Dec 2026). **Who:** everyone sees the list and
pages; checking in needs an account (email confirmation is not needed); the team runs it from the admin
panel (`ACADEMIC`).

- **Events section** (`/events`, header menu **Live → Events / الفعاليات**, footer): community events
  the team runs or joins (workshops, bootcamps, conferences, meetups, talks) in **Offline** and
  **Online** tabs (`?mode=offline`, `?mode=online`; a hybrid event is in both). Coming-up cards (date,
  kind, venue and city, partner, cover), then **All the events we've joined** (past ones). The Online
  tab says "No online events yet" while it is empty. A community event is a live session with
  **Community event** ticked: it is listed here and **no longer** under `/sessions`, its recordings
  library or the `/sessions` part of the sitemap; `/events` and each event page are in the sitemap.
- **Event page** (`/events/<slug>`): description (Markdown), time in your zone, venue with a map link,
  partner, speakers. A signed-in attendee sees **You attended** with their check-in details and
  **Edit**. The final project and the share image panels sit below it (separate features).
- **QR check-in** (`/events/<slug>/check-in?code=…`): the venue QR opens this page. Signed out:
  **Create an account** or **I have an account**, and both come straight back here (a new account goes
  to the check-in, not onboarding; the same for Google). Signed in: a short, phone-first form: full
  name and job title or university (required), LinkedIn profile (optional, must be a
  `linkedin.com/in/…` link, stored without tracking parameters), a photo (optional, JPG/PNG/WebP up
  to 5 MB, previewed before sending, kept private), and the event's tracks (several allowed; hidden when
  the event has none). Then **You're checked in** with a link to the event page. Checking in again
  updates the same record (one per person and event).
- **Check-in window:** the code works from 1 hour before the start until 3 hours after the end; the
  team can set other open/close times on the session. A wrong code, a closed check-in or a code used
  outside the window gets a clear message in English and Arabic. Someone already checked in can edit
  their details at any time without the code.
- **Admin** (Sessions → a session): a **Community event** section (mode, kind, venue EN/AR, city, map
  link, partner, tracks, check-in times, automatic attendance certificate on/off, final project: brief
  EN/AR, data PDF up to 10 MB, deadline, rubric, pass score; share image: template, line, background).
  **Check-in QR** shows a large printable QR of the full check-in link with its code: **Generate code**,
  **New code** (the printed QR stops working at once) and **Close check-in**. **Attendees** lists name,
  email, job title or university, LinkedIn, tracks, how they were added (QR or team), time and photo,
  with **CSV**, **Add an attendee** by the email of an existing account, **Edit** and **Remove**
  (for someone added by mistake; refused once they have a certificate). Nothing removes attendees
  automatically. Every admin action is in the audit log. Links to the event's certificates and projects
  pages are there too.
- **Privacy:** the form, the photo and the tracks are in the account's data export; on anonymisation
  the photo is deleted and the record is deleted (or emptied, when a certificate keeps it).

### 2.10 Chat assistant

**Status:** Live once merged. Every page shows the MLOps MENA chat assistant, an AgentSpace
Website Chat agent (`apps/web/src/components/layout/ChatWidget.tsx`). The same agent runs on
mlopsmena.com and answers from one knowledge collection built from both sites' public pages
(courses, sessions, events, consultations, policies, contact, the community site's start here,
FAQ, services and join pages). The launcher opens in the page's language (English or Arabic) on
the page's end side (right in English, left in Arabic). The agent id and widget token are public
values set in that file; empty values switch the widget off. AgentSpace accepts them only from the
domains allowed in the agent's Deploy tab. The CSP allows `https://agentspace.pro` for scripts and
connections (the widget only calls its own `/api/v1/deploy/...` endpoints). Knowledge, replies and the
allowed domains are managed in AgentSpace, not here. On phones the launcher sits above the course
page's pinned Apply bar instead of covering it (`globals.css`, `data-mobile-cta`).

### Promotion banner

**Status:** Pending. Admin → Settings → **Promotion banner** (SUPER) shows a strip above the header on
every public page for an offer such as New Year: the text in English and Arabic (up to 160 characters
each, both required when on), an optional code with a **Copy** button, an optional link (a page of the
site or an https:// link) and optional start and end times (the admin's local time). With an end time
the strip counts down (days, hours, minutes, seconds). It shows only while switched on and inside its
dates; a visitor can hide it with ×, and it comes back when the text or code changes. The editor shows a
code link to share (see 4.5, item 16). The code itself is made in Payments → Site-wide codes or on a
course. Public route `GET /api/promo` (cached).

## 3. Accounts

### 3.1 Sign up as a student or a speaker

**Status:** Live. Register (`/register`) and log in (`/login`) offer **I'm a student / I'm a speaker**
(`?as=speaker` preselects speaker). **Sign-up is light:** it asks only for the **full name** (English,
as it should appear on certificates), **email**, **password** (or Google) and the **Terms** checkbox
("I am 18 or older and accept the Terms and the Privacy Policy", the same consent as the profile's,
which stamps it). The rest of the profile is filled in any time later (see 3.5). After sign-up or Google
sign-in nobody is sent to onboarding: they go to the page they were heading to (`returnTo`, e.g. an
event check-in link or a course's Apply page), otherwise their home (dashboard, or `/speaker`).
Continuing with Google shows the "By creating an account you agree…" notice; a Google account
accepts the Terms in the profile's Basics step (paid courses ask for it). One account has one role:

- **Students** land on the dashboard and can apply to courses (the Apply page says what the course
  still needs from the profile, see 4.1).
- **Speakers** land on the speaker portal (`/speaker`), their home.
  They can **also study like a student**: apply to a course (the same profile rules as a student:
  the basics, plus 4 screening facts for a free course with approval), withdraw, pay, be enrolled by email, use the learn page,
  assessments, attendance, feedback, points, leaderboards, certificates, the waiting list, the
  calendar feed and the reminder emails. Once they have a course application or enrolment, the
  header menu and the speaker portal show **My learning** (the student dashboard, `/dashboard`).
  After sign-in, a page they were heading to (an Apply page, a lesson) is kept; with nowhere in
  particular to go they land on `/speaker`. No page redirects a speaker away any more.
- Nobody can make themselves an admin. To switch an account between student and speaker, ask the
  team (Admin → Students → student, or Admin → Speakers → Applications → application → Account type).
  A speaker with upcoming bookings must have them released first; a student with applications or
  enrolments can become a speaker and keeps them; admin accounts can't be switched there.
- The team can also **create a student account** (Admin → Students → Add student): the person gets a
  "choose your password" email, valid 7 days.
- **Already signed in?** `/login` and `/register` never show the form: a spinner while the session
  loads, then a full page load to where you belong (the `returnTo`, the dashboard, or the speaker
  portal). If that keeps bouncing back, "You are signed in" with a Continue link. Logging in,
  registering and logging out all end with a full page load, so no page the browser cached under
  the previous session is reused.

### 3.2 Google sign-in

**Status:** Live where the Google OAuth client is configured. "Continue with Google" on login and
register. Only Google accounts with a verified email are accepted. If Google signs in to an account
whose email was never confirmed, any password and sessions on it are removed first (so pre-registering
someone else's email gives no access). The student/speaker choice applies only when Google creates the
account.

### 3.3 Email verification

**Status:** Live. After registering, a "confirm your email" email (link valid 24 h; **Resend** on the
banner). It works only while signed in to the account it was sent for; opening it again once the
email is confirmed just confirms again (no "invalid link" error). Confirmed email is required to
apply, register for live sessions, join the team as an admin, and to claim "enrol by email" invites.

### 3.4 Passwords and sign-in security

**Status:** Live.

- **Forgot password** (`/forgot-password`): enter your email; if an account exists, a reset link
  (valid 1 hour) is emailed. The page never reveals whether the account exists. At most one reset
  email a minute and five an hour per account, so nobody can flood someone's inbox with it. Resetting
  signs you out everywhere, confirms the email and clears a lockout.
- **Change password:** Profile → Account (needs the current password; Google-only accounts must have
  signed in with Google in the last 10 minutes). An email confirms every change.
- **Lockout:** 10 failed logins in 15 minutes lock the account for 15 minutes (a reset unlocks it).
- **Students can't change their login email** (removed as an account-takeover risk). Ask the team.
- Signing in (or registering) in a browser that was signed in to another account ends that other
  session on the server too.
- Sessions last 30 days with silent renewal; changing the password, deleting the account or a stolen
  refresh token signs every device out at once.

### 3.5 Onboarding and the profile

**Status:** Live. **Who:** students. **Use:** the team screens applicants and understands the
community (with consent).

- **Nothing is required to save** (light sign-up): every step saves with any field left empty; what is
  filled in is still checked (phone format, LinkedIn/GitHub links, usernames…). What has to be filled
  in is decided **when applying** (see 4.1): every course needs the basics, and a **free course with
  approval** also 4 screening facts (job title, experience, main area, ML experience). The rest is asked
  once the student is in a course (the dashboard card and the Telegram/Discord banner).
- **Onboarding** (`/onboarding`) walks through the profile steps, and **every step can be skipped**. It is
  never forced: the dashboard and the profile show a friendly **"Complete your profile"** card with the
  completeness %, which can be hidden for the rest of the browser session ("Hide for now") and links to
  onboarding. Recommended steps (marked "Recommended: finish it once you're in a course"): Core
  (name, phone, country, city, time zone, employment, job title, experience, main area, Google email
  for course materials, preferred language, terms), Professional (ML experience, seniority), Education
  (highest degree), Links (LinkedIn and GitHub), Community (how you heard about us, the
  community questions, and the **Telegram and Discord usernames**). **Optional:** Skills (self-ratings 1–5, cloud platforms, tools) and Goals
  (goals, topics, weekly hours, preferred times and format).
- **Profile** (`/profile`) shows completeness (0–100 %), lets students edit any step, upload a **CV**
  (PDF, 5 MB, optional) and opens the **Points** and **Account** tabs. Opened from the Apply page
  (`?tab=<step>&returnTo=…`) it shows **Continue** back to the application.
- **Admins** can save a student's profile with empty fields too (Admin → Students → student → Edit);
  admin lists, the student page, the CSV and application snapshots show "—" for anything not filled in.
- **Telegram and Discord usernames** (Community step, asked once the student is in a course: a banner on the dashboard and profile): Telegram 5–32 letters, digits or `_`
  (a leading `@` is dropped); Discord the current lowercase username (2–32 letters, digits, `_`, `.`)
  or a legacy `name#1234`. Students who completed their profile before these were asked keep
  everything (courses, learn pages, certificates); the dashboard and profile show a banner asking for
  them, and they need them before their next free-course application. Admins see both in Admin → Students (list,
  detail, CSV) and on each application's profile snapshot, and can correct or clear them (Edit →
  Community & consent).
- **Connect Telegram** (Community tab, Pending): links the student's Telegram account to the
  academy's bot so it lets them into their courses' groups (see [11.2](#112-telegram-course-groups)).
- Marketing emails are opt-in and unticked by default. The hiring questions ("open to opportunities",
  "share with hiring partners") were removed from the forms (PR #53); earlier answers stay on record.
- **Profile review:** a student whose profile hasn't changed for about 6 months gets one email asking
  them to review it.
- An invited student (enrol by email) can open their course before finishing the profile; the profile
  is then a nudge, not a gate.

### 3.6 Account settings, data export and deletion

**Status:** Live. Profile → Account:

- **Language** (English/Arabic/French) for the site and emails.
- **Calendar** subscription link (see 2.6).
- **Download my data:** a JSON export of everything the academy holds about you (profile,
  applications, payments, enrolments, certificates, points and badges, invites, speaker application
  and bookings).
- **Delete my account:** needs the password (or a recent Google sign-in) and typing to confirm.
  Sign-in is blocked immediately, sessions are revoked, upcoming live-session seats, waiting lists,
  leaderboard opt-ins and unused invites are removed, speaker bookings released (the team is told).
  Open applications are withdrawn (their seats go back to the course; a payment under review is
  closed and finance is told).
  Personal data is **anonymised 30 days later**. Payment and application records stay (anonymised) for
  accounting; certificates keep the serial but lose the name. The last super admin can't delete their
  account.
- After deleting, the homepage confirms it. Registering again with that address before the account is
  anonymised explains that it belongs to a deleted account (instead of "try logging in").
- The team can delete a student account (Admin → Students → student → Delete account, typed
  confirmation); the student is emailed that the team deleted it.

### 3.7 In-app notifications

**Status:** Live. The bell in the header shows unread notifications (checked every 2 minutes while
the tab is visible and in use; a tab left untouched for 10 minutes stops checking until someone
moves the mouse, types or scrolls, then refreshes at once): application updates, announcements, grades, new assessments, Q&A answers, badges, points,
certificates, speaker reviews and bookings, admin alerts. **Mark all as read**. Each links to the
relevant page. Times show in the viewer's own time zone; if the list can't load, the panel says so.

---

## 4. Applications and admissions

### 4.1 Applying

**Status:** Live. **Who:** students. Steps:

1. Course page → **Apply** (or **Enrol** for courses without approval).
2. Not signed in → register or log in (you come back to the course).
3. Confirm your email. If the profile is missing something this course needs, the Apply page lists
   exactly which items, grouped by profile step, each step with a **Fill in …** link to the profile
   tab and a **Continue** link back to the form:
   - **Free course with approval:** the paid-course basics below plus 4 screening facts: current job
     title, total experience, main area and ML/AI experience. No LinkedIn, GitHub, education,
     Telegram or Discord: those are asked once the student is in a course.
   - **Free course without approval:** the basics only (plus the Google email for Drive recordings).
   - **Paid course:** only what processing the application and the payment uses: full name, phone,
     country, time zone, preferred language and the accepted Terms; plus the **Google account email**
     when the recordings are shared on Google Drive (the payment step needs it). No LinkedIn, GitHub,
     Telegram or Discord.
   The API enforces the same rule (`403 PROFILE_INCOMPLETE` with the `missing` items). Invited
   students (4.7) never go through this.
4. Answer the course's **screening questions** (short/long text, single/multi select with optional
   "please specify", yes/no, number) and submit.

Rules: one application per student per course; 10 applications a minute; speakers apply the same way as students (admins only on their own account, to try it). A
copy of the profile is saved with the application. If the course needs no approval, a free course
enrols at once and a paid one goes straight to payment, unless capacity is full (then waitlisted).
Emails: "application received" and every status change (`applicationStatus`). The student follows
progress on the dashboard and `/dashboard/applications/<id>` (timeline, answers, next step).
When a course is full, the course page and the form say so before applying ("Join the waitlist" for
courses without approval). The course page's **Apply** button closes by itself at the deadline.

**Withdrawing:** on `/dashboard/applications/<id>`, **Withdraw application** (confirmation) frees the
seat. Free courses only: on a paid course the section isn't shown and the API refuses (`409 PAID_NO_WITHDRAW`); the student contacts the team. Allowed before enrolment, except while a payment is under review (the student contacts the team,
see the refund policy); enrolled students go through the team. Applying again reopens the same
application. Deleting an account withdraws its open applications too (see 3.6).

### 4.2 Application statuses

| Status | Meaning | Next |
|---|---|---|
| Submitted | Waiting for review | Shortlist, accept, reject, waitlist |
| Shortlisted | Holds a seat | Accept, reject, waitlist |
| Waitlisted | No seat now (also automatic when the course is full) | Shortlist, accept, reject |
| Awaiting payment | Accepted to a paid course | Student submits payment proof |
| Payment submitted | Proof uploaded | Finance approves or rejects |
| Payment rejected | Proof refused, with a reason | Student resubmits, or reject |
| Enrolled | In the course: learn page, calendar, reminders | — |
| Rejected | Not admitted, with a reason | — |
| Withdrawn | The student withdrew (or deleted their account) | Apply again; or Enrol by email |

Seats are held by Shortlisted, Awaiting payment, Payment submitted, Payment rejected and Enrolled
(accounts pending deletion hold none).

### 4.3 Reviewing applications (admin)

**Status:** Live. **Who:** ADMISSIONS (and SUPER). Admin → Applications (or Admin → Courses → course →
Applications):

- Filter by course, status, `ref`, profile fields (country, experience, seniority, area, skills…),
  search; save a filter as a **view** (saved filters); export CSV.
- Open an application: profile snapshot, answers, CV link, history, internal **notes**.
- Actions, one by one or in bulk: **Shortlist**, **Accept**, **Reject** (with a reason the student
  sees), **Waitlist**. Accepting when full waitlists instead.
- Every change is audited and emails the student.

### 4.4 CVs

**Status:** Live. Students upload one PDF (5 MB) in their profile; admissions open it from the
application or student page through a 5-minute private link (each view audited). CVs are deleted after
the retention period (Settings, default 180 days); the student is told and can upload a new one.

### 4.5 Payments (paid courses)

**Status:** Live. **Who:** students; FINANCE reviews.

1. When accepted, the student sees **Complete payment** with the amount and the academy's InstaPay
   handle and/or Vodafone Cash number (from Settings; a method is offered only once its details are
   set). When Admin → Settings has an **InstaPay payment link** (https on `ipn.eg` or `instapay.eg`,
   e.g. `https://ipn.eg/S/name/instapay/AbC123`), the InstaPay box also has an **Open in InstaPay**
   button and a QR code made from that link (scan it with a phone on a computer). Without a link,
   neither is shown. When the InstaPay handle in Settings is itself such a link, it shows as a tappable
   link (opens the InstaPay app) instead of a Copy box.
   **Payments only while the course is Open:** when a course is Coming soon or Closed, students already
   accepted see "This course isn't taking payments right now" instead of the payment box, and the API
   refuses transfer proofs, coupons and online checkouts (`409 PAYMENTS_PAUSED`). To let late payers in,
   reopen the course. A Fawry reference issued before still settles if paid.
2. The student pays outside the academy, then submits proof: method, amount, transaction reference,
   sender name and phone/handle, date paid, and a screenshot (JPG, PNG or PDF, 5 MB). 10 a minute.
3. Admin → Payments (FINANCE): pending proofs with flags for **duplicate reference**, **duplicate
   screenshot** and **amount mismatch**; the duplicate checks also look at consultation payments, and
   the payment page lists any call (C-XXXXXX) paid with the same screenshot or reference. Open the screenshot (5-minute link, audited), check the real
   transaction history, tick **"I verified it in the transaction history"** (required) and **Approve**
   → Enrolled (email: "your seat is confirmed"), or **Reject** with a reason → the student can
   resubmit. The queue pages through pending, approved and rejected payments, and each payment links to
   its application (for ADMISSIONS).
4. Amount, reference and phone accept digits typed on an Arabic keyboard (١٥٠٠ is read as 1500).
5. If the student deletes their account while a payment is under review, it is closed ("Closed: the
   student deleted their account") and FINANCE gets a notification (refund if the money arrived); a
   deleted account's payment can't be approved.

6. **Pay online (XPay)**, when the API has its XPay keys (`XPAY_SECRET_KEY`, OPERATIONS.md "Card
   payments (XPay)"): the payment box shows **Pay {amount} online** above the transfer details. It opens
   XPay's hosted page (in the page's language) for the course price; the student pays by card (Visa,
   Mastercard, Meeza, with 3-D Secure) or Fawry, and Apple Pay when it is enabled. XPay adds its fee on top
   only when fee pass-through is on in the XPay account (XPay must approve it); otherwise the academy pays
   it. 10 starts a minute; an unused page is reused for up to 50 minutes.
7. XPay's signed webhook (`POST /api/webhooks/xpay`, HMAC-SHA256, at most 5 minutes old), or the
   student's return to the application page, makes the API read the checkout back from XPay. Only a
   paid checkout for exactly the course price and currency counts. It writes a **Card** payment, already
   **Approved** (no review), and enrols the student (email "your seat is confirmed"), once however often
   XPay reports it. A transfer proof still under review is closed ("Closed: paid online instead…") and
   FINANCE is notified in case that transfer also arrived.
8. **Fawry**: the student gets a reference and pays at an outlet; the application shows "Fawry payment
   waiting" and enrols once XPay reports it paid. The reference never blocks the student: they can still pay
   by card or by transfer. If both are paid, the later one can't be applied and is marked **Needs refund**
   (or, if the transfer is still under review, the proof is closed as in item 7).
9. A failed card, a cancelled or expired page takes no money; the student can try again or pay by
   transfer. Money that arrives when the application can no longer take it (enrolled, rejected or
   withdrawn meanwhile, or an amount that doesn't match) is never applied: the checkout is marked
   **Needs refund**, FINANCE is notified with the XPay session, and the student sees that the team will
   refund it. Refunds are made in the XPay dashboard.
10. Audited as `payment.card_checkout_started`, `payment.card_paid` and `payment.card_needs_refund`.

Screenshots are deleted after the retention period; payment records stay.

**Coupons (discount codes per course).** Admin → Courses → a course → **Coupons** (FINANCE):

11. An admin adds a code for one course (letters, digits and dashes, typed in any case and stored in
    capitals), a **percentage** (1 to 99) or a **fixed amount** off, an optional **maximum number of
    uses** (e.g. 100), optional **start** and **end** dates and times (in the admin's local time), an internal note, and an
    **Active** switch. The list shows each code's status (Active, Scheduled, Expired, Used up, Off), how
    many used it and how many of those are enrolled. A code can be edited at any time; it can be deleted
    only while nobody has used it (otherwise switch it off). The same code can exist on two courses.
12. When the course has at least one usable code, the student sees **Have a discount code?** in the
    payment box. A valid code lowers the amount due (the list price is shown struck through); the
    amount due never goes below 1, so a free place is still made with Enrol by email. Wrong, expired,
    not-yet-started, switched-off and used-up codes each get their own message. 10 tries a minute.
13. The discounted amount is what the transfer instructions, the amount field, the **amount mismatch**
    flag, the payment review page (which shows the code and the discount) and XPay all use. A student can
    remove or change the code until they pay, except while a Fawry reference is waiting.
14. A use counts from the moment the code is applied, one per application, and the limit is checked
    under a lock so two students can't take the last use. A withdrawn or rejected application gives its
    use back. Audited as `coupon.created`, `coupon.updated`, `coupon.deleted`, `coupon.applied` and
    `coupon.removed`.

**Site-wide codes and code links.** Admin → Payments → **Site-wide codes** (FINANCE):

15. A site-wide code works on every paid course, for example `NEWYEAR27` for New Year. It is always a
    **percentage**, with the same maximum uses, dates, note and Active switch as a course code. The uses
    are counted across all courses. A course's own code with the same name wins over the site-wide one.
    Two site-wide codes can't share a name.
16. **Code links**: any page of the site opened with `?coupon=CODE` (e.g. `/ar/courses?coupon=NEWYEAR27`)
    remembers the code in the browser for 14 days. At the payment step the code is filled in and applied
    once by itself; the student can still remove or change it. A wrong or expired code just shows its
    usual message.

### 4.6 Google Drive access (paid courses)

**Status:** Live (manual); automatic sharing is **Merged** (PR #99). Paid-course recordings live in a private
Drive folder. Admin → Courses → course → Enrolled students lists each student's Google email; the admin
shares the folder with those addresses (never "anyone with the link") and ticks **Drive access granted**.
If a student changes their Google email or deletes the account, admins (ADMISSIONS/ACADEMIC) get an alert
with the address to remove, then click **Removed**.

**Automatic sharing** (Merged; on once the `GOOGLE_DRIVE_SERVICE_ACCOUNT` secret is set, DEPLOY.md):
- Applies to paid courses with recordings on Google Drive and a folder link, once the folder is shared
  with the academy's service account as **Editor**.
- On every jobs tick (`driveShared`: hourly while the site is in use, at least every 4 hours) the academy gives each enrolled student's Google email
  **Viewer** access (no email from Google) and ticks **Drive access granted**. It first removes old
  addresses: a changed Google email, or a deleted account. It only ever removes Viewers and Commenters,
  never the team's Editors.
- Enrolled students shows whether it works for the course: on, no folder link, folder not shared with
  the service account (with its address), or shared without the right to share. It also has
  **Share now**, which runs it at once and retries recent failures.
- When sharing fails for a student, the row says why (not a Google account, folder not reachable, Google
  error). ADMISSIONS/ACADEMIC admins get one alert per course and run. A failure is retried after a day.
- With automatic sharing on, a changed Google email no longer alerts admins (the run handles it). The
  checkbox still works by hand: unticking it makes the next run share again.
- Audited as `enrollment.drive_access_granted` and `enrollment.drive_old_access_removed` with
  `automatic: true`. Without the secret nothing changes.

### 4.7 Enrol by email

**Status:** Live. **Who:** ADMISSIONS. **Use:** add sponsored students, partners' employees or a
previous cohort without the form, the profile gate or payment.

1. Admin → Courses → course → **Enrol by email**.
2. Paste addresses (commas, spaces, new lines, `Name <email>`) or upload a CSV (`email[, name, note]`),
   at most 300 per batch.
3. **Preview** classifies each: *Enrol now* (verified student or speaker account), *Invite* (no account or
   unconfirmed), *Already enrolled*, *Already invited*, *Admin/Closed account, skipped*,
   *Not a valid email*, *Listed twice*. It warns if capacity is exceeded (direct enrolment ignores
   capacity).
4. Confirm. Options: **Email them** (default on); for paid courses **Enrol them without payment** must
   be ticked (no payment is recorded).

Existing verified students are enrolled at once (email "You've been added to {course}" and an in-app
notification). Others get an invitation email; they are enrolled automatically once an account with
that address proves it owns the inbox (email confirmation, password-reset link or Google sign-in).
The list shows status, who invited, last emailed; **Resend** (once a minute, at most 3 times) and
**Revoke** pending invites; CSV export. Unused invites are deleted after 180 days.

### 4.8 Waiting list ("Notify me")

**Status:** Live.

- On a Coming soon (or not yet open) course, **Notify me** asks a signed-in student for their
  **WhatsApp number** (international format; an Egyptian mobile can be typed as 01…) and adds them
  to the waiting list (on the phone bar it opens `/courses/<slug>/notify`). Joining again updates
  the number. One confirmation email; every email has a one-click leave link.
- Joining needs an account with a confirmed email (PR #62). Signed-out visitors are sent to
  register and come back to `/courses/<slug>/notify`, which adds them. Existing guest entries are kept,
  linked to an account when one proves the address, and get a "create your academy account to apply"
  email when the course opens. Leaving still works without signing in.
- **Admin** (ADMISSIONS): Admin → Courses → course → **Waiting list**: entries with WhatsApp (a link
  to chat), CSV export (with WhatsApp), remove an
  entry, and **Notify everyone** with a message when the course opens (in-app notification for
  accounts, `waitlistOpen` email on the bulk lane; each person is told once). Notifying is refused
  unless applications are actually open (status Open, opening date reached, deadline not passed).
- **Move the list** (admins, not course staff): Admin → course → Waiting list → **Move this list to another course** moves every entry to the chosen course's list, for a course replaced by another one. Moved entries start fresh there (not notified yet, WhatsApp kept); someone already on that list stays there once and their old entry is removed. Audited (`waitlist.moved`). `POST /api/admin/courses/:id/waitlist/move`.

---

## 5. The learn page

**Status:** Live; progress from attendance only and marking attendance by hand are **Staging** (PR #87). **Who:** enrolled students; SUPER/ACADEMIC
admins can preview any course; course staff can preview assessments.

`/learn/<course-slug>`, reached from the dashboard ("Continue course") or the course page:

- **Progress** bar (sessions attended: Present or Partial, from the team's attendance) and **Next session**.
- **Sessions**, each with: date and time in your zone, phase (upcoming, live, ended), **Join** (the
  Google Meet/YouTube link, visible from 60 minutes before), **Add to calendar**, description ("what we
  cover"), **Recording** (YouTube player or the Drive folder for paid courses), **Materials** links,
  **Assignment** link, its **Assessments**, the student's **attendance** once recorded (students no
  longer mark sessions done themselves), and
  **Feedback** (1–5 stars and a comment, once the session has started).
- **Resume at the exact second** (Pending): a YouTube recording played on the learn page remembers
  where the student stopped and starts there next time, 3 seconds earlier so the sentence replays.
  Under the player: "You stopped at 42:10". The header shows **Continue the recording of session 3
  at 42:10** (self-paced: **Continue video 3 at 42:10**), linking to it, and the page opens on that
  session unless one is live or its join link is open. Times are m:ss or h:mm:ss, left-to-right in
  Arabic. The player saves the position at most every 15 s while it plays, on pause, at the end and
  when the student leaves the page or the lesson; nothing is saved until they press play. A video
  stopped within 10 s of its end or under 5 s in starts from the beginning. Attendance doesn't reset
  a live course's recording. Admins previewing a course save nothing. Drive recordings aren't tracked.
- **Course feedback** opens when the last session starts.
- **Reminders:** a per-course switch for the 24 h/1 h session emails, assessment due reminders and
  publish notices.
- **Announcements tab** (next to **Sessions**, at the top of the page): every announcement of the
  course from the team and from its speakers ("From {name}"), newest first, links clickable. A
  "N new" badge counts the ones that arrived since the student last opened the tab (remembered in
  that browser). The in-app notification and the email open it directly (`/learn/<slug>#announcements`).
  Students see the announcements sent to enrolled students and any sent to them directly, never
  those for other statuses.
- **Join the course Telegram group** (Pending, see [11.2](#112-telegram-course-groups)): when the course has a
  group, connect Telegram first, then the course's join link; the bot lets enrolled students in.
- **Q&A tab** (after **Announcements**): the course's questions and answers, see [5.1](#51-course-qa).
- **Assessments** list with how many are due, **Leaderboard**, **How to earn the certificate** card or
  the certificate banner.
- Dashboard (`/dashboard`): my courses (all, in progress, completed), next live sessions, my
  applications, points card, badges, my certificates.

Session reminder emails go 24 hours and 1 hour before each course session to enrolled students who
didn't turn reminders off.

### Feedback emails after every session

**Status:** Live (PR #73). **Who:** enrolled students; the per-course opt-out link
needs no sign-in.

- **When:** from 30 minutes to 72 hours after each course session ends, at the next jobs tick, which
  runs when a prompt falls due (so usually within 15 minutes). The wide window means a late deploy still asks about a session.
- **Who is asked:** every student (role Student) who was enrolled before the session ended, whose
  account isn't deleted, and who hasn't rated that session yet. Courses that are Open, Closed or
  Completed; it goes by the session's time, not the course status.
- **What they get:** once per student and session, an in-app notification ("How was session 3?") and
  the `feedbackPrompt` email ("How was "<session>"? Rate it in 10 seconds"), in their language. The
  button opens `/learn/<course>#session-<n>-feedback`: the session's rating form, scrolled into view
  and focused. Signed out, sign-in comes first and then lands on the same form.
- **Last session:** the email asks for the session and the whole course ("Rate the course" opens
  `#course-feedback`).
- **Wording:** never "today" or "tonight" (Cairo evening sessions, other time zones, late deploys).
- **Opt-out:** every feedback email has "Stop feedback emails for this course" (and one-click
  unsubscribe headers, so mail apps show an Unsubscribe button). The link opens `/unsubscribe`, which
  works without signing in, asks for a click (mail scanners open links) and offers "Turn them back
  on". Opted-out students still get the in-app notification. Everyone is asked by default.
- **Dashboard:** a "Rate your last session" card lists, per course, the latest session that ended in
  the last 14 days and isn't rated (at most 3 courses), with a link to its form; at the last session
  it also says "rate the course too". It is computed when the page loads and disappears once rated.
- Feedback is the 1–5 stars and optional comment of section 5. Admins (ACADEMIC) read it in the course's
  Feedback tab with names; course staff with **See session feedback** read it in /teach → Feedback without
  names, so students can be honest.

### Self-paced courses (free or paid)

**Status:** Pending (not merged yet). **Who:** enrolled students; ACADEMIC admins set it up.

A course can run as recorded video lessons taken at the student's own pace, free or paid. The videos stay
on YouTube (unlisted for a paid course), so views count on our channel.

- **Set-up:** Admin → Courses → course: tick **Self-paced course**, approval off, recordings on YouTube
  (not a Drive folder: its videos can't be tracked), status Open (clear any application dates). The API
  refuses a self-paced course with an approval step or a Drive folder. Each lesson is a session with its normal YouTube link in **Recording
  link**; tick **Optional video** where it applies. A new lesson's date isn't shown: use any past date.
  Add the quizzes in Assessments as **Mandatory for the certificate**. In a self-paced course a pass mark
  below 80% is raised to 80% when the quiz is saved (or imported); a higher one is kept.
- **Paid self-paced courses:** type Paid with a price. **Enrol** takes the student straight to the
  payment step (XPay, transfer proof, discount codes as in [4.5](#45-payments-paid-courses)); once the
  payment is confirmed they are enrolled and the lessons open. Access never expires: an enrolled student
  keeps the course for good, whatever its later status.
- **Lessons under modules:** Admin → Courses → course → Sessions → a lesson → **Module** picks one of the
  course's outline modules (Details → Outline), or **No module**. As soon as one lesson has a module, a
  self-paced course's page shows under each module of the syllabus "**2 lessons · 57 min**", which opens the
  lesson titles and lengths, and above the syllabus "**3 modules · 6 recorded lessons · 3 h 1 min of
  video**". The learn page's lesson list is grouped by module with "done/total" per module; lessons before
  the first module sit under **Start here**, later lessons in no module under **More lessons**. When the outline is
  reordered or a module removed, each lesson follows its module (matched by title) or moves to no module. Live courses are
  unchanged. Course staff with **Manage sessions** keep a lesson's module when they edit it; choosing it
  is in Admin for now.
- **Video parts:** Admin → Courses → a self-paced course → Sessions → a video lesson → **Part starts at** /
  **Part ends at** (h:mm:ss or m:ss, both optional) plays only that part of the lesson's YouTube (or
  hosted) video, so one long recording becomes several ~20-30 minute lessons ("Session 3, part 2 of 3"):
  add one lesson per part with the same recording link. The player starts at the part's start, stops at its
  end and treats the part as the whole video: the position, "Continue at", the stretches really watched,
  the 95% rule and video question times all count from the part's start, and seeks before the start are
  brought back to it. With an end, the lesson's length is the part's (rounded up to a minute; the 15-minute
  minimum doesn't apply) and the server uses it for the 95% rule whatever the player reports. The
  Sessions list shows the part's times. A free sample lesson plays only its part too. Live courses are
  unchanged.
- **Study weeks:** Admin → Courses → course → Details → Outline → a module → **Week** (optional, 1–52) gives
  the module a suggested study week. The syllabus on the course page then labels it "**Week 2 · Module 3**"
  (AR "الأسبوع 2 · الوحدة 3", FR "Semaine 2 · Module 3") and the learn page's module headings do the same.
  Students still start any time and go at their own pace; the week is only a suggested pace. Modules
  with no week keep "**Module 3**". Several modules can share a week.
- **Reading lessons:** Admin → Courses → a self-paced course → Sessions → a lesson → **Lesson type** →
  **Reading** swaps the video links for **Lesson text** in English and Arabic (Markdown with tables, code and
  links; the preview shows it as students will; Arabic falls back to English). Its length is worked out from
  the text (200 words a minute) and shown as "**5 minutes read**" on the course page, the lesson list and the
  lesson. Students read it under its title and press **I've finished reading** (أنهيت القراءة), which opens
  once they have scrolled to the end and the lesson has been open for its skimming time (600 words a minute,
  15 seconds to 10 minutes, counted by the server from the first opening). A required reading counts toward
  progress and the certificate like a video; ticking **Optional reading** leaves it out. A lesson with a video
  stays a video lesson. The course page says a lesson is a reading, never its text.
- **Lesson files:** Admin → Courses → course → Sessions → **Edit** a lesson → **Files for students**:
  choose a file (PDF, PPTX, DOCX, XLSX, CSV, TXT, MD, ZIP, IPYNB, PY, JSON, YAML or SQL, up to 100 MB,
  20 per lesson), give it an English label (Arabic optional) and **Upload**. The file goes from the
  admin's browser straight to the academy's private storage; enrolled students see it under the lesson's
  **Materials** with its name and size, and **Download** fetches a 5-minute link that saves it under
  its own name. Nobody else can download it, and the course page never lists it. Deleting the file, its
  lesson or the course deletes it from storage; a duplicated course starts without files. Works for live
  and recorded courses. Links to files elsewhere stay the lesson's materials. Course staff can't upload
  files yet (Teaching → Sessions keeps links).
- **Public pages:** while the course is open, its status reads **Start any time** (ابدأ في أي وقت) instead of
  "Applications open", on the course page, course cards, the Learn menu and speaker pages. The facts row
  shows **Format: 12 video lessons at your own pace** (the number of lessons) instead of the duration in
  weeks, hours per week, start date or apply-by date, even when those are still filled in from a live run.
  Cards say **Self-paced** instead of the weeks.
- **Student view:** `/learn/<slug>` shows the video list with no dates or calendar, YouTube's own player
  (no autoplay, so the student presses YouTube's play button) and the lesson's quizzes. The Join link,
  calendar and session dates are hidden.
- **Resume:** each video starts where the student stopped (section 5, "Resume at the exact second");
  a completed lesson starts from the beginning. Saving a position never completes a lesson.
- **Completing a lesson (really watched):** a lesson completes by itself once **95% of its video has
  really been played**; there is no **Mark as complete** any more (the API refuses a manual completion
  with `WATCH_REQUIRED`, and a completion before 95% with `NOT_WATCHED_ENOUGH`). Lessons completed
  before keep their tick (watched or marked). Under the video: "You have watched 42% of this video"
  with a bar, and "It completes by itself once you have watched 95% of the video. Skipping ahead
  doesn't count." Optional videos can be completed but don't count; a lesson with no YouTube link
  can't be completed and doesn't count.
  - **What counts:** the player reports, with each position save, the stretches played since the
    last one: two player reports count only when the video moved forward no faster than 2x for the
    time between them, so a seek or a jump never counts and watching a part twice counts once. The
    server merges them per student and lesson (`LessonWatch.watchedRanges`, `watchedSec`,
    `maxReachedSec`) and keeps a save's stretches only when they add no more than 2 × the seconds
    since the last save + 30 s, so a forged request can't complete a video faster than watching it.
    The video's length never shrinks once reported.
  - **No skipping ahead:** until the lesson is completed, a seek more than 5 s past the furthest
    point played is sent back there, with "You can't skip ahead to a part you haven't watched yet".
    Going back is free. Speeds above 2x are set back to 2x. Students who saved a position before
    this change can seek up to that position.
  - **Paused when they leave:** until the lesson is completed, the video pauses when the student
    switches tab, app or window (the page is hidden or loses focus; a click into the video itself
    doesn't count), with "The video paused because you left the page. Press play to carry on."
  - A completed lesson plays freely (rewatch, skip, any speed). Live courses' recordings only save
    the position, as before.
- **Hosted videos (paid courses):** in a **paid** self-paced course, a lesson's video can be a file
  the academy hosts in its private R2 bucket instead of a YouTube link (free courses stay on
  YouTube: no upload, and no hosted link is given) (`CourseSession.videoKey`; it wins when both are set). It
  plays in the academy's own player (`<video>`, no download button, no picture-in-picture, no
  right-click menu) with exactly the rules above and below: watched stretches, 95%, no skipping
  ahead, 2x cap, pause on leaving, video questions and integrity signals. Only the course's
  students and team get the link, signed per page load for 6 hours.
  - **Admin (Sessions tab of a self-paced course, ACADEMIC):** **Hosted videos** lists every lesson
    ("Hosted video", "YouTube link only" or "No video yet") with **Upload video** / **Replace video**
    / **Remove**. MP4 or WebM up to 5 GB; the browser uploads it straight to R2 with a signed link
    (3 h), showing the percentage, then attaches it. Replacing or removing deletes the old file, and
    so does deleting the lesson or the course. Attach and remove are audit-logged
    (`course.video.attached`, `course.video.removed`). The bucket needs a CORS rule once (DEPLOY.md).
- **Video questions:** a lesson can have up to 20 questions, each at a set second of its video (at
  least 30 s apart). When the video reaches an unanswered one it pauses, leaves full screen and the
  question appears **under** the player (never on top of it: YouTube's embed rules), with "Question
  1 of 3 · at 12:30" and one right option. Playing on is paused again until it is answered. A right
  answer shows the explanation (if any) and "Continue the video"; a wrong one locks the options and
  sends the student back to rewatch from the previous question (at most 5 minutes back), with no
  skipping ahead while they rewatch; the question comes back when the video reaches it again. The
  question can't be copied, cut or dragged out. Above the completion box, "This video stops for 3
  questions…" and in it "Video questions answered: 1 of 3".
  - **Completion:** a lesson completes only once 95% of its video was played **and** every question is
    answered correctly (`CHECKPOINTS_LEFT` otherwise); a right answer completes it when it was the last
    thing missing. Lessons completed before questions were added stay completed.
  - **Server checks:** which option is right never reaches the page; an answer is accepted only once
    the student has played up to the question (30 s tolerance for the save interval, `NOT_REACHED`
    otherwise); wrong tries are counted per student and question (`LessonCheckpointAnswer.wrong`), and
    answers after the right one change nothing. 20 answers a minute per user.
  - **Admin (Sessions tab of a self-paced course, ACADEMIC):** **Video questions**: download the
    template (.xlsx or .csv), fill one row per question — `lesson` (its number in the course), `at`
    (12:30, 1:02:03 or seconds; an Excel time cell without seconds is read as minutes:seconds),
    `question`, `option1`–`option6`, `correct` (one number or letter) and `explanation` (optional) —
    upload it (read in the browser), check the preview with each bad row's problem, and **Save the
    questions**. Each lesson in the file gets exactly its rows (its old questions and the answers to
    them go, after a confirmation). Below, each lesson's questions with "N right · N wrong tries", and
    **Remove lesson N's questions**. Uploads and removals are audit-logged. The data export lists the
    student's answers; deleting the account deletes them.
- **Integrity signals:** on a lesson page (enrolled student, self-paced course) these are recorded as
  possible cheating: leaving the page (other tab, window or app) while the video plays
  (`PAGE_LEFT_VIDEO`, the video also pauses), leaving it while a video question is open
  (`PAGE_LEFT_QUESTION`) and trying to copy, cut or drag a question (`COPY_QUESTION`, blocked). The
  same signal within 10 s counts once; 30 reports a minute per user. The student is told above the
  video that this is recorded, and a note says so each time. They never block anyone: admins see
  per-student counts in the **Enrolled** tab of a self-paced course ("Integrity signals"). They come
  from the browser, so they are signals, not proof. The data export lists them; deleting the
  account deletes them.
- **Progress** is required videos finished. Attendance, and sessions ticked before PR #87, don't count.
- **Attendance certificate:** issued automatically, with an email and a notification, as soon as the
  student has finished every required video and scored at least 80% on every mandatory assessment
  (exactly 80% passes; a quiz with a higher pass mark needs that). The course feedback is optional and
  doesn't affect it. The course needs at least one mandatory assessment, so watching alone never earns
  it. A student with no name on their profile gets it the next time they open the course after adding
  one. The course's Certificate rule form isn't used. A course switched to self-paced after its quizzes
  were made still needs 80% for the certificate, even where the quiz shows a lower pass mark until it
  is saved again.
- **Certificate email:** subject "You've completed {course}: your certificate is ready". It shows a
  certificate card (name, course, issue date, certificate ID), **Download your certificate** and **Add
  it to LinkedIn** buttons, how to verify it (the QR code or the verification page), and an invitation
  to share it on LinkedIn and write a testimonial. Live courses' certificates use the same design with
  completion wording.
- **Enrolment required:** the videos aren't shown on the public course page or in the Recordings library,
  even with **Recordings are public** ticked.
- **Testimonials:** once the course feedback is in or the certificate is issued, the student is asked for a review:
  stars and/or a testimonial (20 to 600 characters), with a tick agreeing to publication with their name. It's
  optional and never affects the certificate. This is now the same review every finished course
  has: see [Ratings and reviews](#52-ratings-and-reviews).
- Live courses are unchanged.

### 5.1 Course Q&A

**Status:** Pending (PR #121).

**Who:** students enrolled in the course ask, answer, vote and follow; course staff whose role has
**Answer questions** (Main instructor, Co-instructor and Moderator by default) and SUPER/ACADEMIC admins
answer as the course team and moderate. Anyone else gets "This page is for enrolled students"
(`NOT_ENROLLED`).

**Use:** learn page → **Q&A** tab (`/learn/<slug>#qa`; `?q=<question>` opens one thread), or for staff
`/teach/courses/<id>?tab=qa` (opens on **Unanswered**).

- **Ask:** a title (5–150 characters), details in Markdown (up to 5,000 characters; code blocks read left
  to right) and optionally the lesson or session it is about (the one open on the page is preselected).
  Asking follows the question.
- **List:** pinned first, then the most recent activity; filters **All**, **Unanswered**, **Mine**,
  **Following** and **This lesson** (the session open on the learn page); search in titles and details;
  20 per page.
- **Answer:** anyone who can see the question, unless it is closed. Answering follows the question.
  Staff in a publicly shown role answer under their name and the role's name; staff in an anonymous
  role, and admins outside the course staff, show only as "Course team", with no name. Students appear by first name and last initial; a deleted account shows as "Former student".
- **I have this question too** (not on your own question) and **Follow / Stop following**.
- **Edit:** only the author, within 30 minutes of posting (shown as "Edited"). Staff can't change
  anyone's words; they hide instead.
- **Accept:** the asker or the course team accepts one answer; it shows first. A student's accepted
  answer earns **5 points** (`QA_ANSWER`) once; accepting another answer or removing the acceptance
  takes them back. Staff answers, admins' answers and the asker's own answer never earn points.
- **Moderation** (Answer questions): **Pin/Unpin**, **Close/Reopen** (a closed question takes no new
  answers), **Hide/Show** a question or an answer. A hidden post stays visible to its author, marked
  hidden, and to the staff; hiding an accepted answer removes the acceptance (and its points). Each
  moderation action is in the audit log (ids only). Nothing ever removes a student or a post.
- **Status:** Unanswered until a visible answer exists, then Answered; Closed until reopened.
- **Notifications:** a new visible answer tells every follower but its author, in the app and by
  email (`qaAnswer`, through the outbox; the course's reminder-emails switch turns the emails off).
  A hidden question's answers reach only its asker.
- **Automation:** the rule **Question waiting for an answer** (Community group, recommended) alerts
  staff with Answer questions about visible questions nobody answered after N hours (6–168, default 48),
  once per question (section 11.1).
- **Limits:** 20 questions, answers or edits a minute per person; 60 votes, follows and moderation
  actions a minute.

### 5.2 Ratings and reviews

**Status:** Pending (not merged yet). **Who:** enrolled students who finished the course; ACADEMIC admins
approve. A student's rating appears publicly **only after an admin approves it**.

- **Who can rate:** an enrolled student who has finished the course: they hold a valid (not revoked)
  certificate for it, **or** the course is over (status Completed, or its end date has passed). On a
  self-paced course any enrolled student can (it has no end), and the learn page asks once the course
  feedback is in or the certificate is issued, as before. Admin previews can't. The rule is
  `canReviewCourse` in `packages/shared/src/testimonials.ts`; the learn page shows the form only when the
  API says `canReview`, and the API refuses the rest (409 `REVIEW_NOT_FINISHED`, 403 when not enrolled).
- **The form** (learn page, **How would you rate this course?**): 1 to 5 stars (a radio group: arrow keys,
  44 px targets, right to left in Arabic; **Clear stars**) plus optional words (20 to 600 characters if
  written). Stars or words are needed, and the publication tick every time. Saving always sends it back to
  review (**To review**) and, if it was published, takes it off the site until it is approved again. The
  student can remove it at any time.
- **What's public:** only **approved** reviews. The course page shows **4.7 ★ (38 ratings)** under the
  title, and course cards the same line, once the course has **5 approved ratings** (`RATING_MIN_TO_SHOW`);
  below that nothing is shown. The average has one decimal. Approved reviews with words are listed under
  **What students say** with their stars ("Rated 4 out of 5" for screen readers) and the name; stars-only
  reviews count in the average but aren't listed. The course page's structured data gets an
  `aggregateRating` (ratingValue, ratingCount, bestRating 5) only when the average is shown. Pending and
  rejected reviews never count, nor do accounts being deleted. The private session and course feedback
  (5, feedback emails) is separate: never public and never counted.
- **Moderation:** Admin → **Reviews** lists every course's reviews (**To review** first, oldest first; also
  **Published** and **Not published**), with the course, stars and words; each course's **Testimonials** tab
  shows the same for one course. Approve and reject use the same route
  (`PUT /api/admin/courses/:id/testimonials/:testimonialId/review`), which writes an audit row
  (`testimonial.reviewed`) and refreshes the public pages within seconds. ACADEMIC (and SUPER) only:
  reviews carry students' names and emails. `GET /api/admin/reviews?status=PENDING|APPROVED|REJECTED`
  (up to 200).

### 5.3 Study plan (self-paced courses)

**Status:** Pending (not merged yet). **Who:** students enrolled in a self-paced course (not admins
previewing it). **Use:** a pace the student chose, and a nudge to keep it.

- **Setting it:** the **Study plan** card on `/learn/<slug>` (side column, above Course tools) has a short
  pitch and **Make a study plan**: study days (Sun–Sat, at least one), time per day (15 minutes to 4
  hours), a start date (today by default) and a reminder time (any hour, or **No reminder**). **Edit
  plan** and **Delete plan** change or remove it at any time. One plan per student and course.
- **What gets scheduled:** the required videos not finished yet (each counts for its video length,
  the lesson's duration) and the mandatory quizzes not passed with 80% yet (20 minutes each), in course
  order (a lesson, then its quizzes; course-level quizzes last). Optional videos and lessons without a
  video don't count. Items fill each study day up to the time per day; an item that doesn't fit what is
  left of the day starts the next study day; one longer than a day spans consecutive study days ("part
  2 of 3"). Nothing is ever put on a past day.
- **What the card shows:** **Next study day** (today if it is one) with its items and minutes,
  **Finish by** (the last study day), and **On track** or **Behind by N items**: N is how many items the
  plan, laid out from its start date, expected done before today, minus those done. When everything is
  done it says so.
- **Time zone:** dates and the reminder hour use the time zone in the student's profile; without one,
  the academy's (Africa/Cairo), and the form says so.
- **Calendar:** the study days of the next 8 weeks are in the student's private calendar feed (section
  2.6) as "Study: {course} — {first item}", at the reminder time (19:00 without one), as long as the time
  per day. Saving or deleting a plan doesn't purge the feed's edge copy (that would empty the whole
  edge cache), so study days catch up within 30 minutes.
- **Reminders:** on each study day, once the reminder time has passed (the jobs tick's next-due time includes it, so the Worker wakes the API for it), an
  in-app notification and the `studyPlanReminder` email listing that day's items, with **Start studying**.
  Once per plan and day; dropped if it would be more than 3 hours late (a missed tick). None before the
  start date, for finished students (nothing left, or a certificate) or for courses that aren't Open or
  Closed. The course's **Reminders** switch on the learn page (and the email's "Stop reminder emails for
  this course" link) stops the emails; the in-app notification still comes. The student chose the time,
  so the automation quiet hours don't apply.
- **Automation:** the **Behind the study plan** rule (11.1) can nudge students who fall behind.
- Live courses have no study plan (the API answers 409).

---

## 6. Assessments (quizzes, labs, assignments)

**Status:** Live.

**Who:** ACADEMIC admins and assigned speakers create and grade; enrolled students take them.

### Creating

Admin → Courses → course → **Assessments** (speakers: Speaker portal → My courses → course →
Assessments):

- **New quiz / lab / assignment**, attached to a session or to the whole course (e.g. midpoint quiz,
  capstone). Fields: title, Markdown instructions, due date, **max points**, **pass mark** (%),
  **Mandatory for the certificate** (the student must pass it) or **Optional** (graded and earns points,
  but doesn't affect the certificate), Draft/Published, late work allowed or not. New quizzes, labs and
  assignments start as Optional. When the course's certificate rule doesn't require assessments, the
  form says the choice has no effect yet, with a link to the Certificates tab. Each row in the list
  shows a **Mandatory** or **Optional** badge. Since PR #60 the form is English only
  (Arabic text from before is kept; students see English where Arabic is empty).
- **Quiz builder:** single choice, multiple choice (all-or-nothing) and true/false; each question has a
  weight, the correct answer(s) and an explanation. Settings: attempts (0 = unlimited), best or last
  attempt counts, reveal answers (never / after the last attempt / after the due date), time limit,
  shuffle (on by default for new quizzes: each attempt gets the questions and the options in its own
  order), **seconds per question** (10–600; empty = off). Up to 200 questions. Each question can have an optional **topic** (up to 60 characters);
  the question list shows the topics with how many questions each has.
- **Question bank and practice exams:** **Questions per attempt** (1–500; empty = every question) makes
  the quiz a bank: each attempt draws that many questions at random, stored with the attempt, so a
  reload or a resumed attempt shows the same ones and grading, the review and the admin's view use
  exactly those (answers to any other question are ignored). **Balance the draw across topics** gives
  each topic a share in proportion to its number of questions (at least one each when the count
  allows). The count can't be more than the quiz's questions (a draft without questions yet may set
  it). **Use the practice exam preset** sets unlimited attempts, answers after each attempt, best
  attempt counts, Optional for the certificate, 20 questions per attempt (or all of a smaller bank)
  balanced across topics and a 30-minute timer (mock-exam mode); the count and the timer stay
  editable. The list shows "Draws N per attempt". Scores stay out of the quiz's max points: an attempt
  scores the weights it got right ÷ the weights of the questions it drew × max points, so its percent
  is its own, and the gradebook, CSV, points, leaderboards, pass marks and certificate rules (including
  the self-paced 80% rule and the minimum total) all compare that.
- **Upload a quiz from Excel or CSV**: download the template (.xlsx or .csv) with columns
  `type, question, option1…option6, correct, weight, explanation, topic` (`topic` optional; sheets
  without it still work); `correct` accepts `2`, `1,3`, `B`,
  `A,C` or `true/false`; `type` can be guessed. The preview lists each row's problem; **Add after the
  current questions** or **Replace** only when there are no errors. Nothing is saved until **Save**.
- **Import quizzes from a file** (PR #81): one .xlsx or .csv creates several
  quizzes, each on a session, with all their questions. Columns: the upload's question columns plus
  `quiz` (the title: rows with the same title are one quiz), `session` (the session's number in the
  course, or `course`/empty) and optional settings from each quiz's first row: `pass_percent`, `due`
  (Cairo time), `attempts`, `time_limit_min`, `reveal`, `mandatory`, `status` (default draft),
  `max_points`, `instructions`. Headers in any case and order, with aliases. The template has two
  quizzes on sessions 1 and 2 with every type and weights. The preview shows each quiz's session,
  questions, total weight, settings and whether it is new, skipped or replaced, plus every row's
  problem (sheet row and quiz), including sessions the course doesn't have; nothing is saved while
  there are errors. Saving is all or nothing (30 quizzes, 1,000 questions per file). A quiz whose
  title already exists in the same session is skipped, or replaced with **Replace existing quizzes
  with the same title** (refused once students submitted it). Published ones send the usual publish
  notices. Admins (ACADEMIC/SUPER) and course staff with Manage assessments; staff's new quizzes count
  toward the 30-a-day cap. Every import is audited. Step by step: [guides/QUIZZES.md](guides/QUIZZES.md).
- **Order** with ↑/↓ buttons.
- Guards: once anyone has submitted, max points, questions, weights and the key are locked (wording
  stays editable); "answers after the due date" needs late work off; a practice quiz (unlimited attempts
  with answers after each) can't be mandatory for the certificate.

### Taking (students)

- **Screenshot and copy protection** (every quiz). No web page can block a screenshot, so a quiz makes
  one less useful: the questions are hidden whenever the page loses focus (another tab, app or window,
  and many screenshot tools, which take focus) or a screenshot key is pressed (Print Screen, Cmd+Shift
  on a Mac, Windows+Shift); the student presses **Continue the quiz** to see them again, and any timer
  keeps running. Every question carries a faint watermark with the student's name and email, so a
  leaked picture shows whose attempt it was. Questions can't be selected, copied, cut, dragged,
  right-clicked or printed. Leaving the page, copy attempts and screenshot keys are counted per
  attempt (the same kind within 10 seconds counts once) and shown to the course team in the gradebook
  ("Left the page: 2"), and are in the student's data export. They are signals from the browser, not
  proof, and never block anyone. Copy blocking is for quizzes only (lessons and community stay copyable).
- **Seconds per question** (a per-question timer): the student sees one question at a time with its own
  countdown and can't go back. The server sends only the question on screen and keeps the clock: an
  answer counts only for that question and within its time plus 3 seconds; at zero the current choice
  is sent by itself; a question whose time ran out while the student was away or reloading is skipped
  (no answer). After the last question the attempt is graded; an abandoned attempt is closed later and
  graded on the answers it has. The quiz's own time limit and a hard due date still apply. Switching the
  timer on or off doesn't change attempts already open.
- Quiz player: one question per screen on phones, all on one page on wider screens; progress bar;
  a **Time spent** clock that runs from when the attempt was opened (every quiz, timed or not);
  countdown to the server's deadline that submits automatically at zero; a confirm step lists unanswered
  questions; answers survive a reload. Score screen (e.g. 15/20, 75 %, passed); answer review with
  explanations once the reveal rule allows. With the review, a quiz with topics shows a **Score by
  topic** table for that attempt (topic, points out of possible, percent with a bar, and the overall
  row; questions without a topic are "General"); like the review, it follows the reveal rule. The
  list of attempts shows each attempt's score and percent.
- A quiz that draws from a bank says "Each attempt draws different questions from a bank" and counts
  the questions of one attempt; when it doesn't count toward the certificate it carries a **Practice
  exam** badge in the learn page's lists and on its page.
- Labs and assignments, by submission type: **GitHub repo** (must be public, checked with GitHub;
  "Couldn't verify" if GitHub is unreachable), **Drive/Docs link** (drive.google.com or
  docs.google.com, with a sharing tick), **PDF** (5 MB) or **any https link**. Resubmit until the due
  date or until graded. Late work is flagged, or refused when late work is off.
- When the course offers a certificate whose rule requires assessments, each assessment in the learn
  page's lists and on its own page shows **Required for certificate** or **Optional**; otherwise
  neither badge is shown.

### Grading and the gradebook

- **Gradebook** per assessment: filters All, To grade, Graded, Late, Missing; GitHub check result; PDF
  through a 5-minute link (audited); grade with score, feedback and rubric notes. Quizzes grade
  themselves. Rows show "by {name}". Quiz rows show the integrity signals of all the student's
  attempts (left the page, copy attempts, screenshot keys) when there are any.
- **Gradebook CSV** per course: students × published assessments, total, percent and "certificate
  assessments passed".

### Emails and notices

- **Publish notice**: the first time an assessment is published, every enrolled student gets
  an in-app notification and, unless they turned the course's reminders off, the `assessmentPublished`
  email. Only for Open or Closed courses; unpublish/republish sends nothing. The notices are written
  with the publish and sent by the durable email outbox (PR #73), so a restart
  or a sleeping container can't drop them; the emails carry one-click unsubscribe headers that turn the
  course's reminders off.
- **Due reminder:** 24 hours before the due date, to students who haven't submitted (once each,
  respects the opt-out).
- **Graded:** in-app notification and `assessmentGraded` email.

---

### 6.1 Placement test

**Status:** Pending (the bank, the test, its result and the personal roadmap). **Who:**
ACADEMIC admins manage the bank; any signed-in user takes the test at `/placement` (menu → Take part).
**Use:** a student picks a domain (NLP and LLMs, MLOps…), answers a short adaptive test and learns
their level, which subtopics are strong or weak, and how well their confidence matches their answers;
the result then builds a personal roadmap from academy courses and free resources. No AI at run time:
the bank is written once and reviewed, and levels come from fixed rules (`packages/shared/src/placement.ts`).

**Domains:** Python, Machine learning fundamentals, Deep learning, NLP and LLMs, MLOps, Kubernetes. Each
maps to a profile skill (its 1–5 self-rating is compared with the result). **Levels** for questions and
results: 1 Beginner, 2 Junior, 3 Mid-level, 4 Senior (a result can also be "New to this").

**The bank** (Admin → **Placement test**, ACADEMIC):

1. **Questions per domain and level**: active questions at each level, switched-off ones, and whether
   the domain is **Open to students** (at least 5 active questions at every level) or **Needs more
   questions**.
2. **Upload** an .xlsx or .csv (read in the browser, up to 1,000 rows): the quiz upload's columns
   (type, question, option1–6, correct, explanation) plus `domain`, `level` (1–4 or beginner, junior,
   mid, senior), an optional `subtopic` (up to 60 characters; scores and the roadmap use it) and an optional `active` (no keeps the question in the bank without drawing it). Every
   row is checked first and errors list their row; nothing is saved until the file is clean. Then
   **Add these questions** or **Replace the bank of these domains** (deletes every current question of
   the domains in the file; other domains stay). English only, like assessments.
3. **Export the bank (.xlsx)**: the whole bank in the same columns, switched-off questions included (active = no). To edit questions, export, change
   them in Excel and upload back with Replace.
4. **Questions**: per domain, each question with its level, subtopic, options (correct ones ticked) and
   explanation; **Turn off** keeps it in the bank without drawing it; **Delete** removes it.

**The rules** (pure, unit-tested): 12 questions per domain; it starts at the level the student's
self-rating claims (a rating of r matches level r − 1: 3 junior, 5 senior; junior without one); two right answers in a row at a level move up a level, a wrong
answer moves down one. The level is the highest one with at least 60% right (of two questions or more)
without failing a lower one. Each answer carries a confidence (sure, think so, guessing): a subtopic
with a confidently wrong answer is a **misconception** and comes first in the feedback and the roadmap.

**Taking the test** (`/placement`, signed in):

1. A card per domain: **Start**, **Continue the test** (an unfinished attempt), **See result** with the
   last level and score, or the date it can be taken again. Domains without enough questions show
   **Coming soon**.
2. One question at a time (English, like assessments), then **How sure are you?** (I'm sure, I think so,
   I'm guessing), then **Next question**. The server draws each question at random from the level the
   rules pick, never the same question twice in an attempt; if that level has none left it takes the
   nearest level that has (the lower one first). The answer key never reaches the browser while the
   test runs, and each answer names the question number, so a double click can't answer the next one.
3. **Time limit** 45 minutes from the start (a timer shows it). After that the attempt closes with the
   questions answered (the result says so); one closed with no answer at all is dropped (no result, no
   30-day wait). Leaving the page and coming back carries on where it was.
4. **Integrity**: leaving the page (tab, app or window) while a question is on screen, and trying to copy,
   cut, drag or right-click a question, are noted (the same kind within 10 seconds counts once). The
   student sees a warning at once and the counts on the result; they never change the level.
5. **Result** (`/placement/<attempt>`): the level with what it means, the score, how the profile's
   self-rating compares (much higher, a step higher, the same, or lower: "you know more than you
   think"), the answers by confidence (sure and right, sure but wrong = misconceptions, guessed right,
   guessed wrong = gaps), each subtopic as Misconception, Gap, Fair or Strong, and a review of every
   question with the student's answer, the right one and the explanation.
6. **Retake** a domain 30 days after finishing it. One unfinished attempt per domain (a second Start
   continues it, even if the domain closed meanwhile). Questions are copied into the attempt, so later
   edits to the bank don't change past results. Finished attempts are in the student's data export;
   all of them are deleted with the account.

**My roadmap** (`/my-roadmap`, signed in; **See my roadmap** on a result and on `/placement`): a study plan
built from the latest result of each domain, with fixed rules (`packages/shared/src/my-roadmap.ts`, no AI):

1. Per tested domain (foundations first: Python, ML fundamentals, deep learning, NLP and LLMs, MLOps,
   Kubernetes): the level and the next one.
2. **Fix first**: subtopics with a misconception, then gaps, then ones to review (strong ones are left out),
   each linked to the phases of the open-source roadmaps (`/roadmaps`, free resources) that cover it. A
   subtopic the rules don't know gets the level's first phase.
3. **Then, to reach the next level**: the roadmap phases for that step (the ones not already listed).
4. **Academy courses for your level**: the domain's courses (and courses tagged with its topics) whose
   audience includes the level the student is growing into; only public courses appear.
5. An estimate: 4 hours per subtopic to fix, 2 per one to review, 8 per phase, in weeks at the profile's
   weekly hours (3.5 when not set). Domains not tested yet are listed with a link to the test.

To change what is recommended, edit `MY_ROADMAP_RESOURCES` (a test checks every phase it names still exists
in the roadmap files).

Routes: `GET /api/admin/placement`, `GET /api/admin/placement/questions?domain=`, `POST
/api/admin/placement/import`, `PATCH|DELETE /api/admin/placement/questions/:id` (ACADEMIC; imports,
switches and deletes are audited); `GET /api/placement`, `POST /api/placement/:domain/start`, `GET
/api/placement/attempts/:id`, `POST /api/placement/attempts/:id/answer`, `POST
/api/placement/attempts/:id/integrity`, `GET /api/placement/roadmap` (the signed-in user's own attempts only; someone else's answers
404). Migrations `20261217090000_placement_questions` (table `PlacementQuestion`) and
`20261217100000_placement_attempts` (table `PlacementAttempt`).

## 7. Certificates

**Status:** Live. **Who:** ACADEMIC issues; students download and share; anyone verifies.

1. Admin → Courses → course → **Certificates** → **Certificate rule**: minimum % of sessions completed
   (optional), "Students must pass every **mandatory** assessment" (assessments are marked mandatory or
   optional in the Assessments tab), a **minimum total score** (optional: points earned ÷ points of every
   published quiz, lab and assignment; work not submitted or not graded yet counts as 0; exactly the
   minimum passes), and optional wording in English and Arabic (otherwise generated). Every requirement
   that is set must be met. Students see each one with their own progress on the course page.
   **Certificate ID prefix** (optional, e.g. `MLOPS`): IDs become `MLOPS-01-2026-00001` (prefix, cohort
   number, year in Cairo, then a running number shared by every course with that prefix and never
   reused). Without a prefix, IDs stay random (`MMA-2026-7KQ4XM2P`). Changing it affects only later certificates.
2. The **roster** shows every enrolled student with sessions %, required assessments passed (and any
   waiting to be graded), average % (the total score), capstone state and an **Eligible** badge. Filters: all, eligible,
   not issued, issued, revoked.
3. Select students → **Issue** (optional grade, e.g. "Distinction"; up to 500 at once). Issuing to a
   student who doesn't meet the rule needs an explicit confirmation. Issuing twice still gives one
   certificate.
4. **Revoke** with a reason (the public page shows Revoked, the PDF stops); **Re-issue** keeps the same
   serial with a fresh snapshot of name, title and instructors.
5. CSV export. All actions audited.
6. **Automatic issue (live courses):** Automation tab → **Certificate earned** with **Issue**. After the
   course ends, each automation run issues the certificate to every eligible student who has none yet,
   so a grade given later (by an admin or course staff in /teach) is picked up on the next run.
   **Almost there** messages students who are exactly one requirement short, including the total score.

Students get the `certificateIssued` email and a notification; the dashboard's **My certificates** has
**Download PDF**, **Add to LinkedIn** (prefilled with the MLOps MENA Community organisation, so the
logo shows), **View** and **Copy link**. The PDF uses the community's own designs (Certificate of
Completion and Certificate of Attendance, the operations team's templates): the student's English name,
the course name, the course's short description (two lines at most), a QR code to the verification
page, the ID and the issue date. **Signatures:** the founder signs every certificate. When she teaches
the course (or it lists no instructor) hers is the only signature; when someone else teaches, hers moves
to the left and the instructor's signature (their name in a handwriting font), name and title go on the
right (two other instructors share the right side). The MLOps MENA watermark is redrawn from the logo. Certificates, the certificate email and the **Certified** badge email are **English only**, whatever the
student's language. One certificate per enrolment. Issuing adds the certificate bonus
points and the **Certified** badge; revoking takes both back.

Self-paced courses issue a **Certificate of Attendance** automatically: see [Self-paced courses](#self-paced-courses-free-or-paid).

**Certificates issued before the academy** (the n8n workflow and its public verification sheet):
Admin → **Certificates** → **Import earlier certificates** takes the sheet as CSV (`code, holder_name,
course, issued_on`, optional `status`, `email`, `kind`). Check the file first; a file with any error
saves nothing. Rows match on the code: new ones are added, known ones updated, nothing is deleted, and
a code issued by the academy is refused. Each prefix's numbering then continues after the highest
imported number (`MLOPS-01-2026-00208` → the next MLOps certificate is `…-00209`). An email links the
certificate to the account with that **confirmed** address, at import or when the student signs up
later; linked ones appear in **My certificates** (no PDF). Emails are never shown publicly. Deleting
the account hides the certificate; anonymisation removes its name and email, and a re-import doesn't
bring them back. Audited.

**Community event certificates** (Events section, `/events`): Admin → Events → event →
**Certificates** (`/admin/events/{id}/certificates`, ACADEMIC) lists every attendee (the name typed at
check-in, email, headline, final-project status and score) with their **Certificate of Attendance** and
**Certificate of Completion**. **Send now** sends the Certificate of Attendance to every attendee who
has none (after a confirmation), or select attendees → **Send to selected**, or **Send** on one row.
Nothing is sent automatically unless the event turns on automatic attendance certificates. The
**Certificate of Completion** goes only to attendees whose final project is **graded** with at least
the event's pass score (or any graded project when there's no pass score): send it to every passing
project at once or one by one. One certificate per attendee and kind (sending twice still gives one);
**Revoke** with a reason and **Re-issue** (same ID, the name, event title and tracks as they are now,
today's date) work like course certificates; CSV export; all actions audited. IDs share the course
certificates' format and ID space (`MMA-2026-7KQ4XM2P`; a new ID is checked against course, event and
earlier certificates). The PDF uses the same Attendance and Completion designs, **English only**: the
attendee's name, the event title, a line built from the event ("For attending the GDG Assiut hands-on
workshop, 10 December 2026, Badr University in Assiut.", with the tracks they picked), the QR code to
the verification page, the ID, the issue date and the founder's signature. The attendee gets the
English `eventCertificateIssued` email and a notification; the certificate appears in **My
certificates** (Download PDF, Add to LinkedIn with the MLOps MENA Community organisation, View, Copy
link) and on the event page. The public page (`/certificates/{ID}`, `/verify-certificate`) shows the
holder's name, the event (linked), the kind, the date and Valid/Revoked; emails are never shown.
Account export includes event certificates and final projects; anonymisation empties the printed
name (the page then says "no longer available") and removes the project links, notes and feedback.

### 7.1 Final projects for events

**Status:** Pending (this PR). **Who:** attendees submit; ACADEMIC grades.

An event can have a final project (set in the event editor: brief in English and Arabic, a data file,
deadline, rubric, pass score). On the event page, signed-in **attendees** (anyone with a check-in for
that event) see the brief (Markdown), the rubric with each criterion's points and the pass score, the
deadline and a **Download the data file** button (only attendees and admins can download it), then the
form: **repository link** (required, http(s)), **demo link** (optional: a Telegram bot or the page of a
website chatbot), **extra link** (optional, e.g. the no-LLM version) and notes. They can edit it until
it's graded; after the deadline submissions close, except for someone the team asked for changes.
Non-attendees see nothing. Admin → Events → event → **Final projects**
(`/admin/events/{id}/projects`): every submission with filters (submitted, changes requested, graded)
and CSV; **Grade** opens the rubric: points for each criterion (whole numbers from 0 to the criterion's
points, all required to grade), feedback, then **Save grade** or **Ask for changes** (needs feedback and
reopens the submission). The attendee gets a notification and the `eventProjectGraded` email in their
language, and sees the score per criterion and the feedback on the event page. A passing graded project
makes the attendee eligible for the Certificate of Completion (sent by the team from Certificates).
Audited.

### 7.2 What to learn next

**Status:** Pending (this PR). **Who:** students with a course certificate. **Use:** keep learning after a
course instead of stopping at the certificate.

- **Where:** on the dashboard, under **My certificates**, for the latest valid course certificate.
- **What it suggests:** up to three courses: first the next course in each learning path that holds the
  finished course, then courses that share a topic with it, at the same level or above (most shared
  topics first). Courses the student already applied to, is enrolled in or finished are left out, and so
  are past cohorts and closed courses (coming-soon courses stay in). A link to the personal roadmap
  (/my-roadmap) is always shown.
- **How:** pure rules in `packages/shared/src/whats-next.ts`, from public course facts and the learning
  paths in `apps/web/src/lib/paths.ts`; no new data and no AI.

---

## 8. Points, badges and leaderboards

**Status:** Live; Telegram and Discord usernames and search on the course leaderboard are **Merged**
(PR #89). Full rules and the proposed scheme
for the two courses are in [POINTS.md](POINTS.md).

- **Students earn points** automatically for assessments (the counted score, rounded), for marking a
  session done (5 by default), for a certificate (50 by default) and for an approved challenge entry
  (the challenge's points, 0–500, section 8.1); the team adds or removes points by hand (community
  help, other, correction) or by CSV import.
- **Where students see them:** dashboard points card, Profile → Points (full history, per-course
  totals, badges).
- **Leaderboards** (learn page → Leaderboard): **This week** and **Whole course**, top 10, opt-in
  ("Show me on the leaderboard", off by default), shown as first name + last initial. Weeks run in
  Cairo time from the first session's day. Students who haven't opted in see privately where they would
  rank. After the course ends the board becomes **Best of the course**.
- **Badges:** automatic *Top of the week*, *Top of the course* (ranks 1–3), *Perfect score* (100 % on a
  quiz), *Finisher* (attended every session), *Certified*; manual *Top performer*, *Community
  helper*, *Speaker* (also automatic when a speaker's first published session ends); and one automatic
  badge per **challenge** (8.1), awarded when an entry is approved. Badge awards send an in-app
  notification and the `badgeAwarded` email.
- **Admin** (ACADEMIC): Admin → Points & badges (badge catalog, add manual badges, activate/deactivate,
  points CSV import with a dry-run preview); Admin → Students → student → **Award or adjust points** and
  award/revoke manual badges; Admin → Courses → course → **Leaderboard** (everyone ranked, hidden ones
  marked, Telegram and Discord usernames, search by name, email, Telegram or Discord, CSV with
  the usernames).
- **Speakers**: My courses → course → **Points**: give or take away course points for an
  enrolled student with a reason and a note.

---

#### Badge pictures

Status: **Pending** (#198)

- Every badge can have a picture next to its emoji. The 8 built-in badges ship with colourful comic-style round pictures made with Gemini (`apps/web/public/badges/<code>.webp`, about 10 KB each); migration `20270101160000_badge_images` adds `Badge.imageUrl` and sets them.
- **Admin → Points & badges**: **Picture** on each badge uploads, changes or removes it (PNG, JPG or WebP up to 5 MB; an animated WebP plays as is). A new manual badge can get one when it is created. Without a picture the emoji shows.
- On the site the picture wiggles and bobs, a shine sweeps across it now and then and it pops on hover (transform only; nothing fades). With reduced motion it stays still.
- Accepted values: an uploaded image (`/api/media/…`), an https URL, or a built-in `/badges/<name>.webp`.

### 8.1 Cohort challenges

**Status:** Pending (this PR).

**What:** time-boxed challenges such as "Deploy a model in a week". A student sends a link to their
work (a repository or a live demo) and a note; the team reviews it; an approved entry earns the
challenge's **badge** and its **points**.

**Who can enter:** a challenge is either **open to every signed-in member** or tied to **one course**,
and then only that course's enrolled students can enter (others get "This challenge is for the
students of its course").

**For everyone** (no account needed): **/challenges** (Community menu → Take part → Challenges) lists
the published challenges in three groups, **Open now**, **Coming up** and **Past challenges**, with
dates, the reward, who it is for, how many people finished it (approved entries of accounts that still
exist) and the names of the finishers **who chose to be shown**. Each challenge has its own page
(`/challenges/{address}`) with the brief (Markdown).

**Students:**

1. Open the challenge (from /challenges, or the **Challenges** card on a course's learn page for that
   course's challenges).
2. While it is open (between its start and end), fill in **Link to your work** (https only, up to 500
   characters), an optional **Note for the reviewers** (up to 1,000 characters) and, if you like, tick
   **Show my name on the public challenges page** (off by default; first name + last initial, only
   once approved).
3. The entry waits for review. Until it is approved you can change it and send it again while the
   challenge is open; a rejected entry ("Needs changes") shows the team's feedback and goes back to
   "Waiting for review" when you send it again. Before the start or after the end, sending is refused.
4. Once approved the entry is final; the name choice can still be changed at any time.

**Staff:**

- **Admin → Challenges** (ACADEMIC, like points and badges): every challenge. **New challenge**: the
  course (empty = every member; can't be changed later), the address (can't be changed later), English
  and Arabic title and brief, start and end, points (0–500), the badge icon (an emoji) and the status
  (**Draft**, **Published**, **Archived**). The challenge's badge is created with it, named after its
  title (kind automatic). Only published challenges are visible; archiving hides one from every list
  and keeps entries, badges and points.
- **Entries**: pending first, with the student, the link, the note and the last review. **Approve**
  (optional feedback) or **Ask for changes** (feedback required; the student sees it).
- **Teaching → {course} → Challenges** (course staff): the same for that course's challenges only.
  Creating and editing needs **Manage assessments**; reviewing needs **Grade** (either opens the tab).

**Rules:**

- Approving gives the badge **once per challenge** and the points through an automatic ledger entry
  tied to the entry (`CHALLENGE`), so approving again, or two reviewers at once, never adds them twice.
  A course challenge's points and badge count toward that course (its leaderboard); a challenge open
  to all counts toward the overall total only.
- **Asking for changes on an approved entry takes the points back (to 0) and removes the badge**, the
  way revoking a certificate takes back its bonus and the *Certified* badge. Challenge badges are
  automatic, so they can't be awarded or revoked by hand (the review is the only switch). Approving
  again gives them back once.
- Points are the challenge's value at the time of approval; changing a challenge's points later
  doesn't change entries already approved (approving one again updates it).
- The student is told in-app (in their language) on approval and when changes are asked for; an
  approval also sends the `badgeAwarded` email (bulk lane, same opt-outs as every badge).
- Nothing here ever removes a student from a course.
- Limits: 10 entry or name-choice changes a minute per student; staff writes 30 a minute.

---

**Community bot feed** (Merged): the Telegram community bot reads quiz submissions, practical tasks and attendance from the academy and sends the team a daily, weekly or monthly leaderboard of Telegram usernames and scores. It reads only the account id, Telegram username, course and timestamps, for enrolled students whose accounts still exist. The Telegram username stays with the team: it is shown in the group only for members who linked their account and did not opt out. Scores and rules live in the bot (`MLOpsMENACommunity/community-bot`), and academy points are unchanged. Off until `BOT_API_TOKEN` is set.

### 8.2 Quiz games

**Status:** Pending (this PR).

**What:** short games built from the course's own quiz questions, so students practise between
sessions and in them. Three games: a **speed round** (solo), a **daily challenge** (solo, the same
questions for everyone) and a **live game** run by the instructor, like Kahoot. No outside service
and no cost: everything runs on the academy's API and database.

**Where the questions come from:** quizzes marked **Use its questions in the course's quiz games**
(Assessments → quiz → the box under the draw settings). Only published quizzes, and only their
single-choice, multiple-select and true/false questions with a right option. A multiple-select
question is right only when exactly the right options are ticked (then **Send my answer**). A quiz that counts for the certificate
can't be marked (the games show each answer at once). The games open when the course has at least
5 such questions; the learn page then shows a **Quiz games** card (Play, Join with a PIN).

**Students** (`/learn/{slug}/games`, enrolled students; ACADEMIC admins can look but not play):

- **Speed round:** 10 random questions, 20 seconds each. After each answer: right or wrong, the
  right option and the question's explanation. Up to 20 rounds a day per course.
- **Daily challenge:** 5 questions a day, picked the same for everyone in the course (changes at
  Cairo midnight), one try a day, with a **day streak** (days in a row).
- **Scoring (all games):** a right answer is worth 500–1,000 by speed (1,000 at once, 500 at the
  last second) plus 100 per right answer in a row before it (at most +500); wrong or late = 0. The
  server times each answer from when it sent the question and never sends the answer key before
  the answer. Single-choice options are shuffled per round (per game for live games).
- **Boards:** today's daily challenge and the best speed rounds, top 10 plus your own row. Names
  (first name + last initial) only for students who opted in to the course leaderboard; others
  show as "A student".
- **Course points** (ledger reason `GAME`): one per right answer in solo games, at most **20 a day**
  per course (source `GAME_DAY`). They count toward points and leaderboards, never toward a
  certificate rule.

**Live game** (like Kahoot):

1. Course staff with **Manage assessments** (and SUPER/ACADEMIC admins) open **Teaching → {course} →
   Games**, choose the number of questions (3–30) and seconds per question (10–60) and press **Open a
   live game**. Opening a new game ends the course's previous open one.
2. The host screen (`/teach/courses/{id}/live/{gameId}`, for screen sharing or a projector) shows
   the join address `/play` and a **6-digit PIN**, and the names as students join.
3. Students open `/play` (or the Quiz games page), enter the PIN and see their name on the screen.
   Only students enrolled in the course can join (up to 500).
4. **Start**: everyone gets the same question with a countdown; the question and the four coloured
   tiles (with shapes) show on the phones too, for online sessions. The question closes when the
   time is up or everyone answered (or **Show the answer**). The host sees how many picked each
   option, the right one, the explanation and the top 5; each phone shows right/wrong, the points,
   the streak and its rank.
5. **Next** until the last question, then the **podium**. Ending gives each player one course point
   per right answer plus 10/6/3 for the top three (source `LIVE_GAME`, once per game). A game left
   for 60 minutes ends by itself.

**Live game extras:**

- **Teams:** the host picks no teams or 2–4 teams. Players go to the smallest team as they join and
  see their team on their phone. After each question and at the end, **Team scores** show each
  team's average score (so a bigger team doesn't win by size). Course points stay per player.
- **Quick poll and word cloud:** in the lobby or after a question the host opens a **Quick poll**
  (question + 2–4 options) or a **Word cloud** (question; each player sends one word or short
  phrase, up to 30 characters, counted the same whatever the case or punctuation). No points, no
  right answer. Every screen shows it; a phone shows the live results once it answered. The host
  can **Stop answers**, take a word off the cloud (✕) and go **Back to the game**. Starting a
  question or ending the game closes it.
- **Most missed questions:** when the game ends the host screen lists every question asked with
  the share who got it right, the hardest first, and the wrong option picked most. **Teaching →
  Games → Recent live games** lists the last 10 games with a link to each report.

**Look:** the game screens are a dark "glass arena" (frosted panels over slow aurora colours of the
logo), with confetti, emoji rain and the MLOps MENA community stickers (`public/stickers`, about
10 KB each) popping up for right answers, streaks, wrong answers and wins. Nothing animates for
people who ask their device for less motion, and text never fades (contrast holds mid-animation).

**Load:** the live screens get updates over one server-sent-events stream each (no polling); a
change is built once and sent to everyone, and the "answered" counter is sent at most every 0.4 s.

**API:** `GET /api/learn/:slug/games`, `POST /api/learn/:slug/games/{speed|daily}`,
`GET /api/games/rounds/:id`, `POST /api/games/rounds/:id/answer`, `POST /api/live-games/join`,
`GET /api/live-games/:id`, `GET /api/live-games/:id/events` (SSE), `POST /api/live-games/:id/answer`;
staff: `GET /api/teach/courses/:courseId/live-games/pool`, `POST …/live-games`,
`GET …/live-games/:id`, `POST …/live-games/:id/action` (START, REVEAL, NEXT, END),
`GET …/live-games/:id/events` (SSE), `GET …/live-games` (recent games),
`POST …/live-games/:id/poll` (open a poll or word cloud), `POST …/live-games/:id/poll/action`
(CLOSE, CLEAR, HIDE_WORD); players: `POST /api/live-games/:id/poll`. Answers send `optionId` or
`optionIds` (multiple select).

---

#### Light and dark look

Game screens come in two looks (Aya's picks from the design canvas): **Daylight** (light, warm cream, white cards) and **Midnight Studio** (dark, calm). They follow the device's light/dark setting; a sun/moon switch at the bottom corner overrides it and is remembered on that device. Calm motion in both: drifting dust, slow colour blobs, cards rising one after another, a light running along progress bars, and the logo loader (#206) with rotating lines while a game loads. Reduced motion turns all of it off; text never fades.

#### Friday Cup

- Once a week, on Friday (Cairo day, 00:00–23:59), every student of the course plays the same 15 questions, 20 seconds each, one try (the "Friday Cup" banner at the top of the games page; `POST /api/learn/{slug}/games/cup`, 409 `GAMES_CUP_CLOSED` on other days).
- The banner shows the prizes, the board while the Cup is on, and the last Cup's top three (and the student's own place); names follow the course leaderboard opt-in like the other boards. On other days it says when the next Cup is.
- Right answers count toward the usual solo game points (20 a day). Once the Friday is over, places 1–3 get **+15 / +10 / +5** course points (ledger reason `GAME`, source `GAME_CUP`); equal scores share the place and the prize, a zero score wins nothing. The scheduled job `fridayCupPoints` awards them and catches up on the last two Cups; running it again adds nothing.
- A Cup result can be shared on LinkedIn like the other games (8.3).

### 8.3 Share a result on LinkedIn

Status: **Pending** (#198)

- **Where:** a passed quiz's score screen, the end of a speed round or daily challenge (score above 0), and a player's screen when a live game ends.
- **Share on LinkedIn** makes the result's public page, opens LinkedIn's share box with that link, and copies a ready caption (en/ar/fr) to paste into the post. **Copy link** makes the same page without opening LinkedIn.
- **Public page** `/{locale}/s/{id}`: a frozen snapshot only (the student's name, the course, the quiz title or game, the score, right answers, the place in a live game, the date) behind a random 16-character id. No email, photo or other data. Kept out of search (noindex) and never cached. Its LinkedIn picture (Open Graph image, 1200×630) is drawn by the web app in English (Arabic-only names fall back to "An MLOps MENA student"). The course button links back with `utm_source=share_card`.
- **Rules:** only the student's own result; quizzes only when submitted, graded and passed; live games only after they end. Sharing the same result again returns the same page.
- **Stop sharing** (under the buttons, after sharing) takes the page down at once ("no longer shared"). Deleting the account deletes the student's share pages.
- **Cost:** nothing extra: no image storage (the picture is drawn on request) and no third-party service.
- API: `POST /api/share-cards` `{kind: QUIZ|SPEED|DAILY|LIVE, sourceId}`, `DELETE /api/share-cards/{id}`, public `GET /api/share-cards/{id}`.

### 8.4 Review cards

Status: **Pending** (#198)

- **Where:** Profile → **Review** (only the student sees it), a summary card on the dashboard when there is something to revise, and a "See what to revise" link on a quiz result below 100% and at the end of a solo game with a wrong answer.
- **What is on it:** every question the student got wrong in a quiz or a quiz game (speed round, daily challenge, live game) and has not answered right since, one card per course and question topic ("General" without a topic). Each question shows the quiz it comes from, where it was missed (quiz, game or both), how many times and when.
- **The answer:** "Show answer" shows the right option(s) and the explanation only where the student can already see them: the quiz's answers are revealed to them, or the quiz is used in games (games show answers as they play). Otherwise "The answer shows once the quiz reveals it".
- **Leaving the list:** answering the question right later in a quiz or a game, or ticking **Got it** (with Undo). Getting it wrong again after a tick brings it back.
- **Data:** worked out on request from the student's own quiz attempts and game answers of the last 180 days (quiz attempts: all); only the Got it ticks are stored (`ReviewDone`). Hidden quizzes (not published) drop out. Nothing is sent anywhere and nothing costs money.
- API: `GET /api/me/review`, `POST /api/me/review/done` `{questionId, done}`.
- The personal data export now also includes quiz game rounds, live game results, poll answers, shared results and Got it ticks.

### 8.5 Academy leaderboard

Status: **Pending** (#198)

- **Where:** `/leaderboard` for signed-in users, linked from the dashboard points card and the games page.
- **What counts:** course points from every course added together (quizzes, games, the Friday Cup, sessions, attendance, certificates, manual points), less removed entries. **This month** counts points earned in the Cairo calendar month; **All time** counts them all. The top three get a podium, then up to 25 rows, each with how many courses the points came from.
- **Privacy:** its own switch, **Show me on the academy leaderboard**, off by default and separate from each course board (those only cover classmates). Everyone else is counted but not named; each student sees, privately, where they stand or would stand. Deleting an account turns it off. The choice is in the personal data export.
- **Admin:** Admin → Settings → Leaderboard → **Academy leaderboard** turns the page off (the API answers `ACADEMY_BOARD_OFF`).
- API: `GET /api/leaderboard?scope=month|all`, `PUT /api/leaderboard/opt-in` `{show}`. Migration `20270101140000_academy_board` (`Profile.showOnAcademyBoard`).

### 8.6 Student public pages

Status: **Pending** (#198)

- **Where:** Profile → **Public page** (settings) and `/{locale}/u/{handle}` (the page; kept out of search, always fresh).
- **Off by default.** Nothing is public until the student ticks **Show my page to anyone with the link** and saves; unticking stops it at once.
- **What it can show:** photo (JPG/PNG/WebP up to 2 MB, private bucket, served by the API only while the page is public), a one-line headline (120), a bio (600), and, each with its own switch, the links from Profile → Links (https only), certificates (not revoked, with Verify links), badges and total points. Never the email or anything else from the profile.
- **Address:** `a–z`, digits and hyphens, 3–30 characters, unique; site words (admin, academy, …) are refused. A first address is suggested from the English name.
- **Share:** the live page has View my page and **Share on LinkedIn** (caption copied).
- **Admin:** Admin → Points & badges → **Public pages** lists published pages with **Take down / Restore** (audited; the student sees it was taken down). Admin → Settings → **Student public pages** turns every page off.
- **Privacy:** deleting the account removes the page and photo at once; the page settings are in the personal data export.
- API: `GET/PUT /api/me/public-profile`, `POST/DELETE/GET /api/me/public-profile/photo`, `GET /api/u/:handle`, `GET /api/u/:handle/photo`, `GET /api/admin/public-profiles`, `PUT /api/admin/public-profiles/:userId/hidden`. Migration `20270101150000_public_profiles` (table `PublicProfile`).

### 8.7 Learning streak

**Status:** Pending (this PR). **Who:** every signed-in student. **Use:** a reason to learn a little
every day, like a daily streak in a language app.

- **What counts:** a day (Cairo time) counts when the student completes a lesson, submits a quiz,
  lab or assignment, attends a live session (Present or Partial in the attendance) or plays a quiz game.
  Nothing new is stored: the streak is worked out from those records each time it is shown.
- **Freeze:** one missed day a week (Sunday to Saturday) is covered for free and keeps the streak
  without adding to it; a second missed day in the same week ends it. Freezes are never sold.
- **Where:** the **Learning streak** card on the dashboard: the number of days, today's status, the
  last 7 days (learned, covered by a freeze, missed, today) and whether this week's freeze is free.
- **Badges:** *7-day streak* 🔥, *30-day streak* ⚡ and *100-day streak* 🌟, each once per student
  (automatic, awarded when the card is loaded with that streak).
- **API:** `GET /api/me/streak`. Rules: `packages/shared/src/streak.ts`.

---

## 9. The speaker portal

**Status:** Live.

**Who:** speakers (their own account), SPEAKERS admins. **Business use:** a pipeline of community
speakers who apply, book a slot and teach, with little back-and-forth for the team.

### 9.1 Apply

1. Register with **I'm a speaker** (or from `/speakers`).
2. `/speaker/apply`: full name, phone/WhatsApp, LinkedIn (required), optional GitHub, title, company,
   country, short bio, optional photo (an https link), areas, **what you offer** (Session, Course or
   Podcast), title, abstract (50–2,000 characters), format (talk, hands-on, workshop, Q&A, course,
   podcast), language, preferred months, **how did you hear about us** (with the member's name for "An
   MLOps MENA member"), and optional **details** for the kind (audience, prerequisites, outcomes, level,
   tags; for a course: modules, outline, hours per week, weeks, materials link; for a podcast: guests,
   topics, interview or panel, host).
3. The team reviews (Admin → Speakers → Applications): **Approve** creates (or links) the public speaker
   profile; **Reject** needs a note, and the speaker can edit and resend. The speaker gets the
   `speakerReviewed` email and a notification.

### 9.2 Book a slot

1. The team publishes **availability** (Admin → Speakers → Availability: add one slot, or the bulk
   generator by weekday, Cairo time, duration and months; existing times are skipped).
2. An approved speaker sees open slots by month on `/speaker` and **books** one, with its title,
   abstract, kind and details. Limits: at most 2 upcoming bookings (Settings), only slots more than 3
   days ahead (Settings), no double booking.
3. A **Session** or **Podcast** booking creates a **draft live session**; a **Course** booking creates a
   **draft course**. The session team addresses
   (Settings → Session team emails) each get the `speakerBookingTeam` email; admins with the SPEAKERS
   preset get an in-app notification; the speaker gets `speakerBookingConfirmed` with calendar links.
4. The speaker can edit details until the session is published, and **cancel** until 3 days before
   (the slot reopens; a draft is deleted, a published session is cancelled and its registrants
   emailed; the team is emailed). Admins can **Release** any booking.
5. When the team publishes the session, the speaker gets `speakerSessionPublished`.

### 9.3 Announcements

**Status:** Live. On `/speaker` → **My courses & sessions**, a speaker messages the enrolled students
of each course they're **assigned** to, and the registrants of each published live session where they
are speaker, host or guest (until 30 days after it starts). Compose (subject, message, optional
Arabic) → **Review and send** ("Send to N people?") → **Send now**. No approval. Limits: 5 per course or
session and 20 per speaker per 24 hours; subject 120 and message 3,000 characters, plain text. Speakers
see counts only, never who. Delivered in-app, by email (bulk lane) and on the learn page as "From
{name}"; audited.

### 9.4 Course staff and the Teaching area

**Status:** Live (PR #70). Replaced "assigned speakers" (PR #54, #61).

**Who:** every course has a **staff**: a Main instructor (expected, one person), optional
Co-instructors, optional Moderators (course admins), and any other role the team creates for that
course ("Teaching assistant", "Guest lecturer", …). Anyone with an academy account can be on a
course's staff (a speaker, an admin, or a student, e.g. a past top student as a moderator), and they
reach only the courses they are on.

**Roles are per course.** Admin → Courses → {course} → **Staff** (ACADEMIC or SUPER):

- **Roles:** each course starts with three editable built-in roles. *Main instructor* (every
  permission; can be renamed and changed, never deleted), *Co-instructor* (assessments, grading,
  materials, roster, attendance, points, announcements, session feedback, answer questions) and *Moderator* (roster,
  attendance, points, announcements, session feedback, answer questions; anonymous). Only the Main instructor manages
  automation rules by default. Add any role: an English and Arabic name, the permission checkboxes,
  **Shown** or **Anonymous**, and an order. A role can be deleted once nobody is in it.
- **People:** add an existing account by email, or pick a public speaker profile; choose the role;
  change it or remove the person later. An account's own speaker profile comes with it (the course
  page shows it); a profile without an account is shown on the page and can do nothing.
- A warning shows when nobody is in the Main instructor role.
- The course editor's **Instructors** field and Admin → Speakers → speaker → **Assigned courses** are
  shortcuts to the same staff list (the first instructor is the Main instructor, the rest
  Co-instructors), not a second list.

**Permissions** (the checkboxes):

| Group | Permission | What it opens |
|---|---|---|
| Teaching | Manage assessments | Create, edit, publish, upload and import quizzes and assignments |
| Teaching | Grade | Submissions, feedback, the gradebook and its CSV |
| Course material | Manage materials | Session materials, recordings, assignment links, descriptions |
| Students and attendance | See the roster | Enrolled students' name, email (Telegram and Discord once profiles have them) |
| Students and attendance | Upload attendance | Google Meet attendance files, marking by hand |
| Students and attendance | Manage points | Add, edit and remove course points (within the speaker points cap) |
| Communication | Send announcements | Messages to enrolled students, sent at once, "From" the sender |
| Communication | Answer questions | The Q&A tab: answer as the course team, accept, pin, close and reopen, hide and unhide (section 5.1). Main instructor, Co-instructor and Moderator have it by default |
| Communication | See session feedback | The Feedback tab: each session's and the course's average rating and comments, **without students' names** (admins see names) |
| Course management | Edit the course | Course details (not status, address, type, price or who teaches) |
| Course management | Manage sessions | Dates, Meet links, the session list |
| Course management | Review applications | This course's applications: review and move them (never one's own) |
| Course management | Enrol students | Enrol by email, invites, the waiting list. On a paid course enrolling by email skips the payment, so there only staff who are also SUPER or ADMISSIONS admins can use it (others get `PAYMENT_WAIVER_ADMIN_ONLY`; the waiting list still works) |
| Course management | Issue certificates | The rule, issue, revoke, re-issue |
| Course management | Manage automation rules | The Automation tab: switch the course's automation rules on and off, change their settings, preview, pause (section 11.1) |

**The Teaching area** at **/teach** (linked from the dashboard and the speaker portal) lists the
courses whose staff you are on, with your role. Each course shows only the tabs your role opens:
Assessments, Gradebook, Challenges, Materials, Attendance, Points, Roster, Announcements, Q&A, Feedback, Details, Sessions,
Applications, Enrolment, Certificates, Automation. They are the admin screens, limited to that course. The old
`/speaker/courses/…` pages redirect there.

**Public course page:** the people in Shown roles, grouped by role (Main instructor first), with the
name, title and photo of their public speaker profile, or else their account name. Anonymous staff
never appear, and no email is ever shown.

**Rules:** checked by the API on every request, from the database: SUPER and ACADEMIC admins can do
everything in every course; anyone else needs a staff row in that course whose role has the
permission, and the course must not be archived. An id from another course is "not found". Every
change is in the audit log with the person's name. Limits as before: 30 writes a minute, 60 grading
actions a minute, 30 new assessments per 24 hours, 5 announcements per course and 20 in total per
24 hours per person.

### 9.5 Consultations (paid 1:1 calls)

**Status:** Staging (PR #86).

**Who:** speakers the team lists as experts (Aya, Sameh and Hossam to start), signed-in students with a
confirmed email, SPEAKERS admins (who is listed) and FINANCE admins (payments and bookings).
**Business use:** paid 1:1 calls with senior engineers, paid by InstaPay or a mobile wallet and
checked by hand until Paymob arrives. **Pick a time, pay, and the time is held until the payment is checked.**
The wallet numbers and names live in Admin → Settings (the database), never in the code.

0. **The experts list** (`/consultations`): a search (name, skill, company, school) and filters
   (**All experts**, **1:1 calls**, **For companies** when an expert takes company requests), then
   one card per expert: photo, name, title, the first line of **Experience** (current role) and of
   **Education**, up to 4 **Can help with** chips (+N more), the names of their session types,
   **View profile** and **Book a call** (straight to the booking panel); **no prices**. The expert's
   page shows every "can help with" line, the experience as a timeline, the education, the bio and
   the booking panel. Order: **Order on the consultations page** (Admin → Consultations → Experts;
   1 first), then the speaker's Order on the home page, then by name. The first six show; **See more
   experts** shows the rest (a search or filter shows every match). Experience, education and "can
   help with" are one item per line, up to 6 each (100 characters a line), in English and Arabic,
   edited by the expert (`/consultations/expert`) or SPEAKERS admins. A new expert needs no code:
   add the speaker (name, photo, bio, LinkedIn) in Admin → Speakers, then list them, write their
   profile lines and set their sessions and prices in Admin → Consultations → Experts.
1. **Listing an expert** (Admin → Consultations → Experts, SPEAKERS): on a speaker profile with a
   public page, set the prices (EGP, from 1, for 30 and/or 60 minutes), a fixed Meet or Zoom link,
   the time zone, weekly hours (on the hour or half hour), minimum notice (default 24 h, at least 3 h)
   and how far ahead students can book (default 30 days). Listing needs a price, and a link or a
   connected Google Calendar. An expert with a linked account can change all of this on
   `/consultations/expert`; admins can be experts too. Setting an expert up here approves them.
1a. **Speakers ask to offer consultations** (`/consultations/expert`, any account with a speaker
   profile): a speaker who isn't an expert yet sees **Offer consultations** on `/speaker` and asks
   with a short message (20 to 1,500 characters; `POST /api/consultations/expert/application`).
   The request is **waiting for approval** (SPEAKERS admins get an in-app notice, no email) and the
   speaker can already set hours, prices, session types and Google Calendar. In Admin →
   Consultations → Experts, **Requests to offer consultations** lists them with the message;
   SPEAKERS admins **Approve** or **Deny** with a reason the speaker sees
   (`POST /api/admin/consultations/experts/:instructorId/decision`); the speaker is told in the app.
   A denied speaker may ask again. **Stop their consultations** (deny on an approved expert) unlists
   them; calls already paid for stay. Experts set up before this are approved.
1b. **The expert controls their own listing and codes** (approved experts only): **Show me on the
   consultations page / Hide me** (`PUT /api/consultations/expert/listing`; showing needs a price or
   a session type and a link or a connected Google Calendar), and **Your promo codes**, the same
   fields as 3a but always for their own calls only, up to 20
   (`GET/POST/PUT/DELETE /api/consultations/expert/coupons`). They see and edit only codes for
   their calls (also ones an admin made for them), never codes for every expert or for another
   expert. Admin → Consultations → Promo codes marks codes **made by the expert**.
2. **The booking journey** (`/consultations/<expert>`): the expert's experience, education, what
   they can help with and bio, and a panel in three steps: **1. Choose a session** (the session
   types and plain call lengths, with descriptions and length, no price), **2. Pick a day and time**
   (open times in the visitor's time zone), **3. Price and payment** (the price, the picked time, a
   **promo code** field and the total). A request session (e.g. company consultation) shows its
   price and the request form after step 1. Signing in from step 3 comes back with the same
   session and time (`?session=…&time=…`).
3. **Paying:** a signed-in student, after picking a time, picks a wallet (InstaPay, Vodafone Cash,
   Orange Cash or e& money, each shown once its number is set in Settings), sends the amount
   (picking InstaPay shows **Open in InstaPay** and the QR code when the link is set in Settings),
   and uploads the transfer screenshot (JPG, PNG or PDF, up to 5 MB) with an optional reference
   and a note for the expert. The booking is **Payment being checked**; the student gets
   `consultationPayment` (received), the **expert** gets `consultationNewBooking` (who booked, the
   session, the time they picked and their note; the payment is being checked) and an in-app
   notification, and FINANCE admins an in-app notification and a Telegram alert (11.2). At most 3 calls
   paid but not booked per student; 5 uploads a minute. The **picked time is held** for them while
   the payment is under review (other students don't see it; a rejection or cancellation gives it
   back).
3a. **Promo codes** (Admin → Consultations → Promo codes, FINANCE): a code for **one expert** or for
   **every expert**, percentage (1 to 99) or a fixed EGP amount, optional maximum uses, start and
   end, on/off and a team note; codes are unique across consultations (separate from course
   coupons). The student applies it at step 3 (`POST /api/consultations/experts/:slug/quote`,
   10 a minute) and it is checked again when paying (under a lock, so the limit holds); at least
   1 EGP stays due. The booking keeps the code and the discount; rejected and cancelled bookings
   give their use back. A used code can only be switched off.
4. **Review** (Admin → Consultations → Bookings, FINANCE): the queue (oldest first) shows the student,
   wallet, reference, the screenshot (opened through a short-lived link, every view audited) and a
   warning when the same screenshot or reference was used on another booking, the held time and
   the promo code. **Approve**: the call is **Booked** at the held time straight away (even inside
   the expert's notice period) and both sides get the confirmation; without a held time, or if it
   can't be booked any more, it is **Paid** and the student gets an email and a notification to
   book a time. **Reject**
   (reason required): the student sees why. An admin can't review their own payment.
5. **Booking a time:** on the booking page the student picks one of the expert's open times (also
   reachable if the expert was unlisted since). The call is **Booked** and both sides get
   `consultationConfirmed` with the link, Add to Google Calendar and an .ics (neither carries the
   link). Two students can never book overlapping calls with the same expert.
6. **No refunds, one move:** the student can't cancel a paid call; they can move a booked call once
   to another open time, up to 24 hours before (both sides told; reminders follow). The expert or a
   FINANCE admin can cancel a paid call (booked or not): the student is told they'll be refunded
   (by hand) and the booking shows "refund due". The Refund Policy says so.
7. **Reminders and retention** (jobs tick, when due): 24 hours and 1 hour before a booked call, to both
   sides (no "tomorrow" email within 2 hours of booking); payment screenshots are deleted after the
   retention period (Settings, 180 days), never while waiting for review; the record stays.
8. **Google Calendar (optional, per expert):** on `/consultations/expert` the expert connects their
   Google Calendar (free/busy, and events in calendars they own: `calendar.events.owned`, the scope the
   Google consent screen declares for verification; connections made earlier with `calendar.events`
   keep working). Their busy times disappear from the open times; a
   booked call is added to their calendar with its **own Google Meet link** and the student invited;
   moving or cancelling updates or removes the event. If Google fails or the connection stops,
   times still show, the expert is emailed to reconnect, and calls use their fixed link (booking is
   refused if they have neither). Setup: DEPLOY.md step 6.
9. **Privacy:** bookings are in the data export; experts see the student's name and note, never their
   email or payment details. Closing an account cancels its paid and pending calls (the other side
   told; refunds in Admin → Consultations) and unlists an expert; anonymisation deletes the
   screenshot and clears the reference and note (time, price and status stay for accounting). A
   speaker profile with bookings can't be deleted, only unlisted.
10. **Session types (optional, per expert):** besides the plain 30/60-minute prices, an expert can
    have up to 6 named session types, each with an English and Arabic name and description, a
    length (15, 30, 45, 60, 90 or 120 minutes) and a price. Two kinds:
    - **Book and pay on the site** (EGP only): works like any call (pick a time, pay, review, book);
      the booking keeps the type's name and price even if the type changes or is removed later.
    - **Request, then invoice** (EGP or USD), e.g. company consultations: no payment and no time on
      the site. A signed-in visitor with a confirmed email sends the company name, an optional phone
      and what they need (20 to 2,000 characters); FINANCE admins get a notification.
      **Admin → Consultations → Requests** (FINANCE) lists them (new first) with the requester's
      name and email; the team contacts them, sends the invoice by hand, and marks the request
      **Contacted** or **Closed**. At most 3 new requests per account; 5 a minute.
    An expert with session types and no plain price is still listed. Requests are in the data export
    and deleted on anonymisation. A speaker profile with requests can't be deleted, only unlisted. A
    settings save without session types (an older page) keeps the saved ones.

**Pages:** **Consultations** in the top menu (`/consultations`); `/consultations/<expert>` (session,
time, then price, promo code and payment); **My consultations** in the account menu (`/consultations/bookings` and each
booking: review status, rejection reason, book a time, the link and calendar buttons, change time);
`/consultations/expert` (the expert's paid and booked calls, listing switch, Google Calendar, hours,
link, prices and promo codes, or the request form for speakers who aren't experts yet; a card on
`/speaker` and `/consultations` for experts and for speakers who may ask); **Admin → Consultations** (Bookings, Requests and Promo codes for FINANCE;
Experts for SPEAKERS, with each expert's Google status). Admin → Settings has the Orange Cash and e&
money fields.

Not in v1: Paymob checkout, commission and payouts, reviews, expert applications, packages, days off
(a busy Google Calendar covers them for connected experts).

### 9.6 Speaker accounts: invite and link

**Status:** Live (PR #105).

**Who:** SPEAKERS admins. **Business use:** give a speaker who already has a public profile (e.g. from
the archive) a login to teach their course, without making them fill in the speaker application.

- **Admin → Speakers → {speaker} → Sign-in account → Invite or link by email** (email, language of the
  email):
  - **New address:** creates a **speaker** account named after the profile, links it, and sends the
    `speakerInvited` email (choose a password, 7 days; Google sign-in with the same address works too).
  - **Existing account:** linked only once its email is confirmed (anyone can register any address).
    A student becomes a speaker and keeps its applications and enrolments; an admin stays an admin. The
    account gets an in-app notification linking to **/teach**.
  - Refused: a profile that already has an account (unlink first), an account that already has
    another speaker profile, a deleted account.
- Once linked, the account **teaches every course where the profile is on the staff**, in that role
  (section 9.4), under **/teach**: assessments, submissions, grading and whatever else the role opens.
  Add the profile (or the account) to more courses in Admin → Courses → course → Staff.
- The card shows the account's email, its type and **Never signed in** while the invitation is unused.
  **Unlink** (with confirmation): the account stays but stops teaching the profile's courses (the profile
  stays on the course pages); an approved speaker application goes back to "Under review".
- **Admin → Speakers → Invite speaker:** for someone with no profile yet. Fill in the public profile
  (New speaker form), then the profile page opens with the invitation form.
- It does not approve the speaker for **booking speaking slots**: that still goes through the
  application (section 9.1). Every link, unlink, role change and invitation is audited.

---

## 10. Live sessions (admin side)

**Status:** Live.
**Who:** ACADEMIC.

1. Admin → Sessions → **New session** (or open a speaker's draft). Fields: slug, English and Arabic
   title and description (Markdown), speaker (a profile) and optional hosts/guests, text overrides,
   topics, category (hands-on, industry, talk, course recording), start time, duration, language,
   platform (Google Meet or YouTube Live), the **live link**, capacity (empty = unlimited), cover
   (upload), recording link, kind and details.
2. **Publish:** the draft banner lists what's missing (Arabic title, live link) and **Publish** saves
   and publishes in one step. The public list updates within about 2 minutes.
3. **Registrations:** Admin → Sessions → session → Registrations: list and CSV.
4. Changing the time emails registrants (`eventRescheduled`); cancelling emails them
   (`eventCancelled`).
5. After the session, add the **recording link**; it shows on the session page and in the recordings
   library.

Sessions list filters: All / Drafts / Published / Cancelled, with badges for speaker bookings and
podcasts.

---

## 11. The admin panel

`/admin`. Each admin sees only the sections their presets allow and opens
on their first section. The sections:

| Section | Presets | What it does |
|---|---|---|
| Dashboard | ADMISSIONS, ACADEMIC, FINANCE | Funnel (course views → apply clicks → registered → profile completed → submitted → shortlisted → payment submitted → enrolled) and key counts |
| Payments | FINANCE | Review proofs, approve or reject (4.5) |
| Applications | ADMISSIONS | Review, bulk actions, notes, CSV, saved views (4.3) |
| Students | ADMISSIONS | Search and filter students (and speakers who applied to or enrolled in a course, with a Speaker badge); profile, CV, applications, notes; **Edit profile** step by step; **Add student**; **Delete account**; switch to speaker. ACADEMIC also needed for the points box |
| Talents | SUPER | What our students can do, for outsourcing (below) |
| Analytics | ANALYTICS only (not SUPER) | Site analytics and click heatmaps (below) |
| Points & badges | ACADEMIC | Badge catalog and points CSV import (8) |
| Challenges | ACADEMIC | Cohort challenges (every member or one course) and their review queue (8.1) |
| Placement test | ACADEMIC | The placement test's question bank: coverage per domain and level, Excel upload and export (6.1) |
| Courses | ACADEMIC (edit), ADMISSIONS (read) | New course, duplicate, edit, archive/delete; tabs below |
| Reviews | ACADEMIC | Every course's star ratings and testimonials: approve or reject (5.2) |
| Sessions | ACADEMIC | Free live sessions (10) |
| Speakers | SPEAKERS | Profiles (photo, bio, LinkedIn, assigned courses), Applications, Availability and bookings (9) |
| Media | CONTENT | Upload images and set course and session covers, speaker photos, recording and playlist links; no student data |
| Team | SUPER | Admins and their presets ([ADMIN-ROLES.md](ADMIN-ROLES.md)) |
| Team payments | TEAM_PAYMENTS only (not SUPER) | The community team's payment details, encrypted (below) |
| Settings | SUPER | Promotion banner, payment details (with the InstaPay payment link), support email and WhatsApp, live link window (60 min), retention days (180), session points (5), certificate points (50), session team emails, speaker booking limit (2) and cancel window (3 days) |
| Audit | SUPER | Every admin action with who, when and ids (filterable) |

**Course tabs** (Admin → Courses → course): Details (ACADEMIC), Questions (ACADEMIC), Applications
(ADMISSIONS), Sessions (ACADEMIC; add, bulk add, reorder), Assessments (ACADEMIC), Leaderboard
(ACADEMIC), Enrolled students (ADMISSIONS, ACADEMIC; Drive access, learn page access), Enrol by email
(ADMISSIONS), Certificates (ACADEMIC), Announcements (ACADEMIC: message students by application
status, in-app and email, with delivery counts; **Ask for Telegram usernames** (Merged, PR #90) sends a ready-made
message to enrolled students with no Telegram username, opening their profile at Community), Waiting list (ADMISSIONS), Feedback (ACADEMIC), Testimonials (ACADEMIC: the course's ratings and reviews, 5.2), Automation (ACADEMIC; section 11.1).

**Analytics** (Admin → Analytics, the **ANALYTICS** preset only): the academy's own site analytics,
kept in its database. The preset is **exclusive**: SUPER does not include it, and only one account may
have it at a time (Team refuses a second one with `ANALYTICS_TAKEN`). Make a dedicated admin account in
Team with only "Site analytics" ticked. Four tabs, each for the last 24 hours, 7, 30, 90 or 180 days:
- **Overview**: visitors (different browsers), signed-in visitors, visits (a new one after 30 minutes
  away), page views, median time on a page, share of one-page visits; visitors per day; **From visit to
  payment** (visited → courses list → a course page → a paid course page → clicked apply on a paid course
  → reached the payment page → sent a payment → enrolled; distinct people, each step counted on its own);
  most visited pages with clicks and average scroll (each opens its heatmap); where visitors came from
  (referrer host) and utm campaigns; devices; language; countries (Cloudflare's country header); a
  weekday × hour grid in Cairo time.
- **Courses**: per course, page views, visitors, signed-in viewers, time on the page, clicked apply,
  applied, reached the payment page, sent a payment, enrolled; **Who didn't pay** opens People for it.
- **People** (signed-in students only, newest 200): who reached the payment page and has no payment or
  enrolment for that course (the default), who opened paid course pages, or every signed-in visitor;
  with email, page views, last seen and **Pages visited** (their last 300 page views).
- **Heatmaps**: pick a page, language and device: views, clicks, median time, how far down people
  scroll (share of views reaching each 10%), the most clicked links and buttons, a small click map, and
  **Open on the page**, which opens the real page with `#academy-heatmap` and draws the clicks and the
  75/50/25% scroll lines over it (the data comes from the admin API, so nobody else sees it).

**Team payments** (Admin → Team payments, the **TEAM_PAYMENTS** preset only). **Status:** Pending.
The community team's InstaPay, bank and Vodafone Cash details, for paying or reimbursing volunteers.
They used to sit in the internal site's repository; they now live only here.
- **Who:** admins given TEAM_PAYMENTS in Team. The preset is exclusive (SUPER does not include it);
  any number of admins may have it.
- **On the internal team site:** the Board (founders and community directors) of
  internal.mlopsmena.com see a member's details on that member's profile there. The site asks the
  API server to server (`POST /api/internal/team-payments/lookup`, header `x-team-lookup-token` =
  `TEAM_LOOKUP_TOKEN`, over the server's private Docker network; `/api/internal/*` is never public).
  It sends the member's work and personal emails and who is looking; each answer is logged as
  `team_payment.viewed` with `via: internal-site` and the viewer's email. Without the token the
  endpoint answers 404.
- **Stored encrypted:** the API encrypts each detail (AES-256-GCM) with `TEAM_DATA_KEY`, which is
  only in the server's environment, never in the database or a backup of it. The person's email is
  bound into each value, so a value copied to another row doesn't decrypt. If the key is missing the
  page says so and nothing can be saved or shown; if it changes, old details show as unreadable and
  must be entered again.
- **List:** name, work email, which details are on file (never the details), last update; search.
- **Show details:** decrypts one person's details, with Copy buttons. Every opening is written to the
  audit log (`team_payment.viewed`, who and when, never the values). Edit and delete are logged too.
- **Import:** pick the team directory spreadsheet (first sheet, header found by its titles: Name, MLOps
  MENA Email, InstaPay Account, Bank Name, Vodafone Cash) or a CSV. The file is read in the browser;
  people with no detail are skipped, rows with no or a bad email or a repeated email are listed. People
  already on the list are updated by email.

**Short source links**, to share on each channel so the dashboard knows where visitors came from
(apps like Instagram often hide the referrer): `academy.mlopsmena.com/<code>` opens the home page in the
visitor's language with `utm_source`/`utm_medium`, and anything after the code is kept
(`/li/courses/kubernetes` opens that course; `/ig?utm_campaign=ramadan` keeps the campaign). Codes
(`SOURCE_LINKS` in `packages/shared/src/site-analytics.ts`; the Cloudflare Worker lets them through to
the web middleware): `/ig` Instagram, `/fb` Facebook, `/li` LinkedIn, `/yt` YouTube, `/x` X, `/tt`
TikTok, `/gh` GitHub (social); `/tg` Telegram, `/wa` WhatsApp, `/dc` Discord (community); `/nl`
newsletter, `/em` email (email); `/web` mlopsmena.com (website). They show in Overview → Short links
and campaigns.

How it's collected (`packages/shared/src/site-analytics.ts`, `apps/web/src/lib/site-analytics.ts`): one
page view per route with its visible time and deepest scroll, and click positions (thousandths of the
page width, px from the top), sent in batches to `POST /api/analytics/collect`. The browser's random id is
the course funnel's `academy_aid` (localStorage, no cookie); a signed-in visitor's views carry their user
id. Only the path is stored (no query string; ids become `:id`). Never tracked: admin, teach and speaker
screens, event check-in, password reset, email confirmation, unsubscribe. Clicks keep the link or
button text only outside personal pages (the `ANALYTICS_EXCLUDED_ROUTES` list); never field contents or
anything with `@`. Not recorded: bots, signed-in admins, browsers with Do Not Track or Global Privacy
Control, and the heatmap view itself. The payment step (`PAYMENT_PAGE_VIEW` funnel event) is reported
when a signed-in student opens an application whose payment is due. Page views and clicks are deleted
after 180 days (daily retention job).

**Talents** (Admin → Talents, SUPER): analytics about the students, to know what we can staff
on outsourcing projects. It takes the same filters as Students (country, experience, seniority, areas,
employment, education, skill minimums, cloud, weekly hours, topics, search) plus **Who to
include** (everyone with a profile, applied, enrolled, certified); every figure follows the filters, and
**Open these students** opens the same filter in Students for the CSV. Deleted accounts and admins are never
counted. The page shows:

- **Headline counts**: talents; strong in at least one skill (rated 4–5); available for projects (freelancer,
  job seeking, or the "freelancing" goal); 5+ years of experience; certified; rated their skills. No consent
  figures: the profile asks no hiring consent.
- **Who we can staff**: one role for now, **AI engineer (high skill)**: 4+ in Python, LLMs/RAG and AI agents.
  How many students meet all three, how many are available, and by seniority (junior, mid, senior+).
  **Show them** applies the role's skill filter and scrolls down to **Top talents**, which then says
  which role it shows (with **Clear**); the role's card is outlined and its button reads **Shown below**. Roles are a list in `packages/shared/src/talents.ts`;
  add one there when we start selling it.
- **Best skills**: the 16 profile skills ranked by how many students rate themselves 4–5, with experts (5),
  the average and how many rated it, as a share of the students who rated their skills (an optional step); a
  **Few strong** badge under 5% of them. A skill opens
  the filter "this skill 4+".
- **Academy track record**: enrolled, certified, average attendance (Present 1, Partial ½), average graded
  score and points (voided points never count).
- **Distributions**: seniority, total and ML/AI experience, primary and secondary areas, education,
  countries (top 25), employment, industry, weekly hours, cloud platforms, production tools (top 25;
  spellings merged, e.g. "docker" and "Docker"), goals and topics they want to learn.
- **Top talents**: the best 50 matches by talent score (0–100): self-rated skills 45 (the five best
  ratings), ML/AI experience 20, academy record 35 (certificate 15, attendance 10, graded work 10), with
  their best skills, record and an Available badge; each opens the student's page.

Skills, experience and seniority are self-reported; the page says so. It summarises up to 20,000 students
at once and warns when more match. `GET /api/admin/talents` (SUPER, 30 requests a minute).

**Image uploads**: **Upload image** next to course cover, live session cover, speaker photo
fields: JPG, PNG or WebP up to 5 MB, served publicly at `/api/media/<id>` and cached for a year. To take
one down, delete it from storage and purge the URL in Cloudflare.

### 11.1 Course automation rules

**Status:** Merged (PR #95). **Who:** ACADEMIC admins (Admin → Courses → course →
**Automation**) and course staff with **Manage automation rules** (/teach → course → **Automation**).
**Use:** the follow-ups the team used to do by hand, done on time for every student.

A catalog of 31 rules, each **off** until someone switches it on for the course. A rule has a few
settings (days, hours, sessions, a threshold, points) and, for student messages, an optional note from
the team in English and Arabic. **Turn on the recommended set** switches on seven common ones.

**What rules may do:** message a student (in-app, and an email with a "stop reminder emails for this
course" link), alert the course team in-app, award bonus points, issue certificates (only if chosen),
and flag a student under **Needs attention**. **What they never do:** reject, withdraw, remove or delete
a student, change an application or release a seat. A unit test holds the code to this.

| Group | Rule | What it does | Settings |
|---|---|---|---|
| Attendance | Missed sessions in a row ★ | Check-in message to the student, team alert, flag | Sessions (2) |
| Attendance | At risk early | None of the first sessions attended: team alert, flag | First sessions (2) |
| Attendance | Inactive | No attendance, submission, rating or sign-in for a while: next session and what's due | Days (7) |
| Attendance | Full attendance halfway | Every session of the first half attended: bonus points and a message | Points (10) |
| Attendance | Often late | Partial attendance several times: a friendly note | Times (3) |
| Attendance | Behind the study plan | Self-paced courses: a student's own study plan says they are behind by at least N lessons and quizzes: a nudge, at most once a week | Items (3) |
| Assessments | Due soon, not started | Reminder before the due date | Hours (48) |
| Assessments | Deadline missed ★ | Message (late submission allowed or not), team alert | — |
| Assessments | Quiz not passed | Materials to review and attempts left | — |
| Assessments | High score | Bonus points and a message | Score %, points (90, 5) |
| Assessments | Required assessments passed | Congratulations and what's left for the certificate | — |
| Assessments | Waiting to be graded ★ | Labs and assignments ungraded for a while: alert to graders | Days (3) |
| Certificates | Eligible at course end | Alert to review, or issue the certificates automatically | Review / issue |
| Certificates | Almost there | Before the end, one requirement short: tells the student which | Days before end (7) |
| Feedback | Low rating ★ | Alert for each low session rating | Stars or fewer (2) |
| Feedback | Average dropped | Sessions' average below a threshold: weekly alert | Average, minimum ratings (3.5, 5) |
| Feedback | Second rating reminder | One more reminder for an unrated session | Hours after (48) |
| Admissions | Unpaid seat reminders ★ | Two reminders, then a team alert. **The seat is always kept** | First, second (3, 7 days) |
| Admissions | Seats free, people waiting | Daily alert while seats are free and people wait | — |
| Admissions | Application waiting for review | Alert to admissions | Days (5) |
| Admissions | Course filling up | Alert at a share of capacity and when full | Percent (80) |
| Admissions | Payment proof waiting | Alert to FINANCE admins (Admin → Payments) | Hours (48) |
| Operations | Welcome before start ★ | First session in the student's time zone, preparation, Telegram and Google account checks | Days before (3) |
| Operations | No live link ★ | Session soon without a Meet link: alert | Hours before (2) |
| Operations | No materials | Session soon without materials: alert | Hours before (24) |
| Operations | No recording | Past session without a recording link: alert | Hours after (24) |
| Operations | Halfway check-in | Asks students to rate the sessions so far | — |
| Operations | Wrap-up | After the course: thanks, rate the course | — |
| Community | Community links | Telegram and/or Discord invite links | Links |
| Community | Telegram username missing | Asks enrolled students to add it | Days after enrolment (1) |
| Community | Weekly summary | Last week's points and leaderboard place (only to students who earned points) | — |
| Community | Question waiting for an answer ★ | Course Q&A questions nobody answered: alert to staff with Answer questions | Hours (48) |

★ in the recommended set.

**How it runs:** on the jobs tick (in production hourly while the site is in use, and whenever a reminder or retry is due, at least every 4 hours; every 10 minutes locally),
only for Open and Closed courses and Completed ones within 30 days of their end, never while the
course is **paused**. Each rule acts once per occasion (a student and a session, an assessment, a
week…), recorded in the activity log. Team alerts are one notification per rule and run, counting what
it found, to the staff holding the rule's permission (for example Grade for "Waiting to be graded"),
or to admins with the matching preset when the course has none.

**Safety:** **Preview** shows who a rule would act for right now with the settings on screen;
**Pause** stops every rule of the course; student emails respect the course's reminder (or feedback)
opt-out, wait for 08:00 Cairo time between 22:00 and 08:00, and are capped at 3 a day per student
(more still arrive in-app); every rule change is audited and every action is in **Recent activity**. Anonymising
a deleted account unlinks it from the activity log.

### 11.2 Telegram course groups

**Status:** Pending. **Who:** enrolled students (Profile → Community, the learn page) and ACADEMIC
admins (Admin → Courses → course → **Details** → **Telegram group**). **Use:** enrolled students get
into their course's Telegram group without the team adding them by hand, and people who aren't
enrolled don't. Off and invisible until the academy's bot is configured (DEPLOY.md, "Telegram
course groups").

Telegram bots can't add people by username, so the academy uses join-request links and a one-time
account connection:

1. **Admin:** add the academy's bot to the course's group as an admin with the "Invite users" right
   (the bot notices and lists the group), then pick the group under **Telegram group** and save. The
   academy creates a join-request link for the course (named after its slug). Changing or removing the
   group revokes the old link; nobody is removed from any group.
2. **Student, once:** Profile → Community → **Connect Telegram** opens the bot in Telegram
   (`t.me/<bot>?start=…`, a signed link that works for 15 minutes, once); pressing **Start** connects
   the Telegram account to the academy account. The bot answers in the student's language. If their
   profile has no Telegram username yet, the one from Telegram is filled in. **Disconnect** undoes it.
3. **Student, per course:** the learn page shows **Join the course Telegram group** (connect first if
   needed, then the link). Telegram sends the request to the bot, which **approves it at once** when
   the Telegram account is connected to an account enrolled in a course using that group.

**Rules:**
- A request from a Telegram account that isn't connected gets a private message from the bot (English
  and Arabic) with a link to Profile → Community, and waits; it is approved as soon as that person
  connects. A connected account that isn't enrolled is told the group is for enrolled students and
  waits; the hourly job approves it once they are enrolled. Waiting requests are forgotten after 30
  days (Telegram keeps the request; the group's admins can still decide).
- **Requests are never declined, and nobody is ever removed from a group automatically**, including
  after a withdrawal, an account deletion or a disconnect. Removing people stays a manual decision in
  Telegram, by the group's admins.
- **One academy account per Telegram account.** Connecting a Telegram account that is already connected
  to another academy account is refused, with a polite message saying to disconnect it there first
  (it is never moved silently).
- Join requests to groups that belong to no course are left alone. Links the group's own admins made
  keep working as before.
- Admin changes are audited (`course.telegram_group_set`, `course.telegram_group_cleared`), as are a
  student's connect and disconnect (`telegram.linked`, `telegram.unlinked`). Duplicating a course
  doesn't copy its group.
- **Privacy:** the Telegram account id and the connection date are in the data export; deleting the
  account disconnects it at once and forgets its waiting join requests.

**Payment alerts on Telegram** (Pending): admins with FINANCE or SUPER who connected their Telegram
account (Profile → Community → **Connect Telegram**, as above) get a private message from the bot,
in their language, with a link to the admin page, when:
- a student sends a transfer proof for a paid course (course, amount, wallet),
- XPay confirms an online card payment (course, amount),
- XPay took a card payment the application could not accept (needs a refund),
- a student pays for a consultation (expert, length, amount paid after the code, wallet).

The alert never has the student's name, phone, email or transfer details: those stay in the admin.
Best effort: a failed alert never fails or slows the payment. Off while the bot isn't configured.

---

## 12. Emails and notifications

Sent from `MLOps MENA Academy <academy@mlopsmena.com>`, in the recipient's language, over the free tiers of
three providers: **critical** mail (verifyEmail, resetPassword, securityNotice, accountCreated, accountDeleted,
speakerInvited) through Resend, everything else through Brevo, with Mailjet as an extra fallback (OPERATIONS.md,
"Email providers"). Critical mail is never dropped when quotas run out; normal mail waits for the next day.
**Transactional** mail always goes before **bulk** mail. Staging never emails real people (section 14).

| Email | When | Lane |
|---|---|---|
| verifyEmail | Registration, resend | Transactional |
| resetPassword | Forgot password | Transactional |
| accountCreated | Team created your account (student or admin); set-password link, 7 days | Transactional |
| speakerInvited | Team created a speaker account linked to your speaker profile; set-password link, 7 days | Transactional |
| securityNotice | Password changed | Transactional |
| accountDeleted | Account deleted (by you or the team) | Transactional |
| applicationStatus | Application received and every status change | Transactional |
| courseAdded | Enrolled by email | Transactional |
| courseInvite | Invited by email (no verified account yet) | Transactional |
| sessionReminder | 24 h and 1 h before each course session | Bulk |
| eventRegistered | Registered for a live session (once per person and session) | Transactional |
| eventReminder | 24 h and 1 h before a live session | Bulk |
| eventRescheduled / eventCancelled | Live session time changed / cancelled | Bulk |
| announcement | Team or speaker announcement | Bulk |
| assessmentPublished | First publish of an assessment (through the outbox) | Bulk |
| feedbackPrompt | 30 min–72 h after each course session, once per student; combined with the course rating at the last session | Bulk |
| assessmentDue | 24 h before due, not yet submitted | Bulk |
| assessmentGraded | Work graded | Bulk |
| badgeAwarded | Badge awarded (also when a challenge entry is approved) | Bulk |
| certificateIssued | Certificate issued | Bulk |
| eventCertificateIssued | Event certificate issued (English only) | Bulk |
| eventProjectGraded | Event final project graded or changes requested | Transactional |
| waitlistJoined / waitlistOpen | Joined the waiting list / the course opened | Bulk |
| waitlistOpenGuest | Course opened, guest entry without an account (#62) | Bulk |
| speakerReviewed | Speaker application approved or rejected | Transactional |
| speakerBookingConfirmed | Speaker booked a slot | Transactional |
| speakerBookingTeam | Booking or cancellation, to each session team address | Bulk |
| speakerSessionPublished | The team published the speaker's session | Transactional |
| studyPlanReminder | Self-paced study plan: on each study day at the student's reminder time (their time zone), once per plan and day, not more than 3 h late; per-course reminder opt-out | Bulk |
| qaAnswer | A new answer to a course Q&A question you asked or follow (through the outbox); per-course reminder opt-out | Bulk |
| automationMessage | A course automation rule's message (section 11.1); per-course reminder or feedback opt-out, quiet hours, 3 a day | Bulk |
| adminAlert | Drive access to remove, and similar team alerts | Transactional |
| profileReview | Profile untouched for ~6 months | Transactional |

In-app notifications accompany most of these (see 3.7). Students turn off course reminders per course
on the learn page; marketing emails are opt-in. Feedback emails have their own per-course "stop" link
that works without signing in (section 5).

Feedback prompts, assessment publish notices and Q&A answers go through the **durable outbox**: each
email is a database row, sent in the background with retries, so a restart doesn't lose it and the
same email is never sent twice.

---

## 13. Privacy and data

**Status:** Live. Summary of what the privacy policy promises and the code enforces:

- **Telegram and Discord usernames** are shown to the academy team only (never on public pages or
  leaderboards); they are in the data export and removed with the profile on anonymisation.
- **Connected Telegram account** (Pending): the Telegram account id and when it was connected are
  stored on the profile, shown in the data export, and cleared at once when the account is deleted
  (with its waiting join requests); the privacy policy says so.
- **Video positions** (where a student stopped in each recording, for "Continue at 42:10") are seen by
  that student only, never by the team or on any public page; they are in the data export
  ("videoPositions") and deleted on anonymisation, and otherwise kept as long as the account.
- **Reviews** (stars and testimonials) are public only once approved, with the name the student gave and
  their consent each time they save; the stars are in the data export with the words, and the review is
  deleted on anonymisation (taking it out of the course's average).
- **Study plans** (study days, time per day, start date, reminder hour, per self-paced course) are the
  student's own: in the data export, deleted on anonymisation (and with the course or account).
- **Data minimisation:** leaderboards show first name + last initial and only for students who opt in;
  speakers see counts, never recipients; certificates show the name the student gave.
- **Challenge entries** (link, note, review feedback, the public-name choice) are personal data: only
  the student, the academic team and the course's staff with Manage assessments or Grade see them
  (staff see the name, the email only when there is no name). The public challenges page shows counts
  and, only for finishers who ticked "Show my name", first name + last initial; it is never cached,
  so unticking or deleting the account takes effect at once. Entries are in the data export and are
  **deleted on anonymisation** with the points and badges they earned (finisher counts never include
  deleted accounts).
- **Event share images** ("I attended …", 2 → Share image) are public only through their random link,
  `noindex`; the attendee deletes them any time, and they are deleted when the account is deleted.
- **Private files** (CVs, payment screenshots, assessment PDFs, certificate PDFs) are in a private
  bucket under random names, opened only through 5-minute links; views are audited.
- **Retention:** CVs, payment screenshots and assessment files are deleted after 180 days (Settings);
  unused invites after 180 days; deleted accounts anonymised after 30 days; daily database backups kept
  30 days (data from a deleted account can survive in them that long).
- **Rights:** download your data, delete your account (3.6); admins can turn consents off, never on.
- **Visitor analytics** (production only): **Umami Cloud** (EU, cookieless, no consent needed) counts
  page views (path only, no query string) and four events: course card click, catalog filters used
  (fixed options, never free text), Apply/Enrol click, lesson video started (YouTube id). It does not
  run on admin, teach, speaker, sign-in, password, profile, dashboard, onboarding, apply/notify, expert
  pages with the booking forms and bookings, event check-in, event share images, certificates, contact,
  unsubscribe, waitlist or quiz pages (`ANALYTICS_EXCLUDED_ROUTES` in `packages/shared/src/analytics.ts`).
  No name, email or user id is sent. Retention: 6 months. **Microsoft Clarity** (heatmaps, anonymised
  recordings, typed text masked) runs on the same pages, with **no cookie banner**: no consent signal is
  sent, so Clarity sets no cookies for visitors from the EEA, UK and Switzerland and its usual cookies
  elsewhere; it is skipped when Do Not Track or GPC is on, and stopped with the page masked on a
  client-side move to an excluded page. Retention 30 days. The Privacy Policy names Clarity (en/ar/fr),
  as Clarity's terms require; nothing else on the site mentions it. Heatmaps also come from the
  first-party **Site analytics** below.
- **Site analytics** (first party, Admin → Analytics, one account only): page views, time, scroll and
  click positions in our own database, linked to the account when signed in; no cookie; not on staff
  screens or secret links; click text dropped on personal pages; Do Not Track / GPC respected; in "download my
  data" (`pagesViewed`), deleted at once with the account, and otherwise after 180 days (section 11). The Privacy Policy's Visitor analytics section says so (en/ar).
- **Logs** contain no personal data (route patterns, not URLs); error reports strip user data.
- **Audit log** records every admin action with ids only.
- **Course Q&A** (5.1): questions and answers are visible to the course's students and staff only,
  with students' first name and last initial, never an email. They are in the data export (with
  votes and follows). On anonymisation the posts stay as "Former student" (other students' threads
  depend on them) and votes and follows are deleted.
- **Private course lists** (`Course.visibleToEmails`) hold email addresses: admin-only, never in a
  public answer; deleting an account doesn't remove its address from a course's list (an admin edits
  the list).
- Egypt's PDPL (Law 151/2020) governs incidents: 72 hours to notify (see OPERATIONS.md).

---

## 14. Staging vs production

| | Production | Staging |
|---|---|---|
| URL | academy.mlopsmena.com | academy-staging.mlopsmena.com |
| Who uses it | Students, speakers, the team | The team and testers, before each release |
| Data | Real | Separate database and storage; test data only |
| Email | Real recipients | Everyone not on the allowlist is redirected to one team inbox, with the original recipient in the subject |
| Search engines | Indexed | `noindex`, `robots.txt` disallows everything |
| Scheduled jobs | When due (reminders, prompts, email retries), hourly while the site is in use, at least every 4 hours (retention, points, anonymisation) | None by default; run by hand when testing |
| Search engines | Indexed; SEO-tool crawlers (Semrush, Ahrefs, ibou and similar) are disallowed in `robots.txt` | `noindex`, `robots.txt` disallows everything |
| Scheduled jobs | Hourly (reminders, retention, points, anonymisation) | None by default; run by hand when testing |
| Version now | `v2026.10.24-1` (PRs up to #85) | `v2026.10.26-1` (PRs up to #88) |

New features always reach staging first. Test on staging, then promote the same tag to production.

---

## Changelog

One entry per pull request in the academy repository. Newest first.

| PR | Change | Status |
|---|---|---|
| — | **Course page header reorganized + intro video** ([2.1](#21-course-catalog-and-course-pages)): the header is two columns: the course's words, instructors (photo + name, linked to their profile) and facts on one side; on the other the course's **intro video** (new Admin field **Intro video**, a YouTube link) or, without one, the course banner, larger, with the names never over a face. The cover image is no longer the header background (it shows in the banner). Course cards: no names on the thumbnail; under it each instructor's photo and name, linking to their speaker profile. Public course detail gains `introVideoUrl`; `cardInstructors` gains `slug`. Migration `20270102100000_course_intro_video` (`Course.introVideoUrl`). Text in en/ar/fr | Pending |
| #220 | **Video parts** ([Self-paced courses](#self-paced-courses-free-or-paid)): a self-paced video lesson can play only part of its video (start and end times in Admin → Sessions), to split a long recording into ~20-30 min lessons; tracking and the 95% rule count from the part's start. Migration `20270102090000_lesson_video_clip` adds `CourseSession.videoStartSec` and `videoEndSec` (en/ar/fr) | Pending |
| #220 | **Study weeks** ([Self-paced courses](#self-paced-courses-free-or-paid)): each outline module can have a suggested study week, shown as "Week 2 · Module 3" on the course syllabus and learn page. Stored in the outline JSON, no migration | Pending |
| #219 | **Talents** ([11](#11-the-admin-panel)): **Show them** in Who we can staff now scrolls to Top talents and says which role is shown, with Clear. It used to apply the filter with no visible change. No migration (en/ar/fr) | Pending |
| #198 | **Quiz games** ([8.2](#82-quiz-games)): a speed round, a daily challenge and Kahoot-style live games built from the questions of quizzes marked **Use in games** (single choice and true/false; not certificate quizzes). Server-timed answers, streaks, boards, up to 20 course points a day from solo games and points for live game players (new ledger reason `GAME`). Teaching → **Games** tab hosts a live game with a 6-digit PIN; students join at `/play`; live screens update over server-sent events. Live game extras: teams (2–4, average score), quick polls and word clouds, multiple-select questions, and a "most missed questions" report. Glass look with animation and the community stickers. Migrations `20270101090000_quiz_games` (tables `GameRound`, `LiveGame`, `LiveGamePlayer`, `LiveGameAnswer`; `Assessment.useInGames`; `PointsReason` gains `GAME`) `20270101100000_live_game_extras` (`LiveGame.teams/pollId`, `LiveGamePlayer.team`, `LiveGameAnswer.optionIds`, tables `LivePoll`, `LivePollAnswer`) `20270101110000_share_cards` (table `ShareCard`) `20270101120000_review_cards` (table `ReviewDone`) `20270101130000_friday_cup` (`GameMode` and `ShareKind` gain `CUP`) `20270101140000_academy_board` (`Profile.showOnAcademyBoard`) `20270101150000_public_profiles` (table `PublicProfile`) and `20270101160000_badge_images` (`Badge.imageUrl`; built-in badges get Gemini-made pictures that float and shine, editable in Admin → Points & badges). Friday Cup: a weekly round with the same questions for everyone and +15/+10/+5 points for the top three. Academy leaderboard ([8.5](#85-academy-leaderboard)): `/leaderboard`, points from all courses this month or all time, its own opt-in, admin on/off switch. Student public pages ([8.6](#86-student-public-pages)): `/u/{handle}` with photo, headline, bio, links, certificates, badges and points, off by default, admin take-down. Review cards ([8.4](#84-review-cards)): Profile → Review lists the questions missed in quizzes and games by topic, with Got it; game data added to the personal data export. Share on LinkedIn ([8.3](#83-share-a-result-on-linkedin)): passed quizzes and game results get a public page with a LinkedIn picture, a copied caption and Stop sharing (en/ar/fr) | Pending |
| — | **Student count on the course card banner** ([2.1](#21-course-catalog-and-course-pages)): the number of enrolled students moves from the small grey facts row to a white pill on the card's banner ("78 students", read out as "78 students enrolled"), so visitors see it at a glance; seats left stay in the facts row. Same rules as before: hidden while nobody is enrolled, and per course via Admin → Courses → {course} → **Show enrolled count publicly**. Text in en/ar/fr. No migration | Pending |
| #218 | **Course cover as the course page background** ([2.1](#21-course-catalog-and-course-pages)): the cover image set in Admin is now also the background of the course page header (faded on the title side; flipped for Arabic). Admin hint updated. No migration (en/ar/fr) | Pending |
| #217 | **Course cards redesigned** ([2.1](#21-course-catalog-and-course-pages)): a coloured banner with the status, the price and the instructors' names, showing the course's cover image, or else the instructors' speaker photos side by side (up to four), or else the course colour and a topic icon; facts as plain text with icons; three cards per row on `/courses`. Public course summary gains `cardInstructors` (name, Arabic name, photo). The course page no longer shows "You pay after you apply, by InstaPay or Vodafone Cash. See the Refund & Cancellation Policy." No migration (en/ar/fr) | Pending |
| #215 | **No self-withdraw on paid courses** ([4.2](#42-application-statuses)): the Withdraw section is gone from paid course applications and `POST /api/me/applications/:id/withdraw` answers `409 PAID_NO_WITHDRAW`; the refund policy now says to write to the team. Admins can still withdraw. No migration (en/ar/fr) | Pending |
| #215 | **Move a waiting list to another course** ([4.8](#48-waiting-list-notify-me)): Admin → course → Waiting list → **Move this list to another course** (admins only). New `POST /api/admin/courses/:id/waitlist/move`. No migration (en/ar/fr) | Pending |
| #213 | **No payments on Coming soon or Closed courses; tappable InstaPay link** ([4.5](#45-payments-paid-courses)): accepted applicants of a course that is not Open no longer see the payment box and the API refuses their transfer proof, coupon or online checkout (`409 PAYMENTS_PAUSED`; `paymentsPaused` on the payment instructions). An InstaPay handle that is a payment link shows as a link instead of Copy. No migration (en/ar/fr) | Pending |
| #209 | **Speakers ask to offer consultations and run them themselves** ([9.5](#95-consultations-paid-11-calls)): a speaker asks from `/consultations/expert` (card on `/speaker`); SPEAKERS admins approve or deny with a reason in Admin → Consultations → Experts (in-app notices only, no emails). Approved experts show or hide themselves on `/consultations` and make their own promo codes (their calls only, up to 20); admins see which codes the expert made. New `GET/POST /api/consultations/expert/application`, `PUT /api/consultations/expert/listing`, `GET/POST/PUT/DELETE /api/consultations/expert/coupons`, `POST /api/admin/consultations/experts/:instructorId/decision`. Migration `20261230090000_consultant_applications` (status, request and decision columns on `ConsultantProfile`, existing experts approved; `createdByExpert` on `ConsultationCoupon`) (en/ar/fr) | Pending |
| #210 | **Payment alerts on Telegram and new-booking emails to experts** ([11.2](#112-telegram-course-groups), [9.5](#95-consultations-paid-11-calls)): FINANCE and SUPER admins who connected Telegram get a bot message for every course transfer proof, confirmed card payment, card payment needing a refund and consultation payment (course or expert, amount, link; no student details). The expert now gets the `consultationNewBooking` email and an in-app notification as soon as someone books and pays, not only after approval. No migration (en/ar/fr) | Pending |
| #205 | **Free sample lessons** ([2.1](#21-course-catalog-and-course-pages)): a lesson marked **Free sample lesson** in Admin → Courses → Sessions (YouTube or reading only) shows under **Try a free lesson** on the course page and opens for anyone at `/courses/<slug>/lessons/<order>`, ending with a call to enrol. New public `GET /api/courses/:slug/lessons/:order/preview`. Migration `20261229090000_free_preview_lessons` (`CourseSession.freePreview`, default false) (en/ar/fr) | Pending |
| #205 | **What to learn next** ([7.2](#72-what-to-learn-next)): under My certificates on the dashboard, up to three courses to take after the latest course certificate (the next one in its learning path, then courses with the same topics at the same level or above), plus a link to the personal roadmap. Rules in `packages/shared/src/whats-next.ts`. No migration (en/ar/fr) | Pending |
| #205 | **Learning streak** ([8.7](#87-learning-streak)): a dashboard card with the days in a row the student learned (a lesson, quiz, assignment, live session or game, in Cairo days), the last 7 days, and one free freeze a week that covers a missed day. Badges at 7, 30 and 100 days. New `GET /api/me/streak`. Migration `20261228090000_learning_streak` (inserts the three badges only; the streak is worked out from existing records) (en/ar/fr) | Pending |
| #208 | **InstaPay link and QR code** ([4.5](#45-payments-paid-courses), [9.5](#95-consultations-paid-11-calls)): new Admin → Settings → Payment details field **InstaPay payment link** (SUPER; only https links on `ipn.eg` / `instapay.eg`). When set, the course payment step and the consultation payment step show **Open in InstaPay** and a QR code generated from the link by the API (`instapayLink`, `instapayQr` on the payment instructions; `link`, `qr` on consultation InstaPay methods). No migration (stored as a new Setting key) (en/ar/fr) | Pending |
| #204 | **Book a consultation on speaker pages** ([2.4](#24-speakers)): a speaker who is listed on /consultations gets a **Book a consultation** box right under their bio on `/speakers/<slug>`, opening their consultations page. `GET /api/speakers/:slug` returns `consultations: boolean`. No migration (en/ar/fr) | Pending |
| #203 | **Team payments on the internal site** ([11](#11-the-admin-panel)): new server-to-server `POST /api/internal/team-payments/lookup` (new optional env `TEAM_LOOKUP_TOKEN`; off without it) so the internal site's Board sees a member's payment details on their profile; each lookup is in the audit log with who looked. No migration | Pending |
| #201 | **No crash after a deploy** ([2](#2-public-site)): a tab opened before a deploy that opened another page (e.g. Live → Recordings) showed "Application error: a client-side exception"; the page now reloads once by itself and shows the new version. Other browser-side page crashes show a "This page didn't load" message with a reload button (en/ar/fr). No migration | Pending |
| #199 | **Microsoft Clarity back, without a banner** ([13](#13-privacy-and-data)): Clarity heatmaps and recordings run again on public pages, with no cookie banner and no footer link. EEA/UK/Swiss visitors get Clarity's cookieless mode; Do Not Track/GPC visitors are not recorded. Privacy Policy (en/ar/fr) names Clarity again. CSP allows `*.clarity.ms` and `c.bing.com`; `NEXT_PUBLIC_CLARITY_ID` build argument is back. No migration | Pending |
| #200 | **Quizzes harder to screenshot or share** ([6](#6-assessments-quizzes-labs-assignments)): questions hide when the page loses focus or a screenshot key is pressed (Continue to show them again); a name-and-email watermark on every question; no selecting, copying, right-click or printing; a running **Time spent** clock on every quiz; left-page, copy and screenshot-key counts per attempt in the gradebook and the data export. New **Seconds per question** setting: one question at a time, no going back, timed and enforced on the server (`POST /api/learn/:slug/assessments/:id/answer`). Shuffle is on by default for new quizzes. New `POST /api/learn/:slug/assessments/:id/integrity`. Migration `20261231090000_quiz_screenshot_protection` (`Assessment.secondsPerQuestion`; `Submission` question position and signal counters, all additive) (en/ar/fr) | Pending |
| #193 | **One transfer, one purchase** ([4.5](#45-payments-paid-courses)): a course payment whose screenshot or reference was already used for a consultation payment is now flagged as a duplicate in Admin → Payments, and its page lists those calls (consultations already checked course payments the other way). No migration (en/ar/fr) | Pending |
| #191 | **Home page speakers: 7 and See more** ([2.4](#24-speakers)): the home page shows the first 7 speakers by Order on the home page, then a **See more speakers** tile ("+N") that opens /speakers. No migration | Pending |
| #192 | **Google Calendar app verification** ([9.5](#95-consultations-paid-11-calls), [13](#13-privacy-and-data)): experts connect with the narrower `calendar.events.owned` scope instead of `calendar.events` (earlier connections still accepted), and the Privacy Policy (en/ar/fr) gets a **Google Calendar for consultation experts** section: what is accessed, why, storage, no sharing/ads/AI training, how to disconnect, and Google's Limited Use statement. Needed for Google's OAuth verification, which removes the "Google hasn't verified this app" screen. No migration | Pending |
| #190 | **Expert settings save** ([9.5](#95-consultations-paid-11-calls)): Save on /consultations/expert answered "Not found" (wrong API path); experts can now save their sessions, prices, hours and meeting link. No migration | Pending |
| #188 | **Consultations booking journey and promo codes** ([9.5](#95-consultations-paid-11-calls)): `/consultations` shows one card per expert (experience, education, what they can help with, session names, **Book a call**) with no prices, in the order set in Admin → Consultations → Experts (filled: Aya, Sameh, Hossam, Omar Salah, Radwa, Basem, then Mohamed Samy and Ahmed Abdelaal behind **See more experts**). The expert page is a 3-step journey: choose a session, pick a day and time, then see the price, apply a promo code and pay by InstaPay or Vodafone Cash. The picked time is held while the payment is reviewed and booked automatically on approval. New **Admin → Consultations → Promo codes** (FINANCE): codes for one expert or every expert, % or EGP, limits and dates. New `POST /api/consultations/experts/:slug/quote` and `GET/POST/PUT/DELETE /api/admin/consultations/coupons`. Migration `20261225090000_consultation_booking_journey` (table `ConsultationCoupon`; booking columns for the held time and the code; expert order, experience, education and "can help with", filled for the 8 experts from their LinkedIn profiles when blank; session types may last 15 to 120 minutes). The list has a search, filters and redesigned cards (View profile, Book a call); the expert page has a profile header, experience timeline and a booking panel with a progress bar. Motion (off with reduced motion, no text opacity fades): cards rise in and lift on hover, the title words rise, each booking step unrolls and on phones scrolls into view (en/ar/fr) | Pending |
| #189 | **Roadmaps fully in Arabic** ([2.3](#23-roadmaps)): the Arabic roadmap pages show the whole roadmap in Arabic, right to left, instead of the English body: all eight roadmaps translated, with the same phase anchors and resource links (titles of resources stay in English). Translations live in `content/roadmaps/ar/`; a stale one (the CMS changed the English) falls back to English and `pnpm roadmaps:sync` lists it. French still shows the English body. No migration | Pending |
| #184 | **Course builder preset and payments for finance only** ([1](#1-who-can-do-what)): new `COURSE_BUILDER` admin preset (Admin → Courses: Details, Questions, Sessions, Assessments; create, edit, duplicate; quizzes without grading; private-course email list hidden and kept). Admins without FINANCE or SUPER no longer get payment records in an application's detail, nor the pending-payments count on the dashboard; a course builder sees no application or enrolled numbers. Migration: `AdminPermission` gains `COURSE_BUILDER` (additive) (en/ar/fr) | Pending |
| #182 | **Experts list order** ([9.5](#95-consultations-paid-11-calls)): `/consultations` lists experts by their speaker's Order on the home page (1 first), then by name, so senior experts come first. No migration | Pending |
| #178 | **Team payment details** ([11](#11-the-admin-panel)): new **Admin → Team payments** for admins with the new exclusive `TEAM_PAYMENTS` preset (SUPER doesn't get it). The community team's InstaPay, bank and Vodafone Cash details, encrypted with AES-256-GCM (`TEAM_DATA_KEY`, new optional env; page off without it); list without the details, **Show details** logged in the audit log every time, add, edit, delete, and import from the team directory spreadsheet (read in the browser). New routes `GET/POST /api/admin/team-payments`, `GET/PUT/DELETE /api/admin/team-payments/:id`, `POST /api/admin/team-payments/import`. Migration `20261223090000_team_payments` (table `TeamPaymentDetail`, enum value `AdminPermission.TEAM_PAYMENTS`) | Pending |
| #183 | **WhatsApp on the waiting list** ([4.8](#48-waiting-list-notify-me)): **Notify me** asks the student for their WhatsApp number (still needs an account with a confirmed email); Admin → Waiting list and its CSV show it, and the data export includes it. Migration `20261222090000_waitlist_whatsapp` (`CourseInterest.whatsapp`, nullable) | Pending |
| #181 | **Order on the home page** ([2.4](#24-speakers)): a number on each speaker in Admin → Speakers puts the most senior instructors first on the home page and /speakers; the home page now shows 8 speakers (4 per row). Migration `20261221090000_speaker_featured_order` adds `Instructor.featuredOrder` | Pending |
| #180 | **Show on the speakers page** ([2.4](#24-speakers)): a switch on each speaker in Admin → Speakers lists them on /speakers (and gives them a page) before they have a public course or session. Off by default. Migration `20261220110000_speaker_show_on_page` adds `Instructor.showOnSpeakersPage` | Pending |
| #179 | **Microsoft Clarity and the cookie banner removed** ([13](#13-privacy-and-data)): the site no longer loads Clarity, so the "Accept/Decline" banner and the footer's **Cookie settings** link are gone. Heatmaps come from the first-party **Admin → Analytics** (#173); Umami (cookieless) stays. Privacy Policy (en/ar/fr) no longer mentions Clarity and says only essential cookies are used; CSP no longer allows `*.clarity.ms` or `c.bing.com`; the `NEXT_PUBLIC_CLARITY_ID` build argument is gone. No migration | Pending |
| #177 | **Basem Abusaif's consultation hours** ([9.5](#95-consultations-paid-11-calls)): Saturday and Sunday 6-10 PM, Monday to Friday 9-11 PM, Cairo time. Data-only migration `20261220090000_basem_consultation_hours` | Pending |
| #166 | **French: a third site language** (`/fr`). Every page, the admin, teach and speaker areas, and every email (application statuses, reminders, automation messages, certificates, consultations, the Telegram bot) are in French; policies (privacy, terms, refunds, delivery, code of conduct, about, contact) too. The header switcher is now a menu with the three languages (footer and mobile menu list the other two); account, invite and team language pickers offer French. Text written per course, session, speaker or assessment (titles, descriptions, outcomes) has English and Arabic fields only, so French pages show the English version; in-app notifications and team alerts stay English/Arabic. `hreflang`, sitemap and Open Graph (`fr_FR`) include French. Migration: `Locale` enum gains `fr` (additive) | Pending |
| #176 | **Faster applying to free courses** ([3.5](#35-onboarding-and-the-profile), [4.1](#41-applying)): a free course no longer needs the full profile. Every course needs the basics (full name, phone, country, time zone, preferred language, Terms; plus the Google email for Drive recordings); a free course with approval also needs 4 screening facts (job title, experience, main area, ML experience). LinkedIn, GitHub, education, Telegram and Discord are asked once the student is in a course (dashboard card and banner). Profile and onboarding say "Recommended" instead of "Needed for free courses"; Privacy Policy wording on Telegram/Discord updated (en/ar). No migration | Pending |
| #175 | **New Year promotion: site-wide codes, code links and a promotion banner** ([4.5](#45-payments-paid-courses), items 15 and 16; [Promotion banner](#promotion-banner)): FINANCE makes percentage codes that work on every paid course (Admin → Payments → Site-wide codes; a course's own code wins); `?coupon=CODE` on any link fills in and applies the code at payment (kept 14 days in the browser); SUPER sets a bilingual banner above the header with the code, a Copy button, a link and a countdown to its end (Admin → Settings). New routes `GET /api/promo`, `GET/POST/PUT/DELETE /api/admin/coupons`; new setting `promoBanner`. Migration `20261219090000_site_wide_coupons` (`Coupon.courseId` becomes nullable, unique index on site-wide codes) | Pending |
| #174 | **Site animations** ([2. Public site](#2-public-site), Motion): animated home hero (words rise in, drifting logo-colour light, live Data → Train → Deploy → Monitor diagram), a home band of real figures that count up and a moving topic strip, hover lift and sweep on catalog cards, a short pulse on the main calls to action, progress bars that grow in, staggered My roadmap plans, badges that pop in, and scroll reveal of home sections. CSS only, all off under "reduce motion". No migration | Pending |
| #173 | **Site analytics and heatmaps** ([11](#11-the-admin-panel)): new **Admin → Analytics** for one dedicated account (new exclusive `ANALYTICS` preset: SUPER doesn't get it, and Team allows only one holder). First-party tracking of page views, visible time, scroll depth and click positions (no cookie, path only, not on staff screens, Do Not Track respected, 180-day retention); Overview (visitors, visits, time, bounce, daily chart, visit-to-payment funnel, top pages, referrers, utm campaigns, devices, languages, countries, weekday × hour grid), Courses (per-course funnel up to the payment page), People (signed-in students who reached the payment page and didn't pay, paid course viewers, their pages visited) and Heatmaps (scroll reach, most clicked, click map, and the clicks drawn over the real page). Short source links `/ig`, `/fb`, `/li`, `/yt`, `/x`, `/tt`, `/gh`, `/tg`, `/wa`, `/dc`, `/nl`, `/em`, `/web` redirect with utm tags. New funnel step `PAYMENT_PAGE_VIEW`. Privacy Policy updated (en/ar). New routes `POST /api/analytics/collect`, `GET /api/admin/analytics/*`. Migration `20261218100000_site_analytics` (tables `SitePageView`, `SitePageClick`, enum `SiteDevice`, enum values `AdminPermission.ANALYTICS`, `FunnelEvent.PAYMENT_PAGE_VIEW`) | Pending |
| #172 | **Instructors and consultation experts** ([9.5](#95-consultations-paid-11-calls)): a data-only migration adds the speaker profiles of Omar Salah, Basem Abusaif, Radwa Khattab, Dr. Khadija Ahaidous, Ahmed Abdelaal, Fady Atia and Hossam Mohsen (EN/AR title, bio, LinkedIn; existing profiles keep their own text, blanks are filled), and sets up consultations for Sameh Amin, Aya Nasser, Omar Salah, Radwa, Hossam, Basem, Mohamed Samy and Ahmed Abdelaal: one-hour **Career coaching** (paid on the site: Sameh 4,000 EGP; Aya, Omar, Radwa, Hossam 3,000; Basem 2,500; Mohamed Samy, Ahmed 2,000) and **Company consultation** (request then invoice, USD 200/hour) for everyone, no 30-minute calls; weekly hours for Sameh (Sat and Sun 5-8 PM Dubai), Hossam (daily 4-8 PM Cairo), Aya (5-7 PM Cairo, not Tue or Thu) and Omar (Sat and Sun 2-8 PM Toronto). Every expert stays unlisted until an admin adds their meeting link and lists them. Migration `20261218090000_consultation_experts` (data only, safe to re-run) | Pending |
| #171 | **Consultations booking page fixes** ([9.5](#95-consultations-paid-11-calls)): the day list on an expert's booking page scrolls inside the panel instead of stretching the whole page sideways (it did once an expert had more than a week of open days); the transaction reference and request phone labels no longer say "optional" twice. No migration | Pending |
| #170 | **My roadmap** ([6.1](#61-placement-test)): `/my-roadmap` turns the latest placement results into a study plan per domain: what to fix first (misconceptions, then gaps) with links to the open-source roadmap phases that cover it, the phases for the next level, academy courses whose audience fits, and an estimate in weeks from the profile's weekly hours. Rule-based, no AI. New route `GET /api/placement/roadmap`. No migration | Pending |
| #168 | **Lesson files** ([Self-paced courses](#self-paced-courses-free-or-paid)): admins upload slides, PDFs, notebooks or starter code to a lesson (100 MB each, 20 per lesson); only enrolled students can download them, with a short-lived link. Migration `20261217110000_lesson_files` (table `LessonFile`). Also: a reading lesson's English text field is marked required in the form | Pending |
| #169 | **Placement test for students** ([6.1](#61-placement-test)): `/placement` (menu → Take part) lists the domains; a student takes a 12-question adaptive test one question at a time, saying how sure they are of each answer, within 45 minutes. The result shows the level, the score, how it compares with the profile's self-rating, the answers by confidence (sure but wrong = misconceptions), each subtopic's status and a review with explanations. Leaving the page or copying a question is noted on the result. Retake after 30 days. New routes under `/api/placement`. Migration `20261217100000_placement_attempts` (new table `PlacementAttempt`) | Pending |
| #167 | **Reading lessons** ([Self-paced courses](#self-paced-courses-free-or-paid)): a self-paced lesson can be a written text in Markdown instead of a video; students complete it after reading to the end and keeping it open for its reading time, and it counts toward progress and the certificate. Migration `20261216110000_reading_lessons` (nullable `CourseSession.readingEn`/`readingAr`, table `LessonReading`, enum value `LessonCompletionSource.READ`) | Pending |
| #165 | **Placement test: the question bank** ([6.1](#61-placement-test)): new **Admin → Placement test** (ACADEMIC) with questions per domain (Python, ML fundamentals, deep learning, NLP and LLMs, MLOps, Kubernetes) and level (beginner to senior), whether each domain has enough to open to students, Excel/CSV upload (the quiz columns plus domain, level and subtopic; add or replace per domain), export to .xlsx, turn off and delete. The adaptive test, level, subtopic and confidence rules are in `packages/shared/src/placement.ts` with tests; the student pages come next. New routes under `/api/admin/placement`. Migration `20261217090000_placement_questions` (new table `PlacementQuestion`) | Pending |
| #164 | **Hosted videos only for paid courses** ([Self-paced free courses](#self-paced-free-courses)): uploads and hosted links are for paid self-paced courses only; free courses stay on YouTube. No migration | Pending |
| #162 | **Recorded lessons under modules** ([Self-paced courses](#self-paced-courses-free-or-paid)): each lesson can sit under one of the outline's modules; self-paced course pages list each module's lessons and lengths with a course total, and the learn page groups lessons by module. Migration `20261216100000_session_module` (nullable column `CourseSession.module`) | Pending |
| #162 | **Paid self-paced courses** ([Self-paced courses](#self-paced-courses-free-or-paid)): a self-paced (recorded) course can now be paid; students pay first (XPay, transfer, coupons) and keep the course forever. A self-paced course still has no approval step, and now must use YouTube recordings, not a Drive folder. No migration | Pending |
| #100 | **Telegram course groups** ([11.2](#112-telegram-course-groups)): Enrolled students get into their course's Telegram group through the academy's bot: **Connect Telegram** in Profile → Community (a signed 15-minute link to the bot; one academy account per Telegram account, a second one is refused), **Join the course Telegram group** on the learn page, and Admin → Courses → course → Details → **Telegram group** (ACADEMIC) to pick a group the bot administers, which creates a join-request link (named after the slug; the old one revoked on change). The bot approves requests from connected, enrolled students, messages others how to connect, keeps them waiting (hourly job; never declined) and never removes anyone. New `POST /api/telegram/webhook` (secret header), `GET`/`DELETE /api/me/telegram`, `POST /api/me/telegram/link`, `GET /api/learn/:slug/telegram`, `GET`/`PUT /api/admin/courses/:id/telegram`; optional `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`. Data export and account deletion include the connection; privacy policy updated. Migration: nullable columns on Profile and Course, two new tables (all additive) (en/ar) | Pending |
| #136 | **Visitor analytics: Umami + Microsoft Clarity** (production only). Umami Cloud (EU, cookieless): page views by path and events for course card clicks, catalog filters, Apply/Enrol clicks and lesson plays. Clarity (heatmaps, recordings): only after **Accept** in a new bilingual cookie banner, with **Cookie settings** in the footer. Never on admin/teach/speaker, sign-in, profile, dashboard, application/payment, contact/booking or quiz pages; no personal data sent. Privacy Policy gains a **Visitor analytics** section (en/ar); CSP allows `cloud.umami.is`, `gateway.umami.is`, `*.clarity.ms` and `c.bing.com`. No migration | Pending |
| #163 | **Hosted videos for paid self-paced courses** ([Self-paced courses](#self-paced-courses-free-or-paid)): admins upload lesson videos to R2 from the Sessions tab; they play in the academy's own player with the same rules as YouTube lessons. Migration `20261215130000_session_video_key` (one nullable column). Needs the R2 CORS rule and the `STORAGE_ORIGIN` repository variable (DEPLOY.md) | Pending |
| #159 | **Video questions in self-paced lessons** ([Self-paced courses](#self-paced-courses-free-or-paid)): questions at set times pause the video and appear under it; a right answer continues, a wrong one sends the student back to rewatch (the server checks both: an answer needs the video really played up to the question, and a retry the time to rewatch at 2x); a lesson completes only when watched and every question is answered. Admins upload them from Excel/CSV in the Sessions tab. Migration `20261215110000_lesson_checkpoints` (two new tables). Also **integrity signals** (left the page during the video or a question, tried to copy a question), counted per student in the Enrolled tab; migration `20261215120000_integrity_events` | Pending |
| #161 | **Consultation session types and company requests** ([9.5](#95-consultations-paid-11-calls)): experts can have named session types (EN/AR name and description, 30 or 60 minutes, price). "Book and pay" types (EGP) are paid and booked like any call and the booking keeps the type's name; "Request, then invoice" types (EGP or USD, e.g. company consultations) let a signed-in visitor send a request (company, phone, need) with no payment, listed for FINANCE in the new **Admin → Consultations → Requests** tab to contact and invoice by hand. An expert with only session types is listed. New `POST /api/consultations/experts/:slug/requests`, `GET /api/admin/consultations/requests`, `POST /api/admin/consultations/requests/:id/status`; requests are in the data export and anonymisation. Migration `20261215100000_consultation_offerings` (tables `ConsultationOffering`, `ConsultationRequest`; three nullable columns on `ConsultationBooking`) | Pending |
| #160 | **Course coupons** ([4.5](#45-payments-paid-courses), items 11 to 14): per-course discount codes (percent or fixed amount, maximum uses, start and end dates, on/off) managed by FINANCE in a new course tab; students enter a code at the payment step and the amount due drops for transfers and XPay alike; FINANCE can now open Courses (read-only) to reach the tab. New routes `POST/DELETE /api/me/applications/:id/coupon`, `GET/POST/PUT/DELETE /api/admin/courses/:id/coupons`. Migration `20261215090000_course_coupons` (new tables `Coupon`, `CouponRedemption`) | Pending |
| #157 | **Course pages and catalog: UI fixes** ([2.1](#21-course-catalog-and-course-pages), [2.10](#210-chat-assistant)): no "No students enrolled yet" on a course with no enrolments; course cards name the instructors; catalog filters apply on change; paid courses without screening say "Enrolled as soon as your payment is confirmed" instead of "Instant enrolment", and the payment note no longer says "after you're accepted"; the chat launcher no longer covers the Apply bar on phones; the footer uses two columns on phones; two Google Slides links in the MLOps Engineer learning path that returned 404 are removed until replaced. No migration | Pending |
| #158 | **Self-paced lessons count only what was really watched** ([Self-paced courses](#self-paced-courses-free-or-paid)): a lesson completes by itself at 95% of its video really played (seeks don't count, at most 2x); **Mark as complete** is gone; seeking past the furthest point watched is sent back and the video pauses when the student leaves the page, until the lesson is completed; under the video, the percent watched. Earlier completions stay. Migration `20261214150000_lesson_watched_ranges` (three columns on `LessonWatch`) | Pending |
| #188 | **Pay online with XPay** ([4.5](#45-payments-paid-courses)): paid-course students can pay by card (Visa, Mastercard, Meeza), Fawry or Apple Pay on XPay's hosted page and are enrolled automatically once XPay confirms it (signed webhook at `/api/webhooks/xpay`, or the student's return, always read back from XPay); InstaPay and Vodafone Cash stay. New state-machine event `CONFIRM_CARD_PAYMENT`, new settings `XPAY_SECRET_KEY`, `XPAY_WEBHOOK_SECRET`, `XPAY_PAYMENT_METHODS` (off until set). Migration `20261213090000_xpay_card_checkout` (new table `CardCheckout`) | Pending |
| #153 | **Chat assistant** ([2.10](#210-chat-assistant)): the AgentSpace chat widget on every page, in the page's language, with the same agent as mlopsmena.com; CSP allows `agentspace.pro` for scripts and connections. No migration | Pending |
| #151 | **Admin fixes for community events**: attendees and session registrations made with a team (admin) account show a "Team account" badge instead of a link to Admin → Students (which lists students and speakers only, so the link said "Student not found"); Back on an event's Certificates and Final projects pages goes to the event in Admin → Live sessions (it pointed to a page that doesn't exist), and `/admin/events` and `/admin/events/<id>` forward there. |
| #150 | **Light sign-up** (3.1, 3.5, 4.1): sign-up asks only for the full name, email, password (or Google) and the Terms checkbox (stamps `acceptedTermsAt`); student/speaker choice kept. Nobody is forced through onboarding: after sign-up or Google sign-in they go to the `returnTo` (e.g. an event check-in) or their home. Every profile step saves with empty fields (filled-in fields are checked as before) and every onboarding step can be skipped; the dashboard and profile show a "Complete your profile" card with the completeness %, hidden for the session on request. Applying decides what is needed: a free course the full profile as before (LinkedIn, GitHub, Telegram, Discord included), a paid course only name, phone, country, time zone, preferred language and Terms (plus the Google email for Drive courses); the Apply page lists the missing items with links to fill them and come back, and the API refuses with `PROFILE_INCOMPLETE` and the `missing` list. Admin edits accept empty fields too. Students with a complete profile are unaffected. No migration | Pending |
| #149 | **Events section and QR check-in** ([2.9](#29-community-events-events-section-qr-check-in)): `/events` with Offline and Online tabs and past events, event pages with "You attended", the venue QR check-in (`/events/<slug>/check-in?code=…`, sign-up/sign-in come straight back, short form with optional photo and tracks), the admin Community event fields on the session form, Check-in QR (generate, rotate, close, print) and Attendees (CSV, add by email, edit, remove). Community events leave `/sessions` and its recordings library. An offline community event can be published without a live link. Attendance is in the data export and anonymisation. No migration (uses the foundation tables) | Pending |
| #148 | **Event certificates and final projects** (`apps/api/src/event-certificates`, `/admin/events/{id}/certificates`, `/admin/events/{id}/projects`, `EventProjectPanel` on the event page): Certificate of Attendance (Send now to all, selected or one) and Certificate of Completion (passing graded project) for community events, revoke and re-issue, CSV, the same PDF designs (English only), ID space, verification page, LinkedIn link and My certificates as course certificates; new emails `eventCertificateIssued` (English) and `eventProjectGraded`. Final project: brief, rubric, deadline and data file for attendees only, submission (repository, demo, extra link, notes) until graded, closed after the deadline unless changes are requested; grading with the rubric. Account export and anonymisation cover both. No migration | Pending |
| #147 | **Events: share image (I attended …)**: attendees of a community event get a panel on the event page that draws an "I attended <event> with MLOps MENA" image in the browser (`classic` template: photo or logo in a ring of the logo colours, name, headline, date, venue, partner), downloads it square (1080×1080) or landscape (1200×627), and shares it on LinkedIn from their own account through a public page `/events/share/<id>` whose preview is the image. New module `apps/api/src/event-share` (PNG upload ≤ 2 MB, exactly 1200×627; random 22-character ids; 404 once deleted). Cards are in the data export and deleted with the account. robots.txt allows `/api/event-share/cards/` for LinkedIn's crawler. No migration (uses `EventShareCard` from #146) | Pending |
| #144 | **Worker forwards to the VPS only; Cloudflare Containers removed** (`deploy/cloudflare/`): the origin (`ORIGIN_URL`, the VPS) is the only backend and the `ACADEMY_BACKEND` switch is gone (a leftover `containers` value fails the deploy). `wrangler.jsonc` drops the containers, the Durable Object bindings and the cron trigger, and a `v2` migration deletes the `ApiContainer` and `WebContainer` classes; `@cloudflare/containers`, the container code and the Worker's jobs cron are removed (the API on the VPS runs its own jobs). The release deploys only the Worker (no images), always requires `ORIGIN_SHARED_SECRET`, and uploads only the Worker's own secrets. Redirects, early answers, the edge cache, robots and admin-edit revalidation behave exactly as in origin mode. The Worker now needs nothing from Workers Paid. Rollback to the containers is no longer possible. No user-facing change, no migration | Pending |
| #188 | **VPS settings: optional values commented out** (`deploy/vps/env.example`): optional settings (seed admin, bot token, Drive service account, Sentry, Brevo, Mailjet) are commented out instead of left empty, because the API refuses to start on an empty value that has a format; found on the first VPS start. No production change, no user-facing change, no migration | Pending |
| #142 | **VPS database on Postgres 18** (`deploy/vps/compose.yml`): the VPS Postgres moves from 16 to 18, the same major version as Neon, so the cutover copy can be restored (a dump can't go to an older version); the volume is mounted at `/var/lib/postgresql` as Postgres 18 requires. The VPS database was empty, so nothing is migrated. No production change, no user-facing change, no migration | Pending |
| #141 | **VPS secrets from GitHub** (`deploy/vps/`): a manual **Copy secrets to the VPS** workflow, approved like a deploy, copies the production secrets from the GitHub `production` environment into the VPS `.env` over the restricted deploy key (stdin only, a fixed list of names, never `DATABASE_URL` or any switch, never printed), and can also copy the Neon database into the VPS Postgres for the test copy and the cutover (`bin/neon-copy`, Neon only read). No production change, no user-facing change, no migration | Pending |
| #140 | **Worker origin mode for the VPS** (`deploy/cloudflare/`, in progress): with the variable `ACADEMY_BACKEND=origin` the Worker sends every request that went to the containers to the VPS (`ORIGIN_URL`, default `https://academy-origin.mlopsmena.com`) with the same method, path, query and body, plus the shared secret (`X-Origin-Auth`, Worker secret `ORIGIN_SHARED_SECRET`) and the visitor's IP (`X-Academy-Client-IP`); copies of either header from the visitor are dropped. Redirects, early answers, the edge cache, robots and admin-edit revalidation (now of the VPS web app, then the edge purge) work the same; the jobs cron does nothing in origin mode (the API on the VPS runs its own). If the VPS can't answer, visitors get a 503 page in English and Arabic (JSON for `/api`). Origin mode needs no Container, Durable Object, email binding or cron. Containers stay the default, and rollback is the variable back to `containers`. No production change until the variable is switched, no migration | Pending |
| #139 | **Release to the VPS** (in progress): **Release to production** gets a `target` input; `vps` builds the api and web images (linux/amd64, same public build values as the Cloudflare release, layer cache in GHCR) and pushes them to GHCR tagged with the release tag and commit SHA, then, after a `production` approver, deploys them on the VPS over SSH with a restricted key (forced command, pinned host key, secrets only in the `production` environment). The default stays `cloudflare`, so production is unchanged until the cutover. No user-facing change, no migration | Pending |
| #137 | **VPS web server: nginx and Cloudflare certificates** (`deploy/vps/`, in progress): the Cloudflare Tunnel is replaced by nginx on the host with one config file per domain (`academy.mlopsmena.com`, a `nash2a.com` stub, a template), Cloudflare Origin CA certificates (15 years, no certbot) with SSL mode Full (strict) and Authenticated Origin Pulls, and a firewall that opens 80/443 to Cloudflare's IP ranges only (refreshed weekly; SSH stays on 22). The Worker's origin hostname also needs a shared secret; the visitor's IP reaches the API exactly once, so rate limits and login lockout stay per visitor. Containers are published on 127.0.0.1 only. No production change, no user-facing change, no migration | Pending |
| #135 | **Email across free tiers**: critical mail (verification, password reset, security notices, account created/deleted, speaker invite) goes through Resend; everything else through Brevo, then Mailjet; each provider stays under 95% of its free daily and monthly quota, a provider that is down is skipped for 15 minutes, normal mail waits for the next day when all are full and critical mail is retried every 10 minutes. Turns on once the Brevo or Mailjet keys are set; until then nothing changes. Admin: `GET /api/admin/email-usage`. Migration: `OutboundEmail.provider`, new `EmailProviderUsage` table (additive) | Pending |
| #134 | **VPS hosting files** (`deploy/vps/`, in progress): Docker Compose stack for the Hostinger VPS (Postgres 16, api, web, cloudflared; memory and CPU limits; no public ports), `.env` template, a deploy script with rollback for a restricted CI key, daily encrypted database backups to Google Drive only (no R2; last 3 kept on the server) with a restore drill, server health alerts by email (CPU, RAM, disk, containers, backups, traffic), README with setup and the cutover checklist; DEPLOY.md points to it. No production change, no user-facing change, no migration | Pending |
| #132 | **Fewer container wake-ups** (hosting cost): the Worker answers scanner probes (`/wp-login.php`, `/.env`…) with a 404, `/` and other paths without a locale with the same redirect the web app sends, and refused calls to the community-bot feed, all without starting a container; the edge keeps `robots.txt` and `sitemap.xml` an hour; an email stuck for over 2 hours no longer makes the jobs tick wake the API every 15 minutes. No user-facing change, no migration | Pending |
| #131 | **Staging removed** (hosting cost): the staging Worker `mlops-academy-staging` and its two containers are gone; releases go straight to production after CI passes (**Release to production** reuses the PR's CI or runs CI on the tag). The **Release to staging** workflow and `env.staging` in `wrangler.jsonc` are removed; the staging database and bucket are kept, idle. No user-facing change | Pending |
| #130 | The footer of every page says **Powered by Opsedia AI LLC** ("مدعوم من Opsedia AI LLC" in Arabic) under the copyright line. No migration | Pending |
| #129 | **Price tag on "Courses for you".** On the Courses page, the private courses shared with an account show their price (e.g. "EGP 5,000" / "5,000 جنيه مصري") as a large orange tag at the top of the card instead of in the small details line. Other course cards are unchanged. No migration | Pending |
| #128 | **Private courses on the Courses page.** A signed-in account that a private course is shared with now also sees it at the top of **Courses** (`/courses`) under **Courses for you**, with the normal course card (price, status, link). Fetched in the browser with the visitor's session, so the cached catalog page is unchanged and nobody else sees it. No migration | Pending |
| #127 | **Paymob website checklist and private courses.** New **About us** (`/about`) and **Delivery & Shipping Policy** (`/delivery-policy`) pages; the refund policy is now the **Refund & Cancellation Policy**: full refund any time before a paid course starts and within 7 days after its first session (self-paced: 7 days from enrolment) unless a certificate was issued, full refund when the academy cancels, consultations refunded when cancelled 24 h ahead, refunds to the original method (card included) within 14 days, and a "How to cancel" section (updated 19 November 2026); Contact and About show the business email, phone and location (hello@mlopsmena.com, +20 128 814 9179, Cairo, Egypt); footer and sitemap list them; Arabic prices say "جنيه مصري". **Private courses**: Admin → Courses → **Visible only to these accounts** (up to 50 emails); such a course is hidden from every public listing, its page and Apply / Pay work only for listed signed-in accounts with a confirmed email, listed students see it under **Courses for you** on the dashboard, Admin shows a **Private** badge. New `GET /api/courses/:slug/private` and `GET /api/me/private-courses`. Migration: Course.visibleToEmails | Pending |
| #126 | **Cohort challenges with a badge** (8.1): time-boxed challenges ("Deploy a model in a week"), open to every member or to one course's enrolled students. Public **/challenges** page (Community menu; open, upcoming and past; finisher counts; names only of finishers who chose to be shown), a page per challenge with the submit form (https link, note), the entry's status and feedback, and a **Challenges** card on the course's learn page. **Admin → Challenges** (ACADEMIC) and **Teaching → Challenges** (Manage assessments to create and edit, Grade to review). Approving awards the challenge's badge and points once; asking for changes on an approved entry takes both back. In the data export; deleted on anonymisation. Migration: Challenge, ChallengeEntry tables; PointsReason CHALLENGE | Pending |
| #125 | Assessments: **practice exams from a question bank**. A quiz can draw a set number of questions per attempt (optionally balanced across topics), stored with the attempt so reloads and grading use the same ones; questions get an optional **topic** (editor and the sheet's `topic` column); students see their **score by topic** after each attempt (with the review) and a **Practice exam** badge; the form has a one-click **practice exam preset**. Scores stay out of max points, so the percent of an attempt is its own and the gradebook, points and certificate rules compare it. Migration: `QuizQuestion.topic`, `Assessment.drawCount`, `Assessment.balanceByTopic`, `Submission.drawnQuestionIds` | Pending |
| #124 | **Study plan** for self-paced courses: the student picks study days, time per day, a start date and a reminder time; the learn page shows the next study day and its lessons and quizzes, a finish date and On track / Behind by N; study days go into the private calendar feed (8 weeks); a study-day reminder (in-app and the new `studyPlanReminder` email, once per day, per-course reminder opt-out) from the hourly tick; new automation rule **Behind the study plan** (nudge, at most weekly). New `GET`/`PUT`/`DELETE /api/learn/:slug/study-plan`. Data export and anonymisation include it; privacy policy updated. Migration: StudyPlan table (en/ar) | Pending |
| #123 | **Star ratings and reviews** (5.2): students who finished any course (valid certificate, or the course is over; self-paced as before) rate it 1–5 stars with optional words on the learn page. Ratings are public **only after an admin approves them**: the course page and cards show "4.7 ★ (38 ratings)" from 5 approved ratings, approved reviews are listed with their stars, and the course page's structured data gets `aggregateRating`. New Admin → **Reviews** queue across courses (ACADEMIC; `GET /api/admin/reviews`), stars in each course's Testimonials tab; approve/reject audit-logged and refreshes the public pages. Migration: `Testimonial.rating` (nullable, CHECK 1–5) | Pending |
| #122 | **Resume at the exact second**: YouTube recordings and self-paced videos on the learn page start where the student stopped (3 s earlier), with "You stopped at 42:10" under the player, a **Continue video 3 at 42:10** link in the header and the page opening on that video. The player saves at most every 15 s while playing, on pause and on leaving (keepalive); completed or nearly finished videos start from the beginning. New `PUT /api/learn/:slug/sessions/:sessionId/position` (enrolled students, 30/min, leaves the signed-in cache alone); `resumeAt` per session and `lastWatched` on `GET /api/learn/:slug`. In the data export, deleted on anonymisation; privacy policy updated. Migration: `LessonWatch` table (additive) | Pending |
| #121 | **Course Q&A** (section 5.1): a Q&A tab on the learn page and in the Teaching area. Enrolled students ask (optionally about one lesson), answer, vote "I have this question too", follow and accept; staff with the new **Answer questions** permission (Main instructor, Co-instructor, Moderator by default) and SUPER/ACADEMIC admins pin, close, hide. New answers notify followers in the app and by email (`qaAnswer`, reminders opt-out). An accepted student answer earns 5 points. Automation rule **Question waiting for an answer**. Migration: CourseQuestion, CourseAnswer, QuestionVote, QuestionFollow tables; CoursePermission ANSWER_QUESTIONS; PointsReason QA_ANSWER | Pending |
| #120 | Self-paced courses on public pages: **Start any time** instead of "Applications open", and **{n} video lessons at your own pace** instead of the duration in weeks, hours per week, start and apply-by dates (course page, cards, Learn menu, speaker pages). The course summary and speaker course list now carry `selfPaced`. No migration | Pending |
| #119 | Certificates: the PDF is drawn on the community's own **Certificate of Completion** and **Certificate of Attendance** designs (Montserrat; name, course, short description, QR code, ID and date; a clearer MLOps MENA watermark; the founder's signature always, with the instructor's on the right when someone else teaches). Certificates, the certificate email, the **Certified** badge email and the public certificate page's details (name, course, instructors) are now English only. PDFs cached with the old design are drawn again on the next download. No migration | Pending |
| #118 | Certificates: public **Verify a certificate** page (`/verify-certificate`: type the ID or scan the QR code, `?code=` opens the result; footer link), **Add to LinkedIn** on the result, a friendly "not found". Admin → **Certificates** imports the certificates issued before the academy from the old verification sheet (CSV, check first, all or nothing), so their codes verify here and link to students' accounts by confirmed email. Migration: `ExternalCertificate` table | Pending |
| #117 | Certificates: a course can set a **certificate ID prefix** (e.g. `MLOPS`), so its IDs follow the format of the certificates issued before the academy, `MLOPS-01-2026-00209` (prefix, cohort, year, a running number per prefix). Courses without one keep random `MMA-` IDs; the verification page accepts both. Migration: `Course.certCode` (nullable) and the `CertificateSequence` table | Pending |
| #116 | Certificates: the course's certificate rule can require a **minimum total score** (points earned ÷ points of every published assessment, unsubmitted or ungraded work counting as 0). The roster, the student's certificate card, the automatic **Certificate earned → Issue** rule and **Almost there** all use it. Migration: `Course.certMinTotalPercent` (nullable) | Pending |
| #115 | The scheduled jobs no longer wake the API and the database every hour. The Worker checks every 15 minutes and calls the jobs tick only when something is due (the tick now answers `nextDueAt`: the next reminder window, feedback prompt or email retry), when the API is awake anyway (at most hourly), or every 4 hours at most. Reminders keep their 24-hour and 1-hour timing. Automation rules, Drive sharing and points run hourly while the site is in use and at least every 4 hours. No migration (hosting cost) | Pending |
| #114 | The API can send through Cloudflare Email Service instead of Resend: the Worker switches to it once `CLOUDFLARE_EMAIL_API_TOKEN` and `CLOUDFLARE_EMAIL_ACCOUNT_ID` are set, and back to Resend when the token is deleted. Same emails, same outbox retries and daily-quota handling. Hosting cost: about $2 a month for ~8,500 emails instead of $20. No migration | Pending |
| #113 | **Self-paced free courses**: YouTube video lessons with automatic or manual completion, optional videos, enrolment required to watch, an automatic Certificate of Attendance at 80% on every required quiz (no feedback needed) with a new certificate email, and reviewed testimonials on the course page | Pending |
| #112 | Production `robots.txt` disallows SEO-tool crawlers (SemrushBot, AhrefsBot, MJ12bot, DotBot, DataForSeoBot, BLEXBot, ibou): they bring no visitors but wake the containers (hosting cost). Search engines (Google, Bing) and AI assistants are unaffected. No API change, no migration | Pending |
| #111 | The seed and the archive import run on the first API start of each release (and again if `SEED_ADMIN_EMAIL`, `SEED_PLACEHOLDER_STATUS` or `ARCHIVE_IMPORT` change), not on every wake from sleep: less CPU and database time per cold start (hosting cost). The run is recorded in the `__startupTasksDone` setting row; locally (no `ACADEMY_RELEASE`) they still run on every start. No migration | Pending |
| #110 | The site's fixed files (logo, favicons, speaker photos in `apps/web/public`) are cached at Cloudflare's edge for a day, for everyone, instead of waking the web container on every first view; browsers keep them an hour. A replaced file can take up to a day to show unless purged by URL. No API change, no migration | Pending |
| #109 | Private calendar feeds (`/api/calendar/<token>.ics`) are kept at the Cloudflare edge for 30 minutes when the edge purge is configured, so calendar apps polling them no longer wake the API and the Neon database (compute hours). Resetting a link or deleting an account purges the copy at once; a feed can lag other changes by up to 30 minutes. No API change, no migration | Pending |
| #108 | Community bot feed: `GET /api/bot/v1/activity` gives the Telegram community bot quiz submissions, practical tasks (with the next-session deadline) and attendance, so it can report the weekly leaderboard to the team. Off until `BOT_API_TOKEN` is set. No migration, no change for students | Merged |
| #105 | Speaker accounts: Admin → Speakers → {speaker} → **Sign-in account** invites a new address (speaker account, `speakerInvited` email) or links an existing confirmed account (a student becomes a speaker) to the public profile, so the speaker teaches the profile's courses under /teach; **Unlink**; **Invite speaker** on the speakers list. No migration | Pending |
| #104 | When the edge purge is configured (`EDGE_PURGE_ZONE_ID` and `EDGE_PURGE_API_TOKEN`), Cloudflare keeps anonymous public pages and catalog API reads for an hour instead of 30 s; admin edits still purge them within seconds. Seat counts and upcoming/past labels on public pages can lag up to an hour for anonymous visitors. Without the purge nothing changes. Cuts container and database wake-ups (hosting cost). No API change, no migration | Pending |
| #103 | Production and staging containers sleep after 5 idle minutes instead of 15 (production) and 10 (staging), to cut hosting cost; the first visit after a quiet spell waits for a cold start more often. DEPLOY.md "Costs" explains the October bill and what keeps the containers awake. No code change, no migration | Pending |
| #102 | The notifications bell stops checking the unread count after 10 minutes without mouse, keyboard or scroll input, and refreshes as soon as someone comes back, so a forgotten tab no longer keeps the API and database awake (hosting cost). No API change, no migration | Pending |
| Automatic Drive sharing | Paid Drive courses: an hourly run shares the folder (Viewer, no Google email) with each enrolled student's Google account and removes old addresses (changed Google email, deleted account), through a Google service account (`GOOGLE_DRIVE_SERVICE_ACCOUNT`, optional; off without it). Enrolled students shows whether it works for the course, **Share now**, and why sharing failed per student; admins get one alert per failed run. New `GET`/`POST /api/admin/courses/:id/drive-sharing[/run]` (ADMISSIONS, ACADEMIC). Migration `20261105090000_drive_auto_share` (two nullable columns) (en/ar) | Pending |
| #98 | /teach → course → **Feedback** for staff with **See session feedback** (Main instructor, Co-instructor and Moderator by default): each session's and the course's average rating and comments, without students' names; admins still see names. New `GET /api/teach/courses/:courseId/feedback`; the low-rating automation alerts now open this tab. No migration (en/ar) | Merged |
| #97 | Reverts #94: card payments stay on their branch (`feat/paymob-card-payments`) until the academy decides to offer them | Merged |
| #95 | **Automation** tab (Admin → Courses → course, ACADEMIC; /teach for **Manage automation rules**): 30 per-course rules in 7 groups (attendance, assessments, certificates, feedback, admissions, operations, community), off until switched on, with settings, an optional team note, preview, pause, "recommended set", recent activity and a "Needs attention" list. An hourly job messages students (in-app and `automationMessage` email: per-course opt-out, quiet hours 22:00–08:00 Cairo, 3 a day), alerts the course team, awards bonus points (new reason "Automation bonus"), issues certificates when chosen and flags students at risk. No rule rejects, withdraws or removes a student, changes an application or releases a seat. Migration: two new tables, `Course.automationPaused`, `PointsReason` AUTOMATION (all additive) (en/ar) | Merged |
| #94 | Card payments through Paymob, reverted by #97 before any release | — |
| #93 | Docs: feature statuses follow the deployments (new **Merged** status), one changelog row per PR with its number (missing PRs added), roadmap tidy-up | Merged |
| #92 | New admin section **Talents** (SUPER only): analytics about the students for outsourcing, with the Students filters plus who to include (all, applied, enrolled, certified): headline counts (strong skills, available for projects, 5+ years, certified, rated skills), high-skill AI engineers we can staff by seniority, best skills (strong, expert, average, gaps), academy track record, distributions (experience, seniority, areas, countries, employment, industry, education, cloud, tools, goals, topics, hours) and the top 50 talents by a stated talent score. New `GET /api/admin/talents`. No migration (en/ar) | Merged |
| #91 | Opening a student from Admin → Courses → course → **Leaderboard** and clicking the back link returns to that course's leaderboard (it went to Admin → Points & badges); opened from anywhere else, it still goes to Points & badges (en/ar) | Merged |
| #90 | Admin → Courses → course → **Announcements** has **Ask for Telegram usernames**: shows how many enrolled students have no Telegram username and, after a confirm, sends them a ready-made message (English/Arabic, in each student's language) by email and in-app, through the announcement queue (retried, sent once per click, audited as `course.telegram_requested`). The email button and the notification open Profile → Community; only the students it was sent to see it on the learn page; it shows in the announcement history as "Enrolled, no Telegram username". New `GET`/`POST /api/admin/courses/:id/announcements/telegram-request` (ACADEMIC). No migration (en/ar) | Merged |
| #89 | Admin → Courses → course → **Leaderboard** shows each student's **Telegram** and **Discord** usernames (from the profile) and has a search box that finds students by name, email, Telegram or Discord (a leading @ is ignored; ranks stay the ranks among everyone enrolled); the CSV gets Telegram and Discord columns. The students' own leaderboard is unchanged (en/ar) | Merged |
| #88 | Contributor setup: bug and feature issue forms, an `@claude` GitHub workflow and CLAUDE.md. No user-visible change | Staging |
| #87 | Students no longer mark sessions done (the box is gone; the old endpoint answers 410; session points already earned stay). Progress on the learn page, the certificate's sessions rule, the admin roster's sessions count and **Finisher** follow attendance (Present or Partial); sessions students marked done before this change still count, so nobody loses progress or eligibility. The Attendance tab (admin and Teaching) gets **Mark by hand**: every enrolled student with a checkbox, Select all, then Present, Partial or Absent, with or without a Meet file; points follow the course rule (en/ar) | Staging |
| #86 | Paid 1:1 calls with listed speakers, pay first then book: open times shown first; the student uploads the InstaPay, Vodafone Cash, Orange Cash or e& money screenshot; FINANCE approves (the student is told to book) or rejects with a reason; the student books an open time. No refunds for paid calls but one move up to 24 h before (Refund Policy updated); optional Google Calendar per expert (busy times, a Meet link and calendar event per call). Top-menu **Consultations**, My consultations, the expert's page, Admin → Consultations: weekly hours in the expert's time zone, instant reservations held while the student pays by InstaPay, FINANCE marks paid to confirm and send the meeting link, cancellations, lapsing holds and 24 h/1 h reminders (hourly job), data export and anonymisation. Migrations: two new tables, then new columns (all additive) | Staging |
| #85 | On the admin course page the tabs wrap onto a second row on wider screens instead of scrolling sideways with a hidden scrollbar, so Announcements, Waiting list and Feedback are visible; phones still scroll | Live |
| #84 | The learn page has **Sessions** and **Announcements** tabs. The Announcements tab lists every announcement of the course (it showed the latest 20 at the bottom of the page before), with a "N new" badge; announcement notifications and emails open it (`#announcements`); new `GET /api/learn/:slug/announcements` (same visibility rules) (en/ar) | Live |
| #83 | The API talks to Neon's pooler without Prisma's `pgbouncer=true`, which had wrapped every query in `BEGIN; DEALLOCATE ALL; …; COMMIT` (about 6 round trips per query instead of 1–2). Neon's PgBouncer 1.22+ supports the prepared statements Prisma uses. Checked locally: the whole API e2e suite through PgBouncer 1.26 in transaction mode. No visible change besides speed (DEPLOY.md, "No pgbouncer mode") | Live |
| #82 | Containers pinned to Western Europe, next to the database (a query took ~0.5 s from wherever Cloudflare had placed them); signed-in reads reuse the account check and the course for 15 s, emptied by every write, so revoking access still applies on the next request; the learn page no longer looks up the course and enrolment again for each of its three calls, and assessments check the enrolment before the staff list. No visible change besides speed (DEPLOY.md, "Region" and "Signed-in reads") | Live |
| #81 | **Import quizzes from a file** in a course's Assessments tab (admin and Teaching): one .xlsx/.csv creates many quizzes, each on its session (by number) or course-level, with questions, weights and settings (pass %, due in Cairo time, attempts, time limit, reveal, mandatory, status, max points, instructions); per-quiz preview with row errors; all-or-nothing save (30 quizzes, 1,000 questions), drafts by default, skip or replace same-title quizzes, audited; template with two quizzes. Single-quiz upload hint explains weights. New guides: guides/QUIZZES.md, guides/ATTENDANCE.md, guides/COURSE-STAFF.md; README documentation index (en/ar) | Live |
| #80 | Performance report: why the academy felt slow and what to change (docs only) | Live |
| #79 | Signed-in users never see the login form: after clicking Apply (or any private link) while signed out and then logging in, people landed back on the login page with the header showing them signed in (the browser reused a cached redirect to /login). Login, register and logout now end with a full page load; /login and /register show a spinner, never the form, to a signed-in user, with a "You are signed in → Continue" fallback if forwarding keeps bouncing; `returnTo` never points at a sign-in page (en/ar) | Live |
| #78 | Assessments say plainly whether they're **mandatory or optional for the certificate**: a two-option choice in the editor (admin and Teaching) instead of the "Counts toward the certificate" checkbox, with a note and link when the course's rule doesn't require assessments; Mandatory/Optional badges in the admin list; "Required for certificate" / "Optional" badges for students when the course's certificate requires assessments; the Certificates rule reads "Students must pass every mandatory assessment". Same data and eligibility as before (en/ar) | Live |
| #77 | Speaker accounts can also apply to courses and study like students (profile, apply, withdraw, pay, enrol by email, learn page, assessments, attendance, feedback, points, leaderboards, certificates, waiting list, calendar, reminders); their home stays `/speaker`, with **My learning** in the header menu and on the portal once they have a course; sign-in keeps an Apply or lesson link for speakers; enrolled speakers count as students for certificates, feedback emails and the profile review email; Admin → Students lists speakers who applied or enrolled (Speaker badge, "Speaker" CSV column); Enrol by email enrols speaker accounts; a student with courses can be switched to a speaker | Live |
| #76 | Admins always see each course's enrolled total (the public count, even when hidden publicly): an Enrolled students column with the capacity ("12 / 30") in Admin → Courses, "12 enrolled · 18 seats left" and a tab count in the course, and an Enrolled students figure on the dashboard course cards (en/ar); admin API `enrolledCount` (and `seatsLeft` on a course) | Live |
| #75 | The 1-hour session reminder carries the live (Meet) link | Live |
| #74 | The 1-hour session reminder carries the live (Meet) link (first attempt, completed by #75) | Live |
| #71 | Telegram and Discord usernames (required to apply; banner for existing students; shown to admins). Audit fixes: reset-email limits, translated validation errors, social cards and 404 titles, re-opened verify links, sessions replaced at sign-in, deleted-address message, deleted-account confirmation, notification panel errors, Worker internal-route check; privacy policy updated (usernames, assessments, attendance, certificates) | Live |
| #72 | Course pages and cards show "N students enrolled" and "X seats left" / "Course full" (en/ar); per-course "Show enrolled count publicly" switch (on by default); enrolments and withdrawals refresh the public pages within seconds; public API `enrolledCount` and `seatsLeft` | Live |
| #70 | Course staff: per-course roles (Main instructor, Co-instructor, Moderator, custom) with permissions, Shown or Anonymous; Admin → Courses → Staff tab; Teaching area at /teach for any account; public course page shows staff by role | Live |
| #73 | "How was the session?" email and notification after every course session (course rating at the last one), per-course opt-out link without sign-in, "Rate your last session" dashboard card, links straight to the rating form; durable email outbox (publish notices moved onto it) | Live |
| #69 | Students can withdraw an application (Withdrawn status); deleting an account frees its seats and closes a pending payment; full courses say so before applying; Apply closes at the deadline; payments queue pages; Arabic digits in payment proofs; "seat confirmed" email; waiting list only notified while applications are open; admin accounts out of Admin → Students | Live |
| #68 | Admin edits show on the public site within a minute (cache revalidation) | Live |
| #67 | Audit fixes: speaker portal, live sessions, admin team, media, settings | Live |
| #66 | Audit fixes: learn page, assessments, attendance, points, certificates | Live |
| #65 | Attendance from Google Meet (CSV/Excel) with attendance points; edit and remove points | Live |
| #64 | Build, test and deploy on Cloudflare Workers Builds (setup guide and scripts) | Live |
| #63 | Docs: this feature guide, the engineering guide, admin roles, points scheme | Live |
| #62 | The waiting list needs an academy account with a confirmed email; guest entries kept and linked; `waitlistOpenGuest` email; audit of public routes; funnel browser id tightened | Live |
| #61 | Speakers teach their assigned courses: assessments, grading, gradebook, points, materials; assessment preview limited to SUPER/ACADEMIC and assigned speakers; "Last edited by" | Live |
| #60 | Assessments: English-only editor, ↑/↓ ordering, quiz upload from Excel/CSV, publish notices; "Learn page access" column | Live |
| #59 | Admin permission presets (SUPER, ACADEMIC, CONTENT, ADMISSIONS, SPEAKERS, FINANCE), Admin → Team, Admin → Media and image uploads | Live |
| #58 | Session editor hint for course bookings; missing "not found" message | Live |
| #57 | One-click publish for draft sessions, session filters, speaker notified on publish; course bookings become draft courses | Live |
| #56 | Test-only: speaker announcement e2e fix | Live |
| #55 | Test-only: "how did you hear about us" in the speaker announcement test | Live |
| #54 | Assign speakers to courses; speaker announcements to students and session registrants | Live |
| #53 | Speaker form: GitHub, how did you hear, Course/Podcast kinds and details; hiring questions removed; admins edit student profiles, add and delete students; booking error handling | Live |
| #52 | CI: releases reuse the merged PR's test run | Live |
| #51 | Enrol by email (direct enrolment and invites, auto-enrol on sign-up) | Live |
| #50 | CI: pull requests only, drafts and docs skip CI | Live |
| #49 | Points follow-ups: launch guard for leaderboard awards, anonymised accounts stay clean, repeat CSV import guard | Live |
| #48 | Certificates: rule, issue, revoke, re-issue, public verification, PDF, LinkedIn | Live |
| #47 | Points, badges and course leaderboards (weekly and whole-course) | Live |
| #46 | Assessments: quizzes with weighted auto-grading, labs and assignments, gradebook, due reminders | Live |
| #45 | Speaker portal: sign-up, application, availability slots and booking | Live |
| #44 | Fix: browsers kept edge-cached pages for 4 hours | Live |
| #43 | Fix: learning-path stepper keyboard scrolling (accessibility) | Live |
| #42 | Follow-ups to #41: show login email, tab fix, verification tidy-up | Live |
| #41 | Self-service email change removed; CVs shown in applications; course Applications tab | Live |
| #40 | Speaker photos, bios and spelling fixes | Live |
| #39 | API under load: edge-cached public API, database pool, fast restarts, less polling | Live |
| #38 | Open-source roadmaps from mlopsmena.com; "learning paths" naming | Live |
| #37 | Instructor LinkedIn, course levels and language fixes, video categories | Live |
| #36 | Simpler profile: LinkedIn and GitHub only, highest degree only, skills optional | Live |
| #35 | Light redesign: mega-menu header, learning paths, dashboard, player | Live |
| #34 | QA fixes: course filters, funnel, plurals, past sessions, Kubernetes course content | Live |
| #33 | Production scaled to the smallest setup ($5 Workers plan) | Live |
| #32 | QA fixes: form accessibility, onboarding validation, CV access, apply domain field | Live |
| #31 | QA fixes: staging noindex, page titles, favicon and OG image, CSP, HSTS | Live |
| #30 | "Will be announced soon" for unknown course details | Live |
| #29 | Speed: static/ISR public pages, edge cache | Live |
| #28 | Waiting list for upcoming courses; placeholder buttons fixed | Live |
| #27 | Profile follow-ups | Live |
| #26 | Profile: LinkedIn, GitHub and community answers required | Live |
| #25 | Archive follow-ups | Live |
| #24 | Archive: past courses, session recordings library and speaker pages | Live |
| #23 | Staging: testers receive their own email (allowlist) | Live |
| #22 | Release process: staging guards and setup-script fixes | Live |
| #21 | Closed without merging (superseded by #22) | — |
| #20 | Release process: tag → staging → production | Live |
| #19 | Fix: course page accessibility check | Live |
| #18 | Calendar sync: private subscription feed for Google, Apple and Outlook | Live |
| #17 | Free live sessions with registration, reminders and admin | Live |
| #16 | Calm redesign: logo colours, IBM Plex, mobile-first | Live |
| #15 | Required profile steps, course delete/archive, better application emails | Live |
| #14 | Go-live readiness: announcements, hostname switch, complete policies | Live |
| #13 | Launch content: AI Architecture Design, Kubernetes "Coming soon" status | Live |
| #12 | Hardening, browser tests, backups and operations docs | Live |
| #11 | Admin panel | Live |
| #10 | Course content: learn page, sessions, materials, recordings | Live |
| #9 | Payments (InstaPay, Vodafone Cash, manual review) | Live |
| #8 | Deploy to Cloudflare (Worker and Containers) | Live |
| #7 | Applications review fixes | Live |
| #6 | Applications and the application state machine | Live |
| #5 | Security fixes from the auth review | Live |
| #4 | Public catalog | Live |
| #3 | Auth and profile | Live |
| #2 | Foundation review fixes | Live |
| #1 | Foundation: monorepo, API, web, database | Live |
| — | This guide, ENGINEERING.md, ADMIN-ROLES.md, POINTS.md and the PR template | Docs |
