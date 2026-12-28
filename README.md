# Text Personal

A phone-installable Progressive Web App for sending personalized text messages one person at a time.

You write a message template with a placeholder like `<name>` or `{{name}}`, keep a list of people, and tap **Text** next to each person. That opens your phone’s Messages app with their number and the filled-in message already there. You review it and tap Send yourself. This app never sends SMS on its own, and there is no bulk send.

Everything is stored on the device (localStorage). There is no server and no account.

## Run it

```bash
npm install
npm run dev
```

The dev server is available on your computer and on the local network (`--host` is already set). Because the production site is hosted under `/Personal-Text-App/`, local preview uses that same base path.

Production build and preview:

```bash
npm run build
npm run preview
```

Preview serves the production app at http://localhost:4173/Personal-Text-App/.

## GitHub Pages

The live app is published at https://dbjeng.github.io/Personal-Text-App/.

Pushes to `main` (and manual `workflow_dispatch` runs) build with `npm ci` and `npm run build`, then deploy `dist/` through the GitHub Actions workflow in `.github/workflows/deploy.yml`.

In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions** so that workflow can publish the site.

## Using it on a phone

Open https://dbjeng.github.io/Personal-Text-App/ on your phone, then add it to your home screen:

- **iPhone:** Safari → Share → Add to Home Screen.
- **Android:** Chrome install prompt, or the menu → Install app / Add to Home screen.

## Features

- Template editor with a live preview. Default placeholder is `<name>`; `{{name}}` also works; matching is case-insensitive. You can change the placeholder word.
- Add, edit, and delete people (name, phone, optional notes).
- CSV import with `name` and `phone` columns (a header row is detected). Export is also available.
- Per-person Text button using the correct `sms:` URI for iOS (`sms:NUMBER&body=...`) and Android (`sms:NUMBER?body=...`).
- Mark people as sent or not yet, go through the list one at a time, and reset sent marks.
- Offline-capable service worker, web app manifest, and home-screen icons.

## Icons

App icons in `public/icons/` can be regenerated with:

```bash
python3 scripts/generate-icons.py
```


## Preset lists

You can keep several named lists of people (for example different Airtable views). Switch, create, rename, and delete lists from the list button on the Text and People tabs. Each list keeps its own people and sent/unsent progress. The message template is shared across lists.

Existing data saved under `text-personal:v1` is migrated into a default list named "My list" and stored under `text-personal:v2`. The old v1 entry is left in place as a backup.

## Airtable CSV import

Export a view from Airtable as CSV, then use Import CSV on the People tab. A preview lets you confirm the name column (or First Name + Last Name), the phone column, and an optional notes column. Other columns are ignored. Rows without a phone number are skipped. You can create a new preset list (named after the file) or add the people to the current list.

## Tests

```bash
npm test
```
