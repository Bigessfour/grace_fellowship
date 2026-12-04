# Website brief

Filled from the public site at [gfonline.us](https://gfonline.us) on December 3, 2026, plus the sermon library Shannon O'Bryan asked for. The current site spells his name Shannon O'Bryan. Blank lines stay blank. Do not guess them.

Cursor reads this file on every website change (see `.cursor/rules/website-brief.mdc`).

## 1. Project

PROJECT: Grace Fellowship Church in Lamar, Colorado, a gathering of believers that meets around the table, with a sermon library where people can watch past sermons and read Pastor Shannon O'Bryan's weekly note.

## 2. Stack

STACK: Plain HTML, CSS, and JavaScript. No framework, no build step. Sermon videos and the site live in a private S3 bucket and play through CloudFront. Shannon signs in with Cognito and uploads straight to S3. The stack is in `infra/template.yaml`. Region `us-east-2`, account `570912405222`.

## 3. Delivery

DELIVERY: Build it. Do not ask questions once this brief is complete. Return these files:

- [x] `index.html`
- [x] `sermons.html`
- [x] `sermon.html`
- [x] `about.html`
- [x] `visit.html`
- [x] `expect.html`
- [x] `post.html`
- [x] `styles.css`
- [x] `main.js`
- [x] `config.js`
- [x] `sermons.json`
- [x] `infra/template.yaml`
- [x] `infra/deploy.sh`
- [x] `infra/lambda/index.js`
- [x] `assets/logo.jpg`
- [x] `assets/shannon.jpg`

## 4. Sections

| #   | Page    | Headline                             | Job of this section                                                     |
| --- | ------- | ------------------------------------ | ----------------------------------------------------------------------- |
| 1   | Home    | Grace Fellowship Church              | Name, place, and the line from the church sign                          |
| 2   | Home    | This week                            | Sunday 9:00 a.m. service and Wednesday 6:30 p.m. Bible study            |
| 3   | Home    | Latest sermon                        | Newest entry in `sermons.json`, or an empty state                       |
| 4   | Home    | Around the table                     | The Brew Unto Others years and the move to 6th Street                   |
| 5   | Sermons | Sermon library                       | Videos Shannon uploaded, played on the site                             |
| 6   | Sermons | Past sermons                         | A framed card for each sermon, newest first, with search                |
| 7   | Sermon  | The sermon title from `sermons.json` | The video player and the weekly note                                    |
| 8   | About   | Who we are                           | Belief statement published on the current site                          |
| 22  | About   | What we believe                      | Waiting for a plain list and a denomination answer. Example is made up. |
| 9   | About   | Our church staff                     | Shannon O'Bryan and Jen Piper, from the current site                    |
| 25  | About   | Ministry partners                    | Brew Unto Others and Do You Know the Way                                |
| 10  | Visit   | Plan your visit                      | What a first-time visitor needs                                         |
| 11  | Visit   | When we gather                       | The two published meeting times                                         |
| 12  | Visit   | Where to find us                     | 1110 South 6th Street, Lamar, Colorado 81052                            |
| 23  | Visit   | Phone and office hours               | Waiting. The 555 number is a sample, not a church phone.                |
| 13  | Expect  | What to expect                       | First-Sunday questions. Sample boxes are for Shannon, not public facts. |
| 14  | Expect  | What should I wear?                  | Waiting. Example box is made up.                                        |
| 15  | Expect  | How long are the sermons?            | Waiting. Example box is made up.                                        |
| 16  | Expect  | What music will I hear?              | Waiting. Example box is made up.                                        |
| 17  | Expect  | What can my kids do?                 | Waiting. Example box is made up.                                        |
| 18  | Expect  | What happens when I walk in?         | Waiting. Example box is made up.                                        |
| 19  | Expect  | Will I have to introduce myself?     | Waiting. Example box is made up.                                        |
| 20  | Expect  | What is a Sunday like?               | Waiting. Example box is made up.                                        |
| 21  | Expect  | Where do I park?                     | Waiting. Example box is made up.                                        |
| 24  | Post    | Upload a sermon                      | Pastor sign-in, the video file, the weekly note, and remove             |

Pages not wanted: GoDaddy member accounts, bookings, a contact form with no mail handler, an events calendar (the current events page has no events), invented childcare, invented dress code, invented sermon length, invented music style, invented service order.

## 5. Design tokens

Taken from the church sign (wood, brick, turquoise cross, cream lettering). Turquoise is decorative only. It fails contrast on cream (about 1.9:1).

| Token               | Value                                                          |
| ------------------- | -------------------------------------------------------------- |
| Color, ink          | `#241815`                                                      |
| Color, brand        | `#6f2f28`                                                      |
| Color, brand bright | `#2fbfd4` (decorative, not body text)                          |
| Color, wood         | `#3c2c24`                                                      |
| Color, surface      | `#f4efe6`                                                      |
| Color, paper        | `#fbf7f1`                                                      |
| Color, line         | `#e2d5c6`                                                      |
| Font, display       | Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif   |
| Font, body          | Avenir Next, Segoe UI, sans-serif                              |
| Type sizes          | 1rem body, 1.25rem lead, clamp(2.4rem, 5vw, 4.5rem) page title |
| Spacing scale       | 0.5rem, 0.75rem, 1rem, 1.5rem, 2.5rem, 4.5rem                  |

## 6. Motion

| Effect | Duration | Ease | Trigger | Reduced motion |
| ------ | -------- | ---- | ------- | -------------- |
| none   |          |      |         |                |

## 7. Media

| Asset                     | URL or local path                                                    | Used in                          |
| ------------------------- | -------------------------------------------------------------------- | -------------------------------- |
| Church sign               | `assets/logo.jpg` (saved from the current site)                      | Header, home                     |
| Shannon O'Bryan preaching | `assets/shannon.jpg` (saved from the current about page)             | Home, about                      |
| Sermon video              | `videos/{id}.mp4` or `.webm`, and `posters/{id}.jpg`, in the bucket  | Sermon card and sermon page      |
| Older Facebook video      | A `facebookUrl` still stored on a sermon                             | Sermon page, as a text link only |
| YouTube sermon, preview   | Public videos on the church YouTube channel                          | Sermon card and sermon page      |
| Online giving             | `https://give.tithe.ly/?formId=b27fe5fe-6864-11ee-90fc-1260ab546d11` | Give link                        |
| Facebook page             | `https://www.facebook.com/gflamar`                                   | Footer                           |
| Instagram                 | `https://www.instagram.com/gflamar/`                                 | Footer                           |
| YouTube                   | `https://www.youtube.com/@gracefellowship2886`                       | Footer                           |
| Brew Unto Others          | `https://brewuntoothers.us/`                                         | About                            |
| Do You Know the Way?      | `https://www.doyouknowtheway.net/`                                   | About                            |
| Directions                | Google Maps search for the published street address                  | Visit                            |

## 8. Do not include

DO NOT INCLUDE:

- Invented testimonials, quotes, or member stories
- Invented prices, giving amounts, or attendance numbers
- Invented awards, press mentions, or affiliations
- Invented phone number, service order, childcare, dress code, sermon length, or music style presented as the church's own
- An example box left in place on the public site. Samples stay labeled until Shannon replaces them.
- Sermon titles, dates, or notes that are not in `sermons.json`
- The claim that Sunday gatherings are still at Brew Unto Others (the about page says the church outgrew it)
- Children's names or ages from the old pastor bio
- The full text of Ephesians 2:8 (the sign says "By Grace Through Faith," and that is the line we use)

## 9. Checks

- [ ] Lighthouse 90 or higher on mobile and desktop, when a deployed URL exists
- [x] Checked at 390 px
- [x] Checked at 1440 px
- [x] Every section above is present, in order, with its headline
- [x] No page or section listed under "Pages not wanted"
- [x] No asset outside the media table
- [x] No fact from the "Do not include" list is stated as the church's own. Example boxes stay labeled.
- [x] A Facebook URL that is not `facebook.com`, `www.facebook.com`, `m.facebook.com`, `web.facebook.com`, or `fb.watch` is rejected
- [x] Sermon text from the pastor is shown as text, never as HTML

## Facts the build may use

| Fact                                 | Value                                                                                                                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization name                    | Grace Fellowship Church                                                                                                                                                                                                   |
| One-line description                 | A gathering of believers that meets around the table, at 1110 South 6th Street in Lamar, Colorado.                                                                                                                        |
| Primary goal (one)                   | Help someone watch a past sermon and read that week's note, or plan a visit.                                                                                                                                              |
| Audience                             | People in and around Lamar, and anyone catching up on a sermon.                                                                                                                                                           |
| The one action a visitor should take | Open the sermon library, or plan a Sunday visit.                                                                                                                                                                          |
| Proof we can show                    | The published staff bios and the church's own sign. No testimonials.                                                                                                                                                      |
| Tone, and three words to avoid       | Plain and warm. Avoid: premium, bespoke, luxury.                                                                                                                                                                          |
| Logo, colors, fonts on file          | `assets/logo.jpg`. Sign line: "By Grace Through Faith. Ephesians 2:8."                                                                                                                                                    |
| Sites we like, and why               | Not supplied.                                                                                                                                                                                                             |
| Integrations                         | Tithe.ly giving link. Sermon video files upload to S3 after Cognito sign-in. No newsletter tool was named.                                                                                                                |
| Exact details                        | Sunday service 9:00 a.m. Wednesday Bible study 6:30 p.m. Address: 1110 South 6th Street, Lamar, Colorado 81052. Pastor email: shannondobryan@yahoo.com. Lead pastor since September 2023. Secretary Jen Piper since 2023. |

## Waiting on Pastor Shannon

`expect.html`, About, and Visit show Shannon where each answer will go. Text inside a box labeled "Example only" is made up. Replace it with his words, or delete the box. Do not publish a sample as a fact. The phone sample uses 555 and is not a real number.

| Section                          | Ask him                                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| What should I wear?              | What do people usually wear on Sunday? Is there anything a visitor should not worry about?            |
| How long are the sermons?        | What time does the 9:00 service usually end? About how long is the sermon itself?                     |
| What music will I hear?          | Hymns, a band, one person with an instrument, or something else? About how many songs?                |
| What can my kids do?             | Do children stay in the service? Is there a nursery or a class, and for which ages? Who is with them? |
| What happens when I walk in?     | Which door should a first-time visitor use? Will someone greet them, and where do they sit?           |
| Will I have to introduce myself? | Will a visitor be asked to stand, wear a name tag, or say their name?                                 |
| What is a Sunday like?           | What happens between the first song and the end? How often is communion, and what should a guest do?  |
| Where do I park?                 | Where should a visitor park? Is there a step at the door?                                             |
| What we believe                  | A plain list a guest can read, and whether the church belongs to a denomination.                      |
| Phone and office hours           | A real phone number and hours, or say to leave them off.                                              |
| Jen Piper                        | A photo and a sentence or two in her own words, if she wants them.                                    |

## How a sermon gets published

1. Pastor Shannon opens `post.html` and signs in. The username is `shannon`. The first sign-in asks him to set a password. There is no public sign-up. Sign-in still works when the sermon list is missing.
2. He chooses an MP4, writes the weekly note, and uploads. The browser sends the video to S3 in pieces, then a still frame for the card. A slow connection can finish a long file.
3. The sermon is added to `sermons.json` in the bucket. The library plays that file. It does not depend on the Facebook link.
4. From the upload page he can remove a sermon. That takes the video off the website.
5. GitHub for this project is [github.com/Bigessfour/grace_fellowship](https://github.com/Bigessfour/grace_fellowship). Do not commit passwords, `config.deploy.js`, or the live `sermons.json` from the bucket.

The first deploy writes `sermons.json` only when the bucket does not already have one. The preview catalog is the church YouTube list: real titles and dates, no weekly note. A YouTube sermon plays from YouTube until Shannon uploads that week's file. Later deploys leave the live catalog alone. S3 access logs are off until someone chooses a log bucket. Do not point gfonline.us at this preview. Do not deploy until `aws login --profile steve` succeeds and the account is `570912405222`.

## Preview for Pastor Shannon

The preview is for Shannon to review. Every page says so. He is asked for his own words on What to expect, a belief list and denomination, a phone number and office hours or a decision to leave them off, and a sentence from Jen if she wants one. Example boxes stay labeled. They are not Grace Fellowship.
