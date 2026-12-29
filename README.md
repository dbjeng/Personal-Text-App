# Text Personal

A phone-installable Progressive Web App for sending personalized text messages.

You write a message template with a placeholder such as `<name>` or `{{name}}` for the name, or `<first_name>` / `{{first_name}}` for a first-name greeting. If a person has a nickname, it fills in automatically for those placeholders; otherwise the stored name or first name is used. `<nickname>` / `{{nickname}}` still works as an alias. Keep one or more lists of people, and work through them on the Text tab. By default that opens the phone’s native Messages app **one person at a time** with their number and the filled-in message already there. You review it and tap Send yourself. On iPhone you can optionally switch **Sending mode** to **Apple Shortcut**: review each person in Text Personal, queue their note, then launch one Shortcut with the whole batch so you are not bouncing back to Shortcuts for every contact. Every person you add or import is also saved in a persistent **All Contacts** directory, so you can re-import an updated iPhone `.vcf` without creating duplicates and add people from that directory onto any preset list.

This README is written so another AI assistant or a new developer can pick up the project with no prior context. Section 8 records how the app was designed, shipped, and iterated through human–AI collaboration.

---

## 1. Overview & product philosophy

**What it does.** Text Personal helps one person send the same kind of message to many people, with each person’s name filled in. Typical uses: event follow-ups, volunteer coordination, or reaching a list exported from Airtable or iPhone Contacts.

**Why it is 100% client-only.** There is no backend, no account, and no server-side storage. The production site is static files on GitHub Pages. All app state lives on the device in `localStorage`. That keeps personal contact data on the phone, works offline after the first load, and means there is nothing to host besides the static build.

**Why the default is native `sms:` links.** Tapping **Text** opens a `sms:` URI. The OS Messages app (iMessage / SMS on iPhone, the default SMS app on Android) shows the number and body. The user always reviews the draft and taps Send in that app. Text Personal never talks to an SMS gateway. In Messages-app mode there is no bulk-send action. That is intentional: the person sending stays in control of every message.

**Optional Apple Shortcut mode (iPhone).** The Install tab can switch `sendMode` to `'shortcut'`. On the Text tab, **Queue text for {name}** adds the current person to that list’s `queuedIds` and advances to the next person with no app switch. When the user is ready, **Send all N texts via Shortcut** launches `shortcuts://run-shortcut?...` once with the unified JSON payload `{"messages":[{"phone":"+1...","body":"..."}, ...]}`. Each body is that contact’s `customMessage` when set, otherwise the rendered template. If the Shortcuts URL is `<= 6000` characters, the JSON is passed as `input=text`. Larger batches copy the same JSON to the clipboard and launch `input=clipboard`. The user creates one Shortcut (`Text Personal Send`, name editable) that reads `messages`, repeats over each item, and **Send Message**s with **Show When Run** off. After returning, Text Personal asks **Did all N texts send?** Confirming moves every queued person to sent and clears `queuedIds`.

The UI copy states the default Messages-app flow on first launch and again on the Install tab. Shortcut mode updates that copy so the active sending path is clear.

---

## 2. Live site & installing on iPhone

**Live app:** [https://dbjeng.github.io/Personal-Text-App/](https://dbjeng.github.io/Personal-Text-App/)

The site is a GitHub Pages project site, so every asset, the web app manifest, and the service worker live under the `/Personal-Text-App/` path.

### Install on iPhone / iPad

1. Open [https://dbjeng.github.io/Personal-Text-App/](https://dbjeng.github.io/Personal-Text-App/) in **Safari**. The in-app Install tab asks for Safari rather than Chrome or an in-app browser.
2. Tap **Share** (square with an arrow pointing up).
3. Scroll and tap **Add to Home Screen**, then **Add**.

The home-screen icon opens the app in standalone mode (`display: standalone` in the generated manifest; `apple-mobile-web-app-capable` in `index.html`). After the first visit, the service worker caches the app shell so it can open offline. Contact data is already on-device in `localStorage`.

### Install on Android

Open the same URL in Chrome. Use the install banner if it appears, or the three-dot menu → **Install app** / **Add to Home screen**. The Install tab in the app repeats these steps and detects whether the current session is already running standalone (`isStandalone()` in `src/lib/platform.ts`).

---

## 3. Tech stack & commands

| Piece | What this repo uses |
| --- | --- |
| UI | React 19 (`react`, `react-dom` `^19.3.1`) |
| Language | TypeScript (`typescript` `~7.0.2`) |
| Bundler | Vite 8 (`vite` `^8.4.0`) with `@vitejs/plugin-react` |
| PWA | `vite-plugin-pwa` `^2.0.0` (Workbox). Manifest and service worker are generated at build time. |
| Lint | oxlint (`npm run lint`) |
| Tests | Custom Node script via `tsx` (`--tsconfig tsconfig.app.json`): `tests/checks.ts` |
| Hosting | GitHub Pages, deployed by `.github/workflows/deploy.yml` |
| CI Node | Node 22 (`actions/setup-node@v4` in the deploy workflow) |

There is no `engines` field in `package.json`. Use a current Node LTS; CI uses 22.

```bash
npm install          # or `npm ci` in CI
npm run dev          # Vite dev server; `server.host: true` so phones on the LAN can open it
npm run build        # `tsc -b && vite build` → `dist/`
npm run preview      # production preview at http://localhost:4173/Personal-Text-App/
npm test             # `npx --yes tsx --tsconfig tsconfig.app.json tests/checks.ts` — exits 1 on any failure
npm run lint         # oxlint
```

`package.json` also has `"type": "module"` and `"name": "sms-pwa"`. The product name in the UI, HTML title, and PWA manifest is **Text Personal**.

Local `dev` and `preview` both use Vite `base: '/Personal-Text-App/'`, so paths match production.

---

## 4. Repository map

```
Personal-Text-App/
├── .github/workflows/deploy.yml   # Build + deploy dist/ to GitHub Pages
├── .gitignore
├── .oxlintrc.json                 # oxlint: react, typescript, oxc
├── index.html                     # Shell: dark default, PWA meta, %BASE_URL% icons
├── package.json / package-lock.json
├── README.md
├── tsconfig.json                  # Project references
├── tsconfig.app.json              # src/ (strict unused checks, react-jsx)
├── tsconfig.node.json             # vite.config.ts
├── vite.config.ts                 # base path, React, VitePWA manifest + Workbox
├── public/
│   ├── favicon.svg
│   └── icons/
│       ├── apple-touch-icon.png   # 180×180
│       ├── icon-180.png
│       ├── icon-192.png
│       └── icon-512.png           # also used as maskable in the manifest
├── scripts/generate-icons.py      # Regenerates the PNGs (needs Pillow)
├── src/
│   ├── main.tsx                   # React root
│   ├── App.tsx                    # Tabs, persistence, theme, list operations
│   ├── index.css                  # Slate Blue tokens + layout
│   ├── components/
│   │   ├── Queue.tsx              # Text tab: review, sms: link or Shortcut batch queue, skip, exclude, mark sent
│   │   ├── Contacts.tsx           # People tab: This List vs All Contacts, CRUD, import, export
│   │   ├── AllContacts.tsx        # All Contacts directory: search, select, add to list
│   │   ├── ImportSheet.tsx        # CSV column-mapping sheet + vCard preview sheet
│   │   ├── ListSwitcher.tsx       # Create / rename / delete / switch preset lists
│   │   ├── TemplateEditor.tsx     # Template + placeholder chips + live preview
│   │   ├── InstallHelp.tsx        # Install steps, sending mode, Shortcut setup, theme switcher
│   │   └── Icons.tsx              # Inline SVG tab and button icons
│   └── lib/
│       ├── types.ts               # AppData, Contact, PresetList, directory, storage keys, defaults
│       ├── storage.ts             # load/save, v2 parse, v1→v2 migration, directory backfill
│       ├── lists.ts               # List CRUD, pending queue, exclude/restore, Shortcut batch queue, progress reset
│       ├── directory.ts           # All Contacts upsert, backfill, add-to-list
│       ├── template.ts            # Placeholder replacement and first-name extraction
│       ├── message.ts             # Per-person Text-tab message overrides
│       ├── sms.ts                 # Phone normalize/display + sms: and Apple Shortcut batch URI builders
│       ├── csv.ts                 # CSV parse, column detect, mapping, export (including Nickname)
│       ├── vcard.ts               # vCard 2.1 / 3.0 / 4.0 parser, including NICKNAME
│       ├── platform.ts            # isIOS / isAndroid / isStandalone
│       └── format.ts              # Initials and avatar color
└── tests/checks.ts                # Assertion suite (lists, migration, CSV, SMS, Shortcuts, batch queue, vCard, directory, first-name templates, nicknames, custom messages, exclude)
```

There is **no** checked-in `manifest.webmanifest` or `sw.js`. `vite-plugin-pwa` emits `dist/manifest.webmanifest`, `dist/sw.js`, `dist/registerSW.js`, and the Workbox runtime during `npm run build`. `registerSW.js` registers `/Personal-Text-App/sw.js` with scope `/Personal-Text-App/`.

---

## 5. Architecture & core features

### UI shell

`src/App.tsx` owns `AppData` in React state. On every change it calls `saveData(data)`. Four tabs:

| Tab label | Internal id | Component | Role |
| --- | --- | --- | --- |
| **Text** | `queue` | `Queue` | Current person, editable message, Text or Queue / Skip / Exclude / Mark as sent, Ready to send batch |
| **People** | `people` | `Contacts` | This List vs All Contacts, add/edit/delete, search, import, export |
| **Template** | `template` | `TemplateEditor` | Shared message and placeholder word |
| **Install** | `install` | `InstallHelp` | Home-screen instructions, Sending mode (Messages app vs Apple Shortcut), Light / Dark / System |

The Text tab badge shows how many people in the **active list** are still in the queue: not sent and not excluded (`pendingCount`). Layout is a locked phone-width column (`.shell { max-width: 430px }`): `html`, `body`, and `#root` stay viewport-sized with no document scroll, only `<main>` scrolls, and the bottom tab bar is a non-scrolling footer with safe-area padding. Switching tabs resets the main scroll position.

### Data model & `localStorage` schema

Defined in `src/lib/types.ts`. Persisted by `src/lib/storage.ts`.

| Key | Constant | Role |
| --- | --- | --- |
| `text-personal:v2` | `STORAGE_KEY` | Current payload |
| `text-personal:v1` | `LEGACY_STORAGE_KEY` | Legacy single-list payload. Left in place after migration as a backup. |

**`Contact`**

```ts
{
  id: string;
  name: string;
  phone: string;
  notes: string;
  messaged: boolean;
  messagedAt: number | null;  // Date.now() when marked sent
  nickname?: string;          // optional greeting name; missing on older payloads
  customMessage?: string;     // optional per-list Text-tab override
}
```

**`PresetList`**

```ts
{
  id: string;
  name: string;
  contacts: Contact[];
  createdAt: number;
  excludedIds: string[];      // people taken out of this list's Text-tab queue
  queuedIds: string[];        // Shortcut-mode Ready to send batch; older payloads → []
}
```

**`AppData` (v2)**

```ts
{
  version: 2;
  template: string;           // shared across all lists
  placeholder: string;        // default "name"
  lists: PresetList[];
  activeListId: string;
  directory: Contact[];       // master all-time All Contacts collection
  theme: 'system' | 'light' | 'dark';  // new installs default to 'dark'
  seenSmsTip: boolean;
  sendMode: 'sms' | 'shortcut';         // default 'sms'; older payloads without this field load as 'sms'
  shortcutName: string;                // default 'Text Personal Send'
}
```

`directory` holds every contact ever added or imported. Entries reuse the `Contact` shape; `messaged` / `messagedAt` on directory rows are unused (sent progress lives on each preset list). People are identified by phone using `phoneKey()` in `src/lib/directory.ts`: `normalizePhone()` from `src/lib/sms.ts`, then digit comparison so `+1 415 555 0142` and `(415) 555-0142` are the same person.

**Defaults** (`emptyData()`): one list named `"My list"` (`DEFAULT_LIST_NAME`), empty `directory`, template:

```
Hi <name>,

I wanted to reach out personally.
```

placeholder `"name"`, theme `"dark"`, `seenSmsTip: false`, `sendMode: "sms"`, `shortcutName: "Text Personal Send"`.

**Load order** (`resolveStoredData` / `loadData`):

1. If `text-personal:v2` parses as an object with a `lists` array → use it (`parseV2`). Invalid `activeListId` falls back to the first list. Empty `lists` becomes a fresh `"My list"`. If `directory` is missing (older v2 payloads), it is backfilled from every contact on every preset list, deduplicated by `phoneKey`. If `directory` is already stored, it is kept and any current list contacts missing from it are upserted in, so All Contacts stays a superset of the lists.
2. Else if `text-personal:v1` parses → `migrateV1`: wrap `contacts` in one list named `"My list"`, copy `template`, `placeholder`, `theme`, `seenSmsTip`, backfill `directory` from those contacts, and default `sendMode` to `'sms'` and `shortcutName` to `'Text Personal Send'`. Persist the v2 copy. **Do not delete** the v1 key.
3. Else start from `emptyData()`.

Corrupt JSON is treated as missing. If `localStorage` throws (quota, private mode), the app keeps running in memory.

Older v2 payloads without `sendMode` or `shortcutName` still load: missing `sendMode` becomes `'sms'`, unknown `sendMode` values become `'sms'`, and a missing `shortcutName` becomes `'Text Personal Send'`. A stored blank Shortcut name is kept so the Install-tab field can be edited; URL building falls back to `'Text Personal Send'` when the name is blank or whitespace.

**v1 shape** (legacy): `{ template, placeholder, theme, seenSmsTip, contacts: Contact[] }` — no `version`, no `lists`.

`parseV2` / `asContact` drop contacts that have neither name nor phone. Theme values other than `light` / `dark` / `system` become `dark`. Older v2 payloads without `customMessage` still load: a missing field means that person uses the live rendered shared template. Older payloads without `nickname` still load: a missing or blank nickname is treated as unset. Older lists without `excludedIds` or `queuedIds` default to `[]`. Unknown, duplicate, sent, or excluded queued ids are dropped on load.

### Exclude from the queue

**Exclude** on the Text tab takes the current person out of the active queue without deleting them from the preset list or All Contacts. The id is stored on that list’s `excludedIds`.

- Pending people are those with `messaged === false` whose id is not in `excludedIds`.
- Excluded people appear in an **Excluded** section styled like **Sent**, with **Restore** to put them back in the queue as not-yet-sent.
- The queue is complete when every person is sent and/or excluded. The Text tab then shows an **Everyone has been texted! 🎉** card with **Start the list over**, and keeps the Sent and Excluded lists visible underneath so people can still be reviewed or restored.
- **Start the list over** / **Reset sent, queued, and excluded** clears sent marks, `queuedIds`, and `excludedIds`.
- Each preset list keeps its own `excludedIds` and `queuedIds`.

### Per-person message overrides

On the **Text** tab the message box is editable. Editing it saves `customMessage` on **that list contact only**. The shared `AppData.template` is never rewritten, and everyone else in the queue keeps using the live rendered template.

- When `customMessage` is unset (`undefined`), the Text tab and the `sms:` link use `personalize(template, name, placeholder, nickname)`.
- When the user edits the message, that text is stored on the contact and persisted in `localStorage` (`text-personal:v2`), so skipping, switching tabs, or reopening the app keeps the customized note.
- If the edited text exactly equals the live rendered template, `customMessage` is cleared.
- **Reset to template** clears `customMessage` for that person and restores the live rendered template.
- Changing the shared template updates people without an override. People with `customMessage` keep their customized text.
- Overrides live on preset-list contacts. All Contacts directory rows do not store a separate message; adding someone from the directory onto a list starts them on the shared template.

### Template & placeholder engine

`src/lib/template.ts` → `personalize(template, name, placeholder = 'name', nickname = '')`.

- Replaces both `<placeholder>` and `{{placeholder}}` with `contact.nickname.trim()` when that nickname is non-empty, otherwise with the stored full name.
- Also replaces first-name tokens: `<first_name>`, `<first name>`, `<firstname>`, `{{first_name}}`, `{{first name}}`, and `{{firstname}}`. Those tokens use the trimmed nickname when present, otherwise `extractFirstName(contact.name)`.
- `<nickname>` and `{{nickname}}` remain supported as an alias with the same nickname → first-name fallback, so an older or hand-typed nickname token still works.
- Matching is **case-insensitive** (`gi`).
- Optional whitespace inside the delimiters is allowed: `< name >`, `{{ NAME }}`, `< first_name >`.
- The placeholder word is regex-escaped. Empty/whitespace placeholder falls back to `name`.
- First-name tokens are built in and stay available even when the user changes the placeholder word.
- The Template tab lets the user change the placeholder word (stored as `AppData.placeholder`) and insert `<first_name>` or the current name token with one-tap chips. A short note says: **If a person has a nickname, it fills in automatically.**
- `templateHasPlaceholder(template, placeholder)` treats a template as personalized when it contains the full-name placeholder, any first-name token, **or** a nickname token, so a `<first_name>`-only or `<nickname>`-only message is not flagged as missing a placeholder.
- Live preview on the Template tab uses the first contact in the active list when that name is a full name, otherwise the sample full name `"Maya Lin"`, so `<first_name>` and `<name>` render differently when no nickname is set. If that contact has a nickname, the preview fills that nickname in automatically.

**First-name extraction** (`extractFirstName(name)`):

- Trims whitespace and returns `""` for empty or whitespace-only names.
- `"Last, First"` format: `"Chen, Sarah"` or `"Chen, Sarah Marie"` → `"Sarah"`.
- Otherwise the first whitespace-delimited token: `"Sarah Chen"` → `"Sarah"`, `"Mary-Jane Watson"` → `"Mary-Jane"`, `"Sarah"` → `"Sarah"`.

Example: template `Hi <NAME> and {{name}}` with name `Maya` becomes `Hi Maya and Maya`. Template `Hey <first_name>!` with name `Maya Lin` becomes `Hey Maya!`. If `Sarah Chen` has nickname `Sare`, both `Hi <name>` and `Hey <first_name>!` become `Hi Sare` / `Hey Sare!`. With no nickname, those templates use `Sarah Chen` and `Sarah`.

Saved templates in `localStorage` are left unchanged; first-name tokens are opt-in.

### SMS link & queue workflow

**Phone normalization** (`src/lib/sms.ts` → `normalizePhone`):

- Trim; keep a leading `+` for international numbers.
- A leading `00` is treated as the international prefix and converted to `+`.
- All other non-digits are stripped.
- Display formatting (`formatPhoneDisplay`): 10-digit → `(415) 555-0142`; 11-digit starting with `1` → `+1 (415) 555-0142`; otherwise the normalized form.

**URI builder** (`buildSmsHref(phone, body, ios)`):

| Platform | Detection (`src/lib/platform.ts`) | URI |
| --- | --- | --- |
| iOS / iPadOS | UA `iPad\|iPhone\|iPod`, or `MacIntel` with `maxTouchPoints > 1` | `sms:NUMBER&body=ENCODED` |
| Android and others | everything else | `sms:NUMBER?body=ENCODED` |

iOS historically wants `&body=` (no `?`). Android wants `?body=`. Body is `encodeURIComponent`’d. Tests lock these two forms.

**Apple Shortcut batch URL** (`buildShortcutBatchUrl(shortcutName, messages)`), used when `sendMode === 'shortcut'`:

```
{"messages":[{"phone":"+1...","body":"..."}, ...]}
```

- `name` is the saved Shortcut name, or `'Text Personal Send'` if that value is blank/whitespace.
- Each `phone` is `normalizePhone()`’d so international `+` numbers survive encoding.
- Each `body` is that person’s `customMessage` when set, otherwise the rendered template.
- `JSON.stringify` plus `encodeURIComponent` keeps multi-line bodies, emojis, and quotes intact.
- If the `input=text` URL is `<= 6000` characters (`SHORTCUT_TEXT_URL_MAX_LENGTH`), launch:
  `shortcuts://run-shortcut?name=...&input=text&text=<encodedJSON>`
- If the batch is larger, copy the same JSON with `navigator.clipboard.writeText` and launch:
  `shortcuts://run-shortcut?name=...&input=clipboard`
- Both paths pass the exact same Shortcut Input. `buildShortcutUrl` is a one-message wrapper around the same schema, used by **Test Shortcut**.
- The Shortcut is expected to **Get Dictionary from Input** → **Get Dictionary Value** `messages` → **Repeat with Each** → read `phone` and `body` from **Repeat Item** → **Send Message** with **Show When Run** off. The Install tab shows a finished-shortcut blueprint using the on-screen Shortcuts wording (`Get dictionary from Shortcut Input`, `Get Value for messages in Dictionary`, indented `Get Value for phone/body in Repeat Item`) and a **Watch out for 3 Shortcuts quirks** callout: both indented blocks must use **Repeat Item**, Send Message must pick variables instead of typing `body`/`phone`, and **Show When Run** must be off.

The Install tab has a **Sending mode** card (Messages app vs Apple Shortcut), an editable Shortcut name, a brief iPhone setup guide with that visual blueprint, and a **Test Shortcut** form that launches the Shortcut with one message: `{"messages":[{"phone":"...","body":"Test from Text Personal"}]}`.

**Queue** (`src/components/Queue.tsx`):

1. Pending people are those with `messaged === false` and not in the list’s `excludedIds`, in list order. In Apple Shortcut mode, people in `queuedIds` leave the review card and appear under **Ready to send**.
2. The focus card shows the current review person (or a chosen “Up next” person via `focusId`).
3. The **Message** box is an editable textarea. It shows that person’s `customMessage` when set, otherwise the live rendered template. Editing it saves a per-person override; **Reset to template** appears with an **Edited** pill while an override is active.
4. In Messages-app mode, **Text {name}** is an `<a href={smsHref}>`. The body is `customMessage` when set, otherwise the rendered template. Clicking it sets `awaitingId` so that when the user returns, a sheet asks **“Did you send the text to {name}?”** with **Not yet** / **Mark as sent**.
5. In Apple Shortcut mode, the primary button is **Queue text for {name}**. It adds the current person to `queuedIds` and advances inside Text Personal. **Skip for now**, **Exclude**, **Mark as sent**, and message editing still work while reviewing. Shortcut mode shows **Sending via Shortcut: {name}** under the button.
6. **Ready to send (N)** lists each queued person with a message snippet and **Remove**, which puts them back in the review queue. **Send all N texts via Shortcut** is available from that section for a partial batch, and from a **Ready to send N texts** card once nobody is left to review.
7. Launching the batch sets a confirmation sheet: **“Did all N texts send?”** with **Yes, mark all N sent** (marks every queued person sent and clears `queuedIds`) and **Not yet, keep queued**.
8. **Skip for now** rotates to the next review person without changing sent flags (only shown when more than one person is still being reviewed).
9. **Exclude** adds the current person to `excludedIds` and moves them into the Excluded section. They stay on the preset list and in All Contacts. Excluding a queued person also drops them from `queuedIds`.
10. **Mark as sent** sets `messaged: true` and `messagedAt: Date.now()` without opening Messages.
11. Sent people can be flipped back with **Not yet**. Excluded people can be put back with **Restore**. **Reset sent, queued, and excluded** / **Start the list over** requires a confirm step and clears sent marks, `queuedIds`, and excluded ids.
12. When nobody is left to review and `queuedIds` is empty, the active contact card is replaced by **Everyone has been texted! 🎉**. The Sent and Excluded lists stay visible below that card.
13. People without a phone cannot be texted or queued; the primary button is disabled (“Add a phone number to text”).
14. Switching back to Messages-app mode ignores the Ready to send UI and treats queued people as still pending, so they can be texted one by one with `sms:` links.

The first-run SMS tip is dismissed by setting `seenSmsTip: true`.

### Preset lists

`src/lib/lists.ts` + `ListSwitcher` on the Text and People tabs.

- **Create** — new empty list, becomes active.
- **Rename** — trims; blank names are ignored.
- **Delete** — empty lists delete immediately; lists with people ask for confirmation. Deleting the last list creates a fresh empty `"My list"`. Deleting the active list activates a neighbour.
- **Switch** — only `activeListId` changes. Each list keeps its own contacts, sent/unsent progress, excluded ids, and Shortcut `queuedIds`.
- The **template and placeholder are shared** across lists.
- Import can create a new list (default name = filename without extension, uniquified with `uniqueListName` → `"Name (2)"`, …), add to the current list, or save to **All Contacts only**.
- Duplicate list names are allowed; ids distinguish them.
- Adding, editing, or importing a person upserts them into `directory` by phone. Removing someone from a list, or deleting a whole list, does **not** remove them from All Contacts.

### All Contacts directory

People tab has a segmented control: **This List** vs **All Contacts** (with counts). The bottom tab bar stays four tabs.

**This List** is the existing per-list editor (add, edit, delete, sent marks, search, import, export). Search matches name, nickname, phone, and notes. When a nickname is saved, contact rows show it as `Sarah Chen · "Sare"`.

**All Contacts** (`src/components/AllContacts.tsx`):

- Search by name, nickname, phone, or notes.
- **Import CSV / .vcf** defaults the preview destination to All Contacts only. The preview sheet still offers “create a new preset list”, “add to the current list”, and “All Contacts only”.
- Re-import (for example an updated iPhone `All Contacts.vcf`) upserts by phone: new people are added, existing people get non-empty name/phone/notes/nickname updates, and duplicates are not created. A re-import with no nickname keeps the saved nickname. Editing a contact in the modal can still clear a nickname. The banner reports how many were new vs already saved / updated.
- Checkboxes plus a sticky **Add to list** / **Clear** bar, or a per-row **Add to list** button. Targets: the active list, another existing list, or a new list. People already on the target list are skipped.
- Add / edit / delete (confirm) a directory person. Editing updates matching people on preset lists. Deleting from All Contacts also removes that phone from every list, so the next load does not put them back.
- Export writes `All Contacts.csv` (`name,phone,notes,nickname`).

The PWA cannot read the phone address book directly. After you add people on the iPhone, export Contacts again and import the new `.vcf`. Re-import is safe: All Contacts keeps one row per phone number.

### Imports (Airtable CSV & iPhone `.vcf`)

People tab → **Import CSV / .vcf**. File input accepts `.csv,.vcf,.vcard,text/csv,text/vcard,text/x-vcard`. Detection: filename `/\.(vcf|vcard)$/i`, MIME containing `vcard`, or `looksLikeVCard` (`BEGIN:VCARD` in the first 2000 characters). Files are read as text in the browser (`FileReader`); nothing is uploaded.

#### CSV (`src/lib/csv.ts` + `ImportSheet`)

1. Strip BOM, detect delimiter from the first non-empty line (`,` / `;` / tab, ignoring quoted sections).
2. Parse quoted fields, `""` escapes, CRLF.
3. Treat the first row as a header unless it looks like data (phone-like cell and no known header names).
4. **Auto-detect mapping** (`detectMapping`):
   - Phone: header score — mobile/cell/cellphone/sms/text = 5, phone/telephone/tel/whatsapp = 4, number/phone number/contact number = 3. Headers about type/carrier/opt/consent/verified/status/country code score 0. Tie-break by how phone-like the values are (`looksLikePhone`: 7–15 digits, no letters except a trailing extension, not an ISO date). If the header match is weak (`bestRatio < 0.3`) or missing, sniff columns whose values are ≥ 60% phone-like.
   - Name: prefer a full-name header (`name`, `full name`, `contact name`, …) when that column has values **or** there is no first-name column. Otherwise use First + Last (`first name` / `firstname` / `given name` / … and `last name` / `surname` / …). If no header match, sniff the first non-phone column whose values look like names.
   - Notes: `note(s)`, `comment(s)`, `memo`, `remark(s)`.
   - Nickname (optional): `nickname`, `nick`, `nick name`, `preferred name`, `preferred`, `goes by`, `short name`, `alias`. If `preferred name` is the only name-like column, it stays the name column instead of being treated as a nickname.
5. **Import Preview sheet** lets the user override name mode (one column vs first + last), phone column, optional notes column, optional nickname column, and destination (new list vs current list vs All Contacts only). Preview shows the first three mapped people, including nicknames when present.
6. **Rows without a phone are skipped.** Extra columns (Airtable Record ID, Email, Status, City, Tags, …) are ignored; the sheet reports how many columns were ignored.
7. Phones are stored **as written** in the file; normalization happens later when building the `sms:` link.

Export writes `name,phone,notes,nickname` CSV named after the current list, or `All Contacts.csv` from the All Contacts view.

Imported people are upserted into `directory` even when the destination is a preset list. Adding to a list skips phones already on that list.

#### iPhone `.vcf` (`src/lib/vcard.ts` + `VcardImportSheet`)

In-app hint: Contacts → Lists → touch and hold a list → Export → Save to Files, then pick the `.vcf`.

Parser supports vCard **2.1, 3.0, and 4.0**:

- Unfold folded lines (newline + space/tab).
- Quoted-printable (`ENCODING=QUOTED-PRINTABLE` or bare `QUOTED-PRINTABLE`), including `=` soft line breaks; UTF-8 decode with Latin-1 fallback.
- Apple grouped properties: `item1.TEL` plus `item1.X-ABLabel` (`_$!<Mobile>!$_` wrappers stripped).
- vCard 4 `tel:` URIs and percent-encoding.
- Escapes: `\n`, `\,`, `\;`, `\\`.
- Name: `FN`, else structured `N` (prefix given additional family suffix), else `ORG`.
- Nickname from `NICKNAME`, including Apple `itemN.NICKNAME`. Folded lines, quoted-printable / UTF-8, and `\,` / `\n` unescaping are handled. If the value is comma-separated, the first non-empty trimmed nickname is kept.
- Notes from `NOTE`.
- **Phone-type priority** (`scorePhone`): `iphone` 50, `cell`/`mobile` 40, unlabeled 10, `home`/`work` 5, `fax` 0. `pref` adds 5. Non-fax numbers are preferred; a fax-only contact is still imported. Numbers need at least 3 digits.
- Contacts with no usable phone are skipped and counted in the preview.

The vCard preview sheet has no column mapping (vCards are already structured). Destination is the same: new list, current list, or All Contacts only. Re-importing an updated iPhone export is the supported way to pick up contacts added on the phone later.

### Theming (Slate Blue)

Dark mode is the default for new users (`emptyData().theme === 'dark'`, `index.html` has `data-theme="dark"` and `theme-color` `#0b0f17`). The Install tab Appearance control offers **System**, **Light**, and **Dark**. Preference is stored on `AppData.theme`.

`applyTheme` in `App.tsx` sets `document.documentElement` `data-theme` and updates every `meta[name="theme-color"]`:

- Dark resolved: `#0b0f17`
- Light resolved: `#f4f7fb`

When theme is `system`, a `prefers-color-scheme` listener re-applies colors.

CSS custom properties in `src/index.css`:

**Shared (`:root` defaults = dark)**

| Variable | Value |
| --- | --- |
| `--bg` | `#0b0f17` |
| `--bg-elev` | `#151c28` |
| `--ink` | `#f1f5f9` |
| `--ink-soft` | `#94a3b8` |
| `--line` | `#263244` |
| `--accent` | `#3b82f6` |
| `--accent-ink` | `#ffffff` |
| `--accent-soft` | `#172554` |
| `--danger` | `#fca5a5` |
| `--danger-soft` | `#3f1d24` |
| `--sent` | `#60a5fa` |
| `--sent-soft` | `#172554` |
| `--warn` | `#fdba74` |
| `--shadow` | `0 12px 32px rgba(0, 0, 0, 0.4)` |
| `--radius` | `18px` |
| `--tabbar-h` | `64px` |
| `--font` | `"SF Pro Text", "Segoe UI", system-ui, -apple-system, sans-serif` |

**Light** (`:root[data-theme="light"]`, and `:root[data-theme="system"]` under `prefers-color-scheme: light`)

| Variable | Value |
| --- | --- |
| `--bg` | `#f4f7fb` |
| `--bg-elev` | `#ffffff` |
| `--ink` | `#0f172a` |
| `--ink-soft` | `#475569` |
| `--line` | `#dbe3ee` |
| `--accent` | `#2563eb` |
| `--accent-ink` | `#ffffff` |
| `--accent-soft` | `#dbeafe` |
| `--danger` | `#b42318` |
| `--danger-soft` | `#fde8e6` |
| `--sent` | `#047857` |
| `--sent-soft` | `#d1fae5` |
| `--warn` | `#9a3412` |
| `--shadow` | `0 12px 32px rgba(15, 23, 42, 0.08)` |

`:root[data-theme="dark"]` repeats the dark palette. `--radius`, `--tabbar-h`, and `--font` stay the same in both themes.

**PWA chrome**

- Manifest (`vite.config.ts`): `theme_color` and `background_color` `#0b0f17`, `display: standalone`, `orientation: portrait`, `start_url` and `scope` `/Personal-Text-App/`.
- Icons: slate `#0b0f17` background, light bubble, blue bars. Regenerated with `python3 scripts/generate-icons.py` (Pillow). Favicon is `public/favicon.svg`.
- Runtime `theme-color` follows the resolved light/dark theme as above. The static HTML/manifest colors stay on the dark default.

---

## 6. GitHub Pages deployment

### Base path `/Personal-Text-App/`

This is a **project** Pages site (`https://dbjeng.github.io/Personal-Text-App/`), so the app is not served from `/`. The same prefix must stay aligned in every place that emits a URL:

| Location | What must use `/Personal-Text-App/` |
| --- | --- |
| `vite.config.ts` | `const base = '/Personal-Text-App/'` and Vite `base` |
| `vite.config.ts` manifest | `start_url: base`, `scope: base`, icon `src: \`${base}icons/...\`` |
| `vite.config.ts` Workbox | `navigateFallback: \`${base}index.html\`` |
| `index.html` | Icon links use `%BASE_URL%icons/...` (Vite substitutes `base`) |
| Generated `dist/manifest.webmanifest` | `start_url`, `scope`, icon paths |
| Generated `dist/registerSW.js` | Registers `/Personal-Text-App/sw.js` with scope `/Personal-Text-App/` |
| Generated `dist/sw.js` | Navigation fallback is `/Personal-Text-App/index.html` |

If the repo is renamed, update `base` in `vite.config.ts` and re-check the built `dist/index.html` and `dist/manifest.webmanifest`. `index.html` icon hrefs follow `%BASE_URL%` automatically.

### Workflow: `.github/workflows/deploy.yml`

On **push to `main`** and on **`workflow_dispatch`**:

1. **build** job (`ubuntu-latest`): checkout → Node 22 with npm cache → `npm ci` → `npm run build` → `actions/configure-pages@v5` → upload `dist/` with `actions/upload-pages-artifact@v3`.
2. **deploy** job: `actions/deploy-pages@v4` into the `github-pages` environment.

Permissions: `contents: read`, `pages: write`, `id-token: write`. Concurrency group `pages` with `cancel-in-progress: false`.

The workflow does **not** run `npm test`. Run tests locally (or add a CI job) before merging.

### Required repo setting: Source = GitHub Actions

GitHub Pages can publish from a branch, from `/docs`, or from a GitHub Actions artifact. This project uses the Actions path (`upload-pages-artifact` + `deploy-pages`).

**What “Source: GitHub Actions” means:** In the repository, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**. That tells GitHub to publish the artifact uploaded by the deploy workflow.

Without that setting, the workflow can still run, but Pages will not serve the uploaded `dist/` artifact. After the setting is saved, a successful run of **Deploy to GitHub Pages** publishes [https://dbjeng.github.io/Personal-Text-App/](https://dbjeng.github.io/Personal-Text-App/).

To redeploy without a new commit: **Actions → Deploy to GitHub Pages → Run workflow**.

---

## 7. AI handoff notes & conventions

Guardrails for the next assistant or contributor:

1. **`localStorage` compatibility.** Current key is `text-personal:v2`. Legacy `text-personal:v1` must still migrate, and the v1 key should stay as a backup unless the user asks to remove it. Older v2 payloads without `directory` must backfill All Contacts from the preset lists. If you change the schema, bump the version, add a migration, keep reading older keys, and extend `tests/checks.ts`. Do not silently drop lists, sent flags, template, theme, or directory people.

2. **Keep `/Personal-Text-App/` aligned.** Vite `base`, manifest `start_url` / `scope` / icons, Workbox `navigateFallback`, and HTML `%BASE_URL%` icon links must agree. After path changes, inspect `dist/index.html` and `dist/manifest.webmanifest`.

3. **Preserve iOS Safari standalone PWA ergonomics.** Keep `viewport-fit=cover`, safe-area padding, `apple-mobile-web-app-*` meta tags, apple-touch-icon, and the 430px phone column. Test Add to Home Screen in Safari, not only desktop Chrome.

4. **Preserve `sms:` behavior, and keep Shortcut mode optional.** Default `sendMode` is `'sms'`. iOS: `sms:NUMBER&body=...`. Android/others: `sms:NUMBER?body=...`. Keep `isIOS()` iPadOS detection. Messages-app mode stays one-by-one. When `sendMode` is `'shortcut'`, review stays inside Text Personal; **Send all N texts via Shortcut** must launch `shortcuts://run-shortcut?...` with URI-encoded JSON `{"messages":[{"phone","body"}, ...]}` (`input=text` at `<= 6000` URL characters, otherwise clipboard + `input=clipboard`). Keep the return-to-app confirmation (**Did you send…?** in SMS mode, **Did all N texts send?** in Shortcut mode). Do not mark anyone sent solely because a link was tapped.

5. **Stay client-only unless asked.** Do not add a backend, accounts, analytics/telemetry, or an SMS gateway. Shortcut-mode batch send is the user-requested path: Text Personal still never sends a text itself; Apple Shortcuts does, after the user taps **Send all**. Contact data stays in `localStorage`.

6. **Imports.** Keep CSV column auto-detect + preview overrides (including optional Nickname), skip rows/contacts without phones, and vCard handling for folded lines, quoted-printable, Apple `itemN.TEL` / `itemN.NICKNAME` / `X-ABLabel`, and phone-type priority. Do not require a rigid `name,phone` header.

7. **Theme.** New users default to dark Slate Blue. Keep the Install-tab System / Light / Dark control and `theme-color` sync. If you change palette tokens, update `src/index.css`, `index.html` theme-color, the VitePWA manifest colors, and the icon generator together.

8. **Verify every change.** Always run:

   ```bash
   npm test
   npm run build
   ```

   `npm run build` typechecks (`tsc -b`) and produces the Pages artifact. Also run `npm run lint` when touching TS/TSX. There is no automated UI test suite; click through Text / People / Template / Install, list switching, This List vs All Contacts, CSV and `.vcf` import preview, and theme switching when those areas change.

9. **Do not commit** `node_modules/`, `dist/`, or secrets. The app has no API keys.

10. **Product copy.** The app name in the UI is **Text Personal**. The GitHub repo is **Personal-Text-App**. Keep the “you send it yourself” messaging on the Text tip, Template lede, and Install tab.

11. **Keep the Development History up to date.** Whenever a new feature, UX change, or bug fix PR is created, append a concise chronological entry to the **Development History** section noting the date, PR/change, motivation, and verification.

---

## 8. Development History & AI-Assisted Engineering Log

This section is a running record of how Text Personal was designed, implemented, checked, and revised. It is written for a later contributor and for anyone reviewing the project as engineering work.

### How this app was built (human–AI workflow)

- **Product direction stayed with the repository owner.** Scope, platform constraints, and ship decisions were set in conversation: a phone-installable client-only PWA, `localStorage` instead of a backend, native `sms:` links as the default send path, optional Apple Shortcuts on iPhone, GitHub Pages for static hosting, and Slate Blue as the visual system. iPhone install and layout behavior were treated as product requirements, not desktop-only polish.
- **Implementation landed as scoped pull requests.** Cloud agents implemented PR [#1](https://github.com/dbjeng/Personal-Text-App/pull/1) through PR [#9](https://github.com/dbjeng/Personal-Text-App/pull/9) against `main`. Each change ran `npm test` (`tests/checks.ts`, executed with `tsx`) and `npm run build`. UI pull requests were also checked in headless Chrome at **390×844**. The assertion suite grew from **107** checks at the first merge to **330** after PR #9.
- **Later UX work followed real phone use.** After the PWA was on GitHub Pages, follow-up tasks fixed iPhone Safari / Home Screen layout (floating tab bar, then rubber-band overscroll moving that bar), added first-name greetings and per-person Text-tab edits, and changed Apple Shortcut mode from one-person app switching to in-app review followed by one batch send. The Shortcut setup guide was rewritten to call out Shortcuts’ variable auto-chaining (`Dictionary Value` vs `Repeat Item`).

### Development History

Dates below follow the repository’s Pacific commit and merge timestamps. Test counts are `npm test` results recorded on the pull request or re-run from that merge commit.

| Date | Milestone | What changed and why | Verification |
| --- | --- | --- | --- |
| Dec 26–28, 2026 | Core PWA before the GitHub repo | A Vite + React + TypeScript PWA was built as a zero-backend, phone-installable app for personalized texts. It stored state in `localStorage` (`text-personal:v1`, later `text-personal:v2`), filled `<name>` / `{{name}}` templates, opened native `sms:` links one person at a time, and imported people from Airtable CSV or an iPhone `.vcf`. The PWA cannot read the phone address book (iOS Safari does not offer a Contact Picker), so Contacts export → `.vcf` import is the supported path. Source files from that build are dated Dec 26; the complete tree was later uploaded as `text-personal-src.tar.gz`. | The uploaded tree was described as a complete tested PWA. No GitHub commit exists for this pre-repo stage. |
| Dec 28, 2026 | Repository created; Slate Blue theme and GitHub Pages launch ([PR #1](https://github.com/dbjeng/Personal-Text-App/pull/1)) | `dbjeng/Personal-Text-App` was created and the tarball was imported. The earlier teal palette (`#0f6e62`) was replaced with **Slate Blue**, dark mode became the default for new users, and Light / Dark / System stayed on the Install tab. The app was configured for the project site `https://dbjeng.github.io/Personal-Text-App/` with Vite `base: '/Personal-Text-App/'` and a GitHub Actions workflow that builds and deploys `dist/` on push to `main`. Static GitHub Pages hosting kept the app independent of a paid backend or user accounts. | `npm test` — 107 passed. `npm run build`. Production preview of dark/light Slate Blue, tabs, and theme switching. Pages **Source** set to **GitHub Actions**. |
| Dec 28, 2026 | Cold-start handoff README ([PR #2](https://github.com/dbjeng/Personal-Text-App/pull/2)) | The short README was replaced with an architecture guide: product constraints, `localStorage` schema and v1→v2 migration, CSV/vCard parsing rules, Slate Blue CSS tokens, `/Personal-Text-App/` path alignment, and GitHub Pages settings, so another assistant or developer can continue without prior chat context. | `npm test` — 107 passed. `npm run build`. README-only change. |
| Dec 28, 2026 | iPhone tab bar pinned; empty-state spacing ([PR #3](https://github.com/dbjeng/Personal-Text-App/pull/3)) | On iPhone Safari and the Home Screen PWA the bottom tab bar was not staying at the viewport bottom. The bar was pinned with `position: fixed`, `100dvh`, and safe-area padding. Empty-state button spacing on the Text tab was increased to 14px. | `npm test` — 107 passed. Headless Chrome at 390×844: tab bar at the viewport bottom on all four tabs, short and tall content. |
| Dec 28, 2026 | Persistent All Contacts directory ([PR #4](https://github.com/dbjeng/Personal-Text-App/pull/4)) | Added an all-time **All Contacts** directory, backfilled from existing lists and deduplicated by phone, so an updated iPhone `.vcf` can be re-imported without duplicates. People can be multi-selected and added onto a preset list. | `npm test` — 137 passed. `npm run build`. Headless Chrome at 390×844, Slate Blue dark mode. |
| Dec 28, 2026 | First-name template engine ([PR #5](https://github.com/dbjeng/Personal-Text-App/pull/5)) | Imported full names needed a first-name greeting. Added `extractFirstName()` (`"Sarah Chen"` and `"Chen, Sarah"` → `"Sarah"`), `<first_name>` / `{{first_name}}` placeholders, and one-tap Template-tab insert chips. Saved templates were left unchanged. | `npm test` — 172 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844. |
| Dec 28, 2026 | Per-person Text-tab edits, Exclude, finished-state review ([PR #6](https://github.com/dbjeng/Personal-Text-App/pull/6)) | The Text-tab message became editable per person (`customMessage`) without rewriting the shared template. **Exclude** removes someone from the queue without deleting them; **Restore** puts them back. When the queue is done, **Everyone has been texted! 🎉** keeps Sent and Excluded lists visible. | `npm test` — 232 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844. |
| Dec 28–29, 2026 | Locked app shell for iOS overscroll ([PR #7](https://github.com/dbjeng/Personal-Text-App/pull/7)) | Rubber-band pulling past the bottom of the iPhone screen dragged the fixed tab bar upward. The document was locked to the viewport (`100dvh`, `overflow: hidden`, `overscroll-behavior: none`). Only `<main>` scrolls; the tab bar is a non-scrolling footer. | `npm test` — 232 passed. Headless Chrome at 390×844: document height equals the viewport; `<main>` scrolls; tab bar stays at the bottom on all four tabs. |
| Dec 29, 2026 | Optional Apple Shortcut sending ([PR #8](https://github.com/dbjeng/Personal-Text-App/pull/8)) | A web app cannot silently send SMS, and the product stayed off SMS gateways. Default sending remained native `sms:` links. An optional iPhone **Apple Shortcut** mode was added: `sendMode` / `shortcutName` persist on `text-personal:v2`, and **Text** opens `shortcuts://run-shortcut?...` with JSON `{"phone","body"}` so a user-built Shortcut can send from the phone’s own number. The **Did you send the text?** confirmation stayed in place. | `npm test` — 272 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844. |
| Dec 29, 2026 | Shortcut review-then-batch-send ([PR #9](https://github.com/dbjeng/Personal-Text-App/pull/9)) | One-person Shortcut launches forced an app switch for every contact. Shortcut mode now queues people in Text Personal (`queuedIds`), then **Send all N texts via Shortcut** launches once with `{"messages":[{"phone","body"}, ...]}`. URLs at or under 6,000 characters use `input=text`; longer batches copy the JSON and launch `input=clipboard`. The Install setup guide was rewritten so Shortcuts does not auto-chain the wrong variable. Messages-app mode stayed one-by-one. | `npm test` — 330 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844. |
| Dec 29, 2026 | Development history log ([PR #10](https://github.com/dbjeng/Personal-Text-App/pull/10)) | Added this section so the repository keeps a dated record of product decisions, pull requests, and verification. Future feature, UX, and bug-fix PRs should append a row here. | `npm test` — 330 passed. `npm run build`. README-only change. |
| Dec 29, 2026 | Clearer Apple Shortcut setup guide ([PR #11](https://github.com/dbjeng/Personal-Text-App/pull/11)) | After live iPhone Shortcuts testing, the Install tab guide was rewritten so the finished shortcut is easier to match on the first try. The long numbered steps became a brief create-and-add-6-actions line, an indented visual block blueprint using the on-screen Shortcuts wording and Slate Blue variable pills, and a **Watch out for 3 Shortcuts quirks** callout for `Repeat Item`, Select Variable, and **Show When Run**. | `npm test` — 344 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844, Slate Blue dark mode. |
| Dec 29, 2026 | Importable and editable nicknames ([PR #12](https://github.com/dbjeng/Personal-Text-App/pull/12)) | People often go by a nickname that is not their legal first name. Contacts now store an optional `nickname` on preset lists and All Contacts, imported from iPhone `.vcf` `NICKNAME` and from CSV/Airtable nickname columns, editable in the Add/Edit modal, and searchable. Templates keep the existing `<name>` and `<first_name>` chips; a saved nickname fills those placeholders automatically, and `<nickname>` remains an alias with a first-name fallback. | `npm test` — 413 passed. `npm run lint`. `npm run build`. Headless Chrome at 390×844, Slate Blue dark mode. |

When a later pull request changes behavior, append a row here with the date, PR link, motivation, and the `npm test` / build / viewport checks that were run.

---

## Tests

`tests/checks.ts` is a single script of named assertions (lists, v1→v2 migration, Airtable-style CSV, SMS URIs, Apple Shortcut batch URLs, Shortcut queue/unqueue, vCard, All Contacts directory, first-name placeholders, nicknames, per-person custom messages, exclude/restore, sending-mode persistence, Text-tab Shortcut rendering). `npm test` exits non-zero on failure.

Coverage includes: per-list progress, last-list delete, migration preference of v2 over v1, corrupt storage fallback, Airtable extra-column ignore and blank-phone skip, mobile-over-home phone headers, semicolon CSV, iOS vs Android `sms:` strings, Apple Shortcut batch URL encoding (one message and many, newlines, emojis, quotes, international `+` numbers, blank-name fallback, clipboard threshold), Shortcut-mode queue/unqueue, batch confirmation marking every queued person sent, switching back to `sms` mode, `queuedIds` persistence, Apple vCard mobile/iPhone preference, folded lines, quoted-printable, vCard 4 `tel:` URIs, vCard `NICKNAME` (including `itemN.NICKNAME`, folded lines, quoted-printable, and comma-separated values), CSV nickname column auto-detect and export, v2 directory backfill, vCard/CSV re-import dedupe, All Contacts nickname preservation on re-import and explicit clearing on edit, All Contacts persistence after list removal, adding directory people onto a list without duplicating members, `extractFirstName` (`Last, First`, hyphenated names, empty input), first-name token rendering (`<first_name>`, `<first name>`, `<firstname>`, `{{...}}`, mixed with `<name>`, case-insensitivity), automatic nickname fill-in for `<name>` and `<first_name>`, `<nickname>` alias rendering with a saved nickname and first-name fallback, placeholder detection that treats `<first_name>` and `<nickname>` as personalized, nickname `localStorage` persistence, per-person `customMessage` overrides (edit one contact without changing the template or other people, `sms:` body, reset to template, template changes, and `localStorage` persistence), exclude/restore (queue removal without deleting the contact, persistence, completion when everyone is sent or excluded, and reset), `sendMode` / `shortcutName` defaults and persistence, Text-tab rendering that queues people in Shortcut mode and keeps `sms:` links in Messages-app mode, and Install-tab rendering of the Shortcut finished-block blueprint and quirks callout.

---

## Icons

```bash
python3 scripts/generate-icons.py
```

Writes `public/icons/icon-180.png`, `apple-touch-icon.png`, `icon-192.png`, and `icon-512.png`.
