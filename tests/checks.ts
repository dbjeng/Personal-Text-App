import {
  appendToList,
  createList,
  deleteList,
  excludeContact,
  markQueuedSent,
  pendingCount,
  queueContact,
  queueIsComplete,
  renameList,
  resetListProgress,
  restoreContact,
  reviewContacts,
  setActiveContacts,
  setListContacts,
  switchList,
  unqueueContact,
} from '../src/lib/lists';
import {
  hasCustomMessage,
  messageForContact,
  resetContactMessage,
  setContactMessage,
  withCustomMessage,
} from '../src/lib/message';
import { loadData, migrateV1, parseV2, resolveStoredData, saveData } from '../src/lib/storage';
import { emptyData, newContact, STORAGE_KEY, type AppData } from '../src/lib/types';
import {
  addDirectoryContactsToList,
  backfillDirectory,
  contactsNotAlreadyOnList,
  phoneKey,
  setDirectoryNickname,
  updateDirectoryContact,
  upsertAppDirectory,
  upsertDirectory,
} from '../src/lib/directory';
import {
  applyMapping,
  contactsToCsv,
  detectMapping,
  listNameFromFilename,
  parseContactsCsv,
  parseCsvTable,
} from '../src/lib/csv';
import {
  extractFirstName,
  personalize,
  templateHasPlaceholder,
  templatePreviewContact,
  templatePreviewName,
} from '../src/lib/template';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Queue } from '../src/components/Queue';
import { TemplateEditor } from '../src/components/TemplateEditor';
import { InstallHelp } from '../src/components/InstallHelp';
import {
  buildShortcutBatchPayload,
  buildShortcutBatchUrl,
  buildShortcutUrl,
  buildSmsHref,
  resolveShortcutName,
  SHORTCUT_TEXT_URL_MAX_LENGTH,
} from '../src/lib/sms';
import { DEFAULT_SHORTCUT_NAME } from '../src/lib/types';
import { messageSnippet } from '../src/lib/format';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
  } else {
    failures.push(name);
    console.error('FAIL', name, detail ?? '');
  }
}

function eq(name: string, actual: unknown, expected: unknown) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
}

// ---------- Preset lists ----------
{
  let data: AppData = emptyData();
  eq('starts with one default list', data.lists.length, 1);
  const defaultId = data.activeListId;

  data = setActiveContacts(data, [
    newContact({ name: 'Maya', phone: '4155550142', messaged: true, messagedAt: 1 }),
    newContact({ name: 'Jordan', phone: '3125550198' }),
  ]);
  data = createList(data, 'Volunteers');
  check('create list switches to it', data.lists.find((l) => l.id === data.activeListId)?.name === 'Volunteers');
  eq('new list starts empty', data.lists.find((l) => l.id === data.activeListId)?.contacts.length, 0);
  const volunteersId = data.activeListId;

  data = setActiveContacts(data, [
    newContact({ name: 'Priya', phone: '2065550107', messaged: true, messagedAt: 2 }),
    newContact({ name: 'Sam', phone: '2065550108' }),
    newContact({ name: 'Lee', phone: '2065550109' }),
  ]);

  data = switchList(data, defaultId);
  eq('switching back shows original contacts', data.lists.find((l) => l.id === data.activeListId)?.contacts.map((c) => c.name), ['Maya', 'Jordan']);
  const original = data.lists.find((l) => l.id === defaultId)!;
  eq('original list keeps its own sent progress', original.contacts.map((c) => c.messaged), [true, false]);
  eq('original pending count', pendingCount(original), 1);

  const volunteers = data.lists.find((l) => l.id === volunteersId)!;
  eq('other list keeps its own sent progress', volunteers.contacts.map((c) => c.messaged), [true, false, false]);
  eq('other list pending count', pendingCount(volunteers), 2);

  data = renameList(data, volunteersId, '  Spring volunteers ');
  eq('rename trims and applies', data.lists.find((l) => l.id === volunteersId)?.name, 'Spring volunteers');
  data = renameList(data, volunteersId, '   ');
  eq('blank rename ignored', data.lists.find((l) => l.id === volunteersId)?.name, 'Spring volunteers');

  data = switchList(data, volunteersId);
  data = deleteList(data, volunteersId);
  eq('delete removes list', data.lists.length, 1);
  eq('deleting active list activates a neighbour', data.activeListId, defaultId);
  eq('remaining list intact', data.lists[0].contacts.length, 2);

  data = deleteList(data, defaultId);
  eq('deleting last list leaves a fresh empty list', data.lists.length, 1);
  eq('fresh list is empty', data.lists[0].contacts.length, 0);
  eq('fresh list is active', data.activeListId, data.lists[0].id);

  data = createList(data, 'Gala');
  data = createList(data, 'Gala');
  eq('duplicate names allowed as separate lists', data.lists.filter((l) => l.name === 'Gala').length, 2);
}

// ---------- v1 -> v2 migration ----------
{
  const v1 = JSON.stringify({
    template: 'Hello <name>!',
    placeholder: 'name',
    theme: 'dark',
    seenSmsTip: true,
    contacts: [
      { id: 'a', name: 'Maya Chen', phone: '+1 415 555 0142', notes: 'Fundraiser', messaged: true, messagedAt: 123 },
      { id: 'b', name: 'Jordan Alvarez', phone: '312-555-0198', notes: '', messaged: false, messagedAt: null },
    ],
  });

  const migrated = migrateV1(v1)!;
  eq('migration version', migrated.version, 2);
  eq('migration creates one default list', migrated.lists.length, 1);
  eq('default list name', migrated.lists[0].name, 'My list');
  eq('default list is active', migrated.activeListId, migrated.lists[0].id);
  eq('contacts preserved', migrated.lists[0].contacts.map((c) => c.name), ['Maya Chen', 'Jordan Alvarez']);
  eq('sent progress preserved', migrated.lists[0].contacts[0].messaged, true);
  eq('messagedAt preserved', migrated.lists[0].contacts[0].messagedAt, 123);
  eq('notes preserved', migrated.lists[0].contacts[0].notes, 'Fundraiser');
  eq('template preserved', migrated.template, 'Hello <name>!');
  eq('theme preserved', migrated.theme, 'dark');
  eq('tip flag preserved', migrated.seenSmsTip, true);

  const fromV1Only = resolveStoredData(null, v1);
  check('load migrates when only v1 exists', fromV1Only.migratedFromV1);
  eq('loaded migrated contacts', fromV1Only.data.lists[0].contacts.length, 2);

  // Once v2 exists, it wins and v1 is not re-migrated.
  let v2data = fromV1Only.data;
  v2data = createList(v2data, 'Second list');
  const fromBoth = resolveStoredData(JSON.stringify(v2data), v1);
  check('v2 preferred over v1', !fromBoth.migratedFromV1);
  eq('v2 lists kept', fromBoth.data.lists.length, 2);
  eq('v2 active list kept', fromBoth.data.activeListId, v2data.activeListId);

  const fresh = resolveStoredData(null, null);
  check('fresh install not marked migrated', !fresh.migratedFromV1);
  eq('fresh install has one list', fresh.data.lists.length, 1);
  eq('fresh install defaults to dark theme', fresh.data.theme, 'dark');
  eq('empty data defaults to dark theme', emptyData().theme, 'dark');

  eq('corrupt v2 falls back to v1', resolveStoredData('{not json', v1).data.lists[0].contacts.length, 2);
  eq('corrupt everything gives empty data', resolveStoredData('nope', 'nope').data.lists[0].contacts.length, 0);

  // Round trip through v2 parser keeps lists and progress.
  const roundTrip = parseV2(JSON.stringify(v2data))!;
  eq('v2 round trip lists', roundTrip.lists.map((l) => l.name), ['My list', 'Second list']);
  eq('v2 round trip progress', roundTrip.lists[0].contacts[0].messaged, true);

  // Bad activeListId falls back to first list.
  const badActive = parseV2(JSON.stringify({ ...v2data, activeListId: 'missing' }))!;
  eq('invalid active list falls back', badActive.activeListId, badActive.lists[0].id);

  // appendToList targets a specific list only.
  const appended = appendToList(v2data, v2data.lists[0].id, [newContact({ name: 'New', phone: '5551234567' })]);
  eq('append adds to target list', appended.lists[0].contacts.length, 3);
  eq('append leaves other list alone', appended.lists[1].contacts.length, 0);
}

// ---------- Airtable-style CSV ----------
{
  const airtable = [
    'Record ID,First Name,Last Name,Email,Status,Cell Phone,City,State,Zip,Tags,Assigned To,Last Contacted,Notes,Donation Total,Event',
    'recAAA111,Maya,Chen,maya@example.com,Confirmed,(415) 555-0142,Oakland,CA,94607,"vip, donor",Alex,2026-01-15,"Prefers texts",250,Gala',
    'recBBB222,Jordan,Alvarez,jordan@example.com,Invited,+1 312-555-0198,Chicago,IL,60601,donor,Sam,2026-02-01,,100,Gala',
    'recCCC333,Sam,Okonkwo,sam@example.com,Invited,,London,,,new,Sam,,,0,Gala',
    'recDDD444,Priya,Shah,priya@example.com,Confirmed,206.555.0107,Seattle,WA,98101,,Alex,2026-03-03,"Allergic to peanuts, bring alt",75,Gala',
    'recEEE555,Lee,Park,lee@example.com,Declined,   ,Portland,OR,97201,,Alex,,,0,Gala',
  ].join('\n');

  const table = parseCsvTable('\uFEFF' + airtable);
  check('header detected', table.hasHeader);
  eq('column count', table.headers.length, 15);
  eq('row count', table.rows.length, 5);

  const mapping = detectMapping(table);
  eq('detects split first name', mapping.nameMode, 'split');
  eq('first name column', table.headers[mapping.firstNameColumn ?? -1], 'First Name');
  eq('last name column', table.headers[mapping.lastNameColumn ?? -1], 'Last Name');
  eq('cell phone column', table.headers[mapping.phoneColumn ?? -1], 'Cell Phone');
  eq('notes column', table.headers[mapping.notesColumn ?? -1], 'Notes');

  const result = applyMapping(table, mapping);
  eq('imports rows with phone', result.contacts.map((c) => c.name), ['Maya Chen', 'Jordan Alvarez', 'Priya Shah']);
  eq('phones kept as written', result.contacts.map((c) => c.phone), ['(415) 555-0142', '+1 312-555-0198', '206.555.0107']);
  eq('notes imported', result.contacts[0].notes, 'Prefers texts');
  eq('quoted comma in notes preserved', result.contacts[2].notes, 'Allergic to peanuts, bring alt');
  eq('skips blank-phone rows', result.skippedNoPhone, 2);
  eq('ignored other columns', result.ignoredColumns, 11);
  eq('used columns', result.usedColumns.length, 4);

  // Full Name preferred over First/Last when both exist.
  const both = parseCsvTable('Full Name,First Name,Last Name,Mobile #\n"Chen, Maya",Maya,Chen,4155550142');
  const bothMap = detectMapping(both);
  eq('full name preferred', bothMap.nameMode, 'single');
  eq('full name column', both.headers[bothMap.nameColumn ?? -1], 'Full Name');
  eq('full name value', applyMapping(both, bothMap).contacts[0].name, 'Chen, Maya');

  // Unusual phone header: sniff values.
  const sniff = parseCsvTable(
    'Name,Reach me at,Company,Joined\nMaya Chen,+44 20 7946 0958,Acme,2025-04-01\nJordan Alvarez,(312) 555-0198,Beta,2025-05-02\nPriya Shah,206-555-0107,Gamma,2025-06-03',
  );
  const sniffMap = detectMapping(sniff);
  eq('sniffs phone column by values', sniff.headers[sniffMap.phoneColumn ?? -1], 'Reach me at');
  eq('sniff keeps name', sniff.headers[sniffMap.nameColumn ?? -1], 'Name');
  eq('sniff import count', applyMapping(sniff, sniffMap).contacts.length, 3);

  // Mobile preferred over a generic phone column.
  const multi = parseCsvTable('Name,Home Phone,Mobile\nMaya,4155550000,4155551111');
  eq('prefers mobile over home phone', multi.headers[detectMapping(multi).phoneColumn ?? -1], 'Mobile');

  // Header variants
  const variants = parseCsvTable('Contact Name,Cellphone,Comments\nMaya Chen,4155550142,Hi');
  const vMap = detectMapping(variants);
  eq('contact name header', variants.headers[vMap.nameColumn ?? -1], 'Contact Name');
  eq('cellphone header', variants.headers[vMap.phoneColumn ?? -1], 'Cellphone');
  eq('comments as notes', variants.headers[vMap.notesColumn ?? -1], 'Comments');

  // First name only (no last name column)
  const firstOnly = parseCsvTable('First Name,Phone\nMaya,4155550142');
  const foMap = detectMapping(firstOnly);
  eq('first-only uses split mode', foMap.nameMode, 'split');
  eq('first-only name', applyMapping(firstOnly, foMap).contacts[0].name, 'Maya');

  // No header: positional / sniff
  const noHeader = parseCsvTable('Maya Chen,+1 415 555 0142\nJordan,312-555-0198');
  check('no header detected', !noHeader.hasHeader);
  const nh = applyMapping(noHeader, detectMapping(noHeader));
  eq('no-header names', nh.contacts.map((c) => c.name), ['Maya Chen', 'Jordan']);
  eq('no-header phones', nh.contacts.map((c) => c.phone), ['+1 415 555 0142', '312-555-0198']);

  // Simple legacy format still works
  eq(
    'simple name,phone csv',
    parseContactsCsv('name,phone\nMaya Chen,+1 415 555 0142\nJordan,312-555-0198').map((c) => c.name),
    ['Maya Chen', 'Jordan'],
  );

  // Semicolon-delimited export
  const semi = parseCsvTable('First Name;Last Name;Mobile\nMaya;Chen;4155550142');
  eq('semicolon delimiter', semi.delimiter, ';');
  eq('semicolon import', applyMapping(semi, detectMapping(semi)).contacts[0].name, 'Maya Chen');

  // Manual override: user picks a different phone column
  const override = applyMapping(table, { ...mapping, phoneColumn: table.headers.indexOf('Zip') });
  check('manual phone override changes result', override.contacts.length !== result.contacts.length || override.contacts[0]?.phone !== result.contacts[0]?.phone);

  eq('list name from filename', listNameFromFilename('Spring Gala - Grid view.csv'), 'Spring Gala - Grid view');
  eq('list name from filename uppercase ext', listNameFromFilename('Volunteers.CSV'), 'Volunteers');
}

// ---------- Existing behavior still intact ----------
{
  eq('placeholder', personalize('Hi <NAME> and {{name}}', 'Maya'), 'Hi Maya and Maya');
  eq('ios sms', buildSmsHref('+1 (415) 555-0142', 'Hi Maya', true), 'sms:+14155550142&body=Hi%20Maya');
  eq('android sms', buildSmsHref('312-555-0198', 'Hi Jordan', false), 'sms:3125550198?body=Hi%20Jordan');
}

// ---------- First-name placeholders ----------
{
  eq('extract empty', extractFirstName(''), '');
  eq('extract whitespace', extractFirstName('   \t  '), '');
  eq('extract first last', extractFirstName('Sarah Chen'), 'Sarah');
  eq('extract hyphenated', extractFirstName('Mary-Jane Watson'), 'Mary-Jane');
  eq('extract single token', extractFirstName('Sarah'), 'Sarah');
  eq('extract trims', extractFirstName('  Sarah Chen  '), 'Sarah');
  eq('extract last comma first', extractFirstName('Chen, Sarah'), 'Sarah');
  eq('extract last comma first middle', extractFirstName('Chen, Sarah Marie'), 'Sarah');
  eq('extract last comma first no space', extractFirstName('Chen,Sarah'), 'Sarah');
  eq('extract trailing comma falls back', extractFirstName('Sarah Chen,'), 'Sarah');

  eq('render <first_name>', personalize('Hey <first_name>!', 'Sarah Chen'), 'Hey Sarah!');
  eq('render <first name>', personalize('Hey <first name>!', 'Sarah Chen'), 'Hey Sarah!');
  eq('render <firstname>', personalize('Hey <firstname>!', 'Sarah Chen'), 'Hey Sarah!');
  eq('render {{first_name}}', personalize('Hey {{first_name}}!', 'Sarah Chen'), 'Hey Sarah!');
  eq('render {{first name}}', personalize('Hey {{first name}}!', 'Sarah Chen'), 'Hey Sarah!');
  eq('render {{firstname}}', personalize('Hey {{firstname}}!', 'Sarah Chen'), 'Hey Sarah!');
  eq(
    'first-name tokens are case-insensitive',
    personalize('Hey <FIRST_NAME> / {{First Name}} / <FirstName>', 'Sarah Chen'),
    'Hey Sarah / Sarah / Sarah',
  );
  eq(
    'mixed first name and full name',
    personalize('Hey <first_name>! This is for <name>.', 'Maya Lin'),
    'Hey Maya! This is for Maya Lin.',
  );
  eq(
    'Last, First fills first name and keeps stored full name',
    personalize('Hey <first_name> (<name>)', 'Chen, Sarah'),
    'Hey Sarah (Chen, Sarah)',
  );
  eq(
    'full-name placeholder still works with a full name',
    personalize('Hi <name> and {{NAME}}', 'Maya Lin'),
    'Hi Maya Lin and Maya Lin',
  );
  eq(
    'custom placeholder word still fills the full name',
    personalize('Hi <friend>, from <first_name>', 'Maya Lin', 'friend'),
    'Hi Maya Lin, from Maya',
  );
  eq(
    'custom placeholder does not steal first_name',
    personalize('Hi <name> / <first_name>', 'Maya Lin', 'friend'),
    'Hi <name> / Maya',
  );
  check('detects <name>', templateHasPlaceholder('Hi <name>'));
  check('detects {{name}}', templateHasPlaceholder('Hi {{name}}'));
  check('detects <first_name> as personalized', templateHasPlaceholder('Hey <first_name>!'));
  check('detects <first name> as personalized', templateHasPlaceholder('Hey <first name>!'));
  check('detects {{firstname}} as personalized', templateHasPlaceholder('Hey {{firstname}}!'));
  check('first-name detection is case-insensitive', templateHasPlaceholder('Hey <FIRST_NAME>!'));
  check('plain text is not personalized', !templateHasPlaceholder('Hello there'));
  check(
    'custom placeholder still detected',
    templateHasPlaceholder('Hi <friend>', 'friend'),
  );
  check(
    'first_name counts even with a custom placeholder word',
    templateHasPlaceholder('Hey <first_name>', 'friend'),
  );
  eq(
    'preview uses first contact when it has a full name',
    templatePreviewName([{ name: 'Maya Lin' }, { name: 'Alex' }]),
    'Maya Lin',
  );
  eq(
    'preview uses sample full name when the list has only a first name',
    templatePreviewName([{ name: 'Alex' }]),
    'Maya Lin',
  );
  eq('preview uses sample full name for an empty list', templatePreviewName([]), 'Maya Lin');
  eq(
    'preview treats Last, First as a full name',
    templatePreviewName([{ name: 'Chen, Sarah' }]),
    'Chen, Sarah',
  );
}


// ---------- vCard (.vcf) import ----------
{
  const { parseVCards, unfoldLines, unescapeValue } = await import('../src/lib/vcard');

  const apple = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'PRODID:-//Apple Inc.//iPhone OS 18.0//EN',
    'N:Chen;Maya;;;',
    'FN:Maya Chen',
    'item1.TEL;type=pref:+1 (415) 555-0100',
    'item1.X-ABLabel:_$!<Home>!$_',
    'item2.TEL;type=CELL;type=VOICE:+1 (415) 555-0142',
    'item2.X-ABLabel:_$!<Mobile>!$_',
    'TEL;type=FAX;type=WORK:+1 (415) 555-0199',
    'NOTE:Prefers texts\\, not calls\\; evenings',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Alvarez;Jordan;;;',
    'FN:Jordan Alvarez',
    'TEL;type=HOME;type=VOICE:312-555-0101',
    'TEL;type=IPHONE;type=CELL;type=VOICE;type=pref:312-555-0198',
    'TEL;type=WORK;type=FAX:312-555-0102',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Okonkwo;Sam;;;',
    'FN:',
    'TEL;type=WORK:415-555-0111',
    'TEL;type=HOME:415-555-0112',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Shah;Priya;;;',
    'FN:Priya Shah',
    'EMAIL:priya@example.com',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Park;Lee;;;',
    'FN:Lee Park',
    'TEL;type=FAX:503-555-0100',
    'END:VCARD',
  ].join('\r\n');

  const parsed = parseVCards(apple);
  eq('apple vcard total', parsed.total, 5);
  eq('apple imported names', parsed.contacts.map((c) => c.name), ['Maya Chen', 'Jordan Alvarez', 'Sam Okonkwo', 'Lee Park']);
  eq('item TEL prefers mobile over home', parsed.contacts[0].phone, '+1 (415) 555-0142');
  eq('note unescaped', parsed.contacts[0].notes, 'Prefers texts, not calls; evenings');
  eq('IPHONE preferred over home and fax', parsed.contacts[1].phone, '312-555-0198');
  eq('blank FN falls back to N', parsed.contacts[2].name, 'Sam Okonkwo');
  eq('work used when no mobile', parsed.contacts[2].phone, '415-555-0111');
  eq('fax-only contact kept', parsed.contacts[3].phone, '503-555-0100');
  eq('missing phone skipped', parsed.skippedNoPhone, 1);

  // Folded lines
  const folded = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Folded\r\n  Name\r\nTEL;type=CELL:+1 650 555\r\n\t 0133\r\nNOTE:Line one\\nLine\r\n  two\r\nEND:VCARD\r\n';
  const foldedResult = parseVCards(folded);
  eq('folded FN', foldedResult.contacts[0]?.name, 'Folded Name');
  eq('folded TEL', foldedResult.contacts[0]?.phone, '+1 650 555 0133');
  eq('folded NOTE', foldedResult.contacts[0]?.notes, 'Line one\nLine two');
  eq('unfold helper', unfoldLines('A\n B\n\tC'), ['ABC']);

  // Escapes
  eq('unescape', unescapeValue('A\\, B\\; C\\\\ D\\nE'), 'A, B; C\\ D\nE');
  const escaped = parseVCards('BEGIN:VCARD\nVERSION:3.0\nFN:Ann\\, Marie \\\\ Co\nTEL:6505550100\nNOTE:Say \\"hi\\"\nEND:VCARD\n');
  // \" is not a standard vCard escape but backslash is dropped, leaving the quote
  eq('escaped FN', escaped.contacts[0].name, 'Ann, Marie \\ Co');

  // vCard 4 tel: URI
  const v4 = parseVCards('BEGIN:VCARD\nVERSION:4.0\nFN:Uri Person\nTEL;TYPE=home:tel:+1-555-010-9999\nTEL;TYPE="cell,voice";VALUE=uri:tel:+1-555-010-1234\nEND:VCARD\n');
  eq('vcard 4 prefers cell tel uri', v4.contacts[0].phone, '+1-555-010-1234');

  // vCard 2.1 bare types and quoted-printable
  const v21 = [
    'BEGIN:VCARD',
    'VERSION:2.1',
    'N:Garc=C3=ADa;Jos=C3=A9;;;',
    'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 Garc=C3=ADa',
    'TEL;HOME:2125550100',
    'TEL;CELL:2125550199',
    'NOTE;ENCODING=QUOTED-PRINTABLE:Caf=C3=A9 =',
    'meeting',
    'END:VCARD',
  ].join('\r\n');
  const v21Result = parseVCards(v21);
  eq('qp FN decoded', v21Result.contacts[0]?.name, 'José García');
  eq('vcard 2.1 cell bare type', v21Result.contacts[0]?.phone, '2125550199');
  eq('qp note soft break', v21Result.contacts[0]?.notes, 'Café meeting');

  // N fallback when FN missing entirely, and Apple iPhone label
  const noFn = parseVCards([
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Nguyen;Kim;Thi;;',
    'item1.TEL:4085550100',
    'item1.X-ABLabel:_$!<Home>!$_',
    'item2.TEL:4085550188',
    'item2.X-ABLabel:iPhone',
    'END:VCARD',
  ].join('\n'));
  eq('missing FN uses N', noFn.contacts[0].name, 'Kim Thi Nguyen');
  eq('iPhone label preferred', noFn.contacts[0].phone, '4085550188');

  // Single contact file
  const single = parseVCards('BEGIN:VCARD\nVERSION:3.0\nFN:Solo\nTEL;type=MOBILE:9175550101\nEND:VCARD\n');
  eq('single contact', single.contacts.length, 1);
  eq('mobile type', single.contacts[0].phone, '9175550101');

  // PREF beats unlabeled
  const pref = parseVCards('BEGIN:VCARD\nFN:Pref\nTEL;type=HOME:1115550100\nTEL;type=WORK;type=pref:2225550100\nEND:VCARD\n');
  eq('pref preferred', pref.contacts[0].phone, '2225550100');
}

// ---------- All Contacts directory ----------
{
  eq('phone key strips punctuation', phoneKey('+1 (415) 555-0142'), '4155550142');
  eq('phone key matches national US form', phoneKey('(415) 555-0142'), phoneKey('+1 415 555 0142'));
  eq('phone key keeps other country digits', phoneKey('+44 20 7946 0958'), '442079460958');

  const v2WithoutDirectory = JSON.stringify({
    version: 2,
    template: 'Hi <name>',
    placeholder: 'name',
    theme: 'dark',
    seenSmsTip: false,
    activeListId: 'list-a',
    lists: [
      {
        id: 'list-a',
        name: 'My list',
        createdAt: 1,
        contacts: [
          { id: 'a1', name: 'Maya Chen', phone: '+1 415 555 0142', notes: 'Fundraiser', messaged: true, messagedAt: 9 },
          { id: 'a2', name: 'Jordan Alvarez', phone: '312-555-0198', notes: '', messaged: false, messagedAt: null },
        ],
      },
      {
        id: 'list-b',
        name: 'Volunteers',
        createdAt: 2,
        contacts: [
          { id: 'b1', name: 'Maya C.', phone: '(415) 555-0142', notes: '', messaged: false, messagedAt: null },
          { id: 'b2', name: 'Priya Shah', phone: '206.555.0107', notes: 'Snacks', messaged: false, messagedAt: null },
        ],
      },
    ],
  });

  const migrated = parseV2(v2WithoutDirectory)!;
  eq('v2 without directory still loads lists', migrated.lists.length, 2);
  eq('backfill dedupes across lists by phone', migrated.directory.map((c) => c.name).sort(), [
    'Jordan Alvarez',
    'Maya C.',
    'Priya Shah',
  ]);
  eq('backfill keeps first non-empty notes', migrated.directory.find((c) => phoneKey(c.phone) === '4155550142')?.notes, 'Fundraiser');
  eq('backfill directory size', migrated.directory.length, 3);
  check('sent flags stay on the list, not required in directory', migrated.lists[0].contacts[0].messaged === true);

  const v1 = JSON.stringify({
    template: 'Hello <name>!',
    placeholder: 'name',
    theme: 'dark',
    seenSmsTip: true,
    contacts: [
      { id: 'a', name: 'Maya Chen', phone: '+1 415 555 0142', notes: 'Fundraiser', messaged: true, messagedAt: 123 },
      { id: 'b', name: 'Jordan Alvarez', phone: '312-555-0198', notes: '', messaged: false, messagedAt: null },
    ],
  });
  const fromV1 = migrateV1(v1)!;
  eq('v1 migration backfills directory', fromV1.directory.map((c) => c.name), ['Maya Chen', 'Jordan Alvarez']);

  const { parseVCards } = await import('../src/lib/vcard');
  const firstVcf = parseVCards([
    'BEGIN:VCARD',
    'FN:Maya Chen',
    'TEL;type=CELL:+1 (415) 555-0142',
    'NOTE:Prefers texts',
    'END:VCARD',
    'BEGIN:VCARD',
    'FN:Jordan Alvarez',
    'TEL;type=CELL:312-555-0198',
    'END:VCARD',
  ].join('\n'));
  let directory = upsertDirectory([], firstVcf.contacts).directory;
  eq('first vcf import adds everyone', directory.length, 2);

  const secondVcf = parseVCards([
    'BEGIN:VCARD',
    'FN:Maya Chen',
    'TEL;type=CELL:4155550142',
    'NOTE:Prefers texts after 6',
    'END:VCARD',
    'BEGIN:VCARD',
    'FN:Jordan Alvarez',
    'TEL;type=CELL:+1 312 555 0198',
    'END:VCARD',
    'BEGIN:VCARD',
    'FN:Priya Shah',
    'TEL;type=CELL:206-555-0107',
    'NOTE:Snacks',
    'END:VCARD',
  ].join('\n'));
  const reimport = upsertDirectory(directory, secondVcf.contacts);
  eq('vcf reimport does not duplicate', reimport.directory.length, 3);
  eq('vcf reimport adds only new people', reimport.stats.added, 1);
  eq('vcf reimport updates changed notes', reimport.directory.find((c) => phoneKey(c.phone) === '4155550142')?.notes, 'Prefers texts after 6');
  check('vcf reimport reports already saved', reimport.stats.alreadySaved + reimport.stats.updated === 2);

  const csvFirst = upsertDirectory([], [
    { name: 'Lee Park', phone: '503-555-0100', notes: '' },
    { name: 'Sam Okonkwo', phone: '415-555-0111', notes: 'Board' },
  ]);
  const csvAgain = upsertDirectory(csvFirst.directory, [
    { name: 'Lee Park', phone: '+1 503 555 0100', notes: 'Host' },
    { name: 'Sam Okonkwo', phone: '4155550111', notes: '' },
    { name: 'Kim Nguyen', phone: '4085550188', notes: '' },
  ]);
  eq('csv reimport does not duplicate', csvAgain.directory.length, 3);
  eq('csv reimport adds new person', csvAgain.stats.added, 1);
  eq('csv reimport updates notes when non-empty', csvAgain.directory.find((c) => phoneKey(c.phone) === '5035550100')?.notes, 'Host');
  eq('csv reimport keeps notes when incoming notes empty', csvAgain.directory.find((c) => phoneKey(c.phone) === '4155550111')?.notes, 'Board');

  let data: AppData = emptyData();
  const maya = newContact({ name: 'Maya Chen', phone: '4155550142', notes: 'Fundraiser' });
  const jordan = newContact({ name: 'Jordan Alvarez', phone: '3125550198' });
  data = setListContacts(data, data.activeListId, [maya, jordan]);
  data = upsertAppDirectory(data, [maya, jordan]).data;
  const listId = data.activeListId;
  data = setListContacts(data, listId, [jordan]);
  eq('removing from a list leaves All Contacts intact', data.directory.map((c) => c.name).sort(), ['Jordan Alvarez', 'Maya Chen']);
  eq('list itself lost the removed person', data.lists[0].contacts.map((c) => c.name), ['Jordan Alvarez']);

  data = createList(data, 'Volunteers', [newContact({ name: 'Priya Shah', phone: '2065550107' })]);
  data = upsertAppDirectory(data, data.lists.find((l) => l.name === 'Volunteers')!.contacts).data;
  const volunteersId = data.activeListId;
  data = deleteList(data, volunteersId);
  eq('deleting a list keeps All Contacts', data.directory.map((c) => c.name).sort(), [
    'Jordan Alvarez',
    'Maya Chen',
    'Priya Shah',
  ]);
  eq('deleted list is gone', data.lists.some((l) => l.id === volunteersId), false);

  const priya = data.directory.find((c) => c.name === 'Priya Shah')!;
  const mayaDir = data.directory.find((c) => c.name === 'Maya Chen')!;
  data = setListContacts(data, data.activeListId, [
    newContact({ name: 'Maya Chen', phone: '+1 415 555 0142' }),
  ]);
  const added = addDirectoryContactsToList(data, data.activeListId, [mayaDir.id, priya.id]);
  eq('adding directory people skips those already on the list', added.added, 1);
  eq('duplicate skip count', added.skipped, 1);
  eq('list gained only the new person', added.data.lists.find((l) => l.id === data.activeListId)?.contacts.map((c) => c.name), [
    'Maya Chen',
    'Priya Shah',
  ]);

  const incoming = [
    newContact({ name: 'Maya Chen', phone: '4155550142' }),
    newContact({ name: 'Lee Park', phone: '5035550100' }),
  ];
  const filtered = contactsNotAlreadyOnList(added.data.lists.find((l) => l.id === data.activeListId)!, incoming);
  eq('import into a list skips people already there', filtered.toAdd.map((c) => c.name), ['Lee Park']);
  eq('import skip count', filtered.skipped, 1);

  const storedWithDirectory = parseV2(JSON.stringify({
    ...migrated,
    directory: [
      ...migrated.directory,
      { id: 'kept', name: 'Archived Person', phone: '6505550100', notes: 'Saved earlier', messaged: false, messagedAt: null },
    ],
  }))!;
  check(
    'stored directory keeps people who are no longer on a list',
    storedWithDirectory.directory.some((c) => c.name === 'Archived Person'),
  );
  eq('reload still includes current list people', storedWithDirectory.directory.length, 4);

  const fromBackfillHelper = backfillDirectory(migrated.lists);
  eq('backfill helper matches parse backfill', fromBackfillHelper.length, 3);
}

// ---------- Per-person custom messages ----------
{
  const template = 'Hi <name>, I wanted to reach out personally.';
  const placeholder = 'name';
  const maya = newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142' });
  const jordan = newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' });
  let contacts = [maya, jordan];

  eq(
    'unset customMessage uses the live rendered template',
    messageForContact(maya, template, placeholder),
    'Hi Maya Chen, I wanted to reach out personally.',
  );
  check('new contacts have no customMessage', maya.customMessage === undefined);

  const customMaya = 'Hi Maya, can we talk tomorrow about the gala?';
  contacts = setContactMessage(contacts, maya.id, customMaya, template, placeholder);
  eq('editing one person stores customMessage', contacts[0].customMessage, customMaya);
  eq('editing one person leaves the other contact unchanged', contacts[1].customMessage, undefined);
  eq(
    'other people still use the shared template',
    messageForContact(contacts[1], template, placeholder),
    'Hi Jordan Alvarez, I wanted to reach out personally.',
  );
  eq('shared template string is not rewritten by a per-person edit', template, 'Hi <name>, I wanted to reach out personally.');

  eq(
    'sms body uses customMessage when set',
    messageForContact(contacts[0], template, placeholder),
    customMaya,
  );
  eq(
    'ios sms url uses the custom message',
    buildSmsHref(contacts[0].phone, messageForContact(contacts[0], template, placeholder), true),
    `sms:4155550142&body=${encodeURIComponent(customMaya)}`,
  );
  eq(
    'android sms url uses the custom message',
    buildSmsHref(contacts[0].phone, messageForContact(contacts[0], template, placeholder), false),
    `sms:4155550142?body=${encodeURIComponent(customMaya)}`,
  );

  const renderedMaya = messageForContact(
    { ...contacts[0], customMessage: undefined },
    template,
    placeholder,
  );
  const matched = withCustomMessage(contacts[0], renderedMaya, template, placeholder);
  check('editing back to the rendered template clears customMessage', matched.customMessage === undefined);
  check('cleared override is not left as an own property', !('customMessage' in matched));

  contacts = resetContactMessage(contacts, maya.id);
  check('reset to template clears customMessage', contacts[0].customMessage === undefined);
  eq(
    'reset restores the live rendered template',
    messageForContact(contacts[0], template, placeholder),
    'Hi Maya Chen, I wanted to reach out personally.',
  );

  contacts = setContactMessage(contacts, maya.id, customMaya, template, placeholder);
  const nextTemplate = 'Hey <first_name>, quick update.';
  eq(
    'custom override stays intact when the shared template changes',
    messageForContact(contacts[0], nextTemplate, placeholder),
    customMaya,
  );
  eq(
    'non-overridden contacts pick up the new shared template',
    messageForContact(contacts[1], nextTemplate, placeholder),
    'Hey Jordan, quick update.',
  );
  check('template change does not write customMessage onto other people', contacts[1].customMessage === undefined);

  const legacyPayload = JSON.stringify({
    version: 2,
    template,
    placeholder,
    theme: 'dark',
    seenSmsTip: true,
    activeListId: 'list-a',
    lists: [
      {
        id: 'list-a',
        name: 'My list',
        createdAt: 1,
        contacts: [
          { id: 'maya', name: 'Maya Chen', phone: '4155550142', notes: '', messaged: false, messagedAt: null },
        ],
      },
    ],
    directory: [],
  });
  const legacyParsed = parseV2(legacyPayload)!;
  check(
    'older v2 contacts without customMessage still load',
    legacyParsed.lists[0].contacts[0].customMessage === undefined,
  );

  const stored = parseV2(
    JSON.stringify({
      version: 2,
      template,
      placeholder,
      theme: 'dark',
      seenSmsTip: true,
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          contacts: [
            {
              id: 'maya',
              name: 'Maya Chen',
              phone: '4155550142',
              notes: '',
              messaged: false,
              messagedAt: null,
              customMessage: customMaya,
            },
            {
              id: 'jordan',
              name: 'Jordan Alvarez',
              phone: '3125550198',
              notes: '',
              messaged: false,
              messagedAt: null,
            },
          ],
        },
      ],
      directory: [],
    }),
  )!;
  eq('parseV2 keeps a stored customMessage', stored.lists[0].contacts[0].customMessage, customMaya);
  check('parseV2 leaves other contacts without customMessage', stored.lists[0].contacts[1].customMessage === undefined);
  check('parsed override is detected', hasCustomMessage(stored.lists[0].contacts[0]));

  const memory = new Map<string, string>();
  const localStorageMock = {
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null;
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value));
    },
    removeItem(key: string) {
      memory.delete(key);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: localStorageMock,
  });

  let persisted: AppData = emptyData();
  persisted = {
    ...persisted,
    template,
    placeholder,
    lists: [
      {
        ...persisted.lists[0],
        contacts: setContactMessage(
          [
            newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142' }),
            newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' }),
          ],
          'maya',
          customMaya,
          template,
          placeholder,
        ),
      },
    ],
  };
  persisted.activeListId = persisted.lists[0].id;
  saveData(persisted);
  const raw = memory.get(STORAGE_KEY) ?? '';
  check('localStorage payload includes customMessage', raw.includes(customMaya));
  const reloaded = loadData();
  eq('reload keeps the customized message', reloaded.lists[0].contacts[0].customMessage, customMaya);
  check('reload leaves the other person on the shared template', reloaded.lists[0].contacts[1].customMessage === undefined);
  eq(
    'reloaded custom contact still uses the override',
    messageForContact(reloaded.lists[0].contacts[0], reloaded.template, reloaded.placeholder),
    customMaya,
  );
  eq(
    'reloaded other contact still uses the rendered template',
    messageForContact(reloaded.lists[0].contacts[1], reloaded.template, reloaded.placeholder),
    'Hi Jordan Alvarez, I wanted to reach out personally.',
  );
}

// ---------- Exclude / restore / queue completion ----------
{
  let data: AppData = emptyData();
  const maya = newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142' });
  const jordan = newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' });
  const priya = newContact({ id: 'priya', name: 'Priya Shah', phone: '2065550107' });
  data = setActiveContacts(data, [maya, jordan, priya]);
  data = upsertAppDirectory(data, [maya, jordan, priya]).data;
  const listId = data.activeListId;
  const directoryBefore = data.directory.map((c) => c.name).sort();

  eq('new lists start with empty excludedIds', data.lists[0].excludedIds, []);
  eq('pending count starts at full list', pendingCount(data.lists[0]), 3);
  check('queue is not complete at start', !queueIsComplete(data.lists[0]));

  data = excludeContact(data, listId, jordan.id);
  eq('exclude stores the contact id on the list', data.lists[0].excludedIds, ['jordan']);
  eq('excluded person stays on the preset list', data.lists[0].contacts.map((c) => c.id), ['maya', 'jordan', 'priya']);
  eq('exclude does not mark the person sent', data.lists[0].contacts.find((c) => c.id === 'jordan')?.messaged, false);
  eq('pending count drops excluded people', pendingCount(data.lists[0]), 2);
  eq('All Contacts still has the excluded person', data.directory.map((c) => c.name).sort(), directoryBefore);
  check('excluding one of three does not complete the queue', !queueIsComplete(data.lists[0]));

  data = excludeContact(data, listId, jordan.id);
  eq('excluding twice does not duplicate the id', data.lists[0].excludedIds, ['jordan']);

  data = restoreContact(data, listId, jordan.id);
  eq('restore removes the excluded id', data.lists[0].excludedIds, []);
  eq('restore puts the person back in the pending queue', pendingCount(data.lists[0]), 3);
  eq('restore leaves them unsent', data.lists[0].contacts.find((c) => c.id === 'jordan')?.messaged, false);

  data = setListContacts(
    data,
    listId,
    data.lists[0].contacts.map((contact) =>
      contact.id === maya.id ? { ...contact, messaged: true, messagedAt: 11 } : contact,
    ),
  );
  data = excludeContact(data, listId, jordan.id);
  eq('sent + excluded leaves one person pending', pendingCount(data.lists[0]), 1);
  check('mixed sent/excluded is not complete while someone remains', !queueIsComplete(data.lists[0]));

  data = excludeContact(data, listId, priya.id);
  eq('excluding the last pending person empties the queue', pendingCount(data.lists[0]), 0);
  check('queue is complete when everyone is sent or excluded', queueIsComplete(data.lists[0]));
  eq('completed list still keeps every contact', data.lists[0].contacts.length, 3);
  eq('completed list keeps excluded ids', data.lists[0].excludedIds, ['jordan', 'priya']);
  eq('completed list keeps the sent person', data.lists[0].contacts.find((c) => c.id === 'maya')?.messaged, true);

  const other = createList(data, 'Volunteers', [newContact({ id: 'sam', name: 'Sam', phone: '2065550108' })]);
  const volunteersId = other.activeListId;
  const excludedOnOriginal = excludeContact(other, listId, priya.id);
  eq('excluding on one list does not change another list', excludedOnOriginal.lists.find((l) => l.id === volunteersId)?.excludedIds, []);

  data = resetListProgress(data, listId);
  eq('reset clears excluded ids', data.lists[0].excludedIds, []);
  eq('reset clears sent marks', data.lists[0].contacts.map((c) => c.messaged), [false, false, false]);
  eq('reset puts everyone back in the queue', pendingCount(data.lists[0]), 3);
  check('reset makes the queue incomplete again', !queueIsComplete(data.lists[0]));
  eq('reset does not remove people from the list', data.lists[0].contacts.map((c) => c.name), [
    'Maya Chen',
    'Jordan Alvarez',
    'Priya Shah',
  ]);

  const legacy = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: true,
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          contacts: [
            { id: 'maya', name: 'Maya Chen', phone: '4155550142', notes: '', messaged: false, messagedAt: null },
          ],
        },
      ],
      directory: [],
    }),
  )!;
  eq('older v2 payloads default excludedIds to []', legacy.lists[0].excludedIds, []);
  eq('older v2 payloads default queuedIds to []', legacy.lists[0].queuedIds, []);

  const parsed = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: true,
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          excludedIds: ['jordan', 'missing', 'jordan'],
          contacts: [
            { id: 'maya', name: 'Maya Chen', phone: '4155550142', notes: '', messaged: true, messagedAt: 4 },
            { id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198', notes: '', messaged: false, messagedAt: null },
          ],
        },
      ],
      directory: [],
    }),
  )!;
  eq('parseV2 keeps valid excluded ids and drops unknown/duplicate ids', parsed.lists[0].excludedIds, ['jordan']);
  eq('parsed excluded person is not pending', pendingCount(parsed.lists[0]), 0);
  check('parsed sent+excluded list is complete', queueIsComplete(parsed.lists[0]));

  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null;
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value));
      },
      removeItem(key: string) {
        memory.delete(key);
      },
    },
  });

  let persisted: AppData = emptyData();
  persisted = setActiveContacts(persisted, [
    newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142', messaged: true, messagedAt: 9 }),
    newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' }),
  ]);
  persisted = excludeContact(persisted, persisted.activeListId, 'jordan');
  saveData(persisted);
  const raw = memory.get(STORAGE_KEY) ?? '';
  check('localStorage payload includes excludedIds', raw.includes('"excludedIds":["jordan"]'));
  const reloaded = loadData();
  eq('reload keeps excluded ids', reloaded.lists[0].excludedIds, ['jordan']);
  eq('reload keeps the excluded person on the list', reloaded.lists[0].contacts.map((c) => c.name), [
    'Maya Chen',
    'Jordan Alvarez',
  ]);
  eq('reload pending count ignores excluded people', pendingCount(reloaded.lists[0]), 0);
  check('reloaded sent+excluded queue is complete', queueIsComplete(reloaded.lists[0]));
}

// ---------- Apple Shortcut sending mode ----------
{
  eq('default shortcut name helper', resolveShortcutName(''), DEFAULT_SHORTCUT_NAME);
  eq('whitespace shortcut name falls back', resolveShortcutName('   '), DEFAULT_SHORTCUT_NAME);
  eq('custom shortcut name is kept', resolveShortcutName('  My Sender  '), 'My Sender');

  const oneMessagePayload = buildShortcutBatchPayload([{ phone: '+1 (415) 555-0142', body: 'Hi Maya' }]);
  eq('one-message payload uses the unified messages schema', JSON.parse(oneMessagePayload), {
    messages: [{ phone: '+14155550142', body: 'Hi Maya' }],
  });

  const oneLaunch = buildShortcutBatchUrl('Text Personal Send', [
    { phone: '+1 (415) 555-0142', body: 'Hi Maya' },
  ]);
  eq('one-message batch uses input=text', oneLaunch.input, 'text');
  eq(
    'shortcut url encodes name and unified payload',
    oneLaunch.url,
    `shortcuts://run-shortcut?name=${encodeURIComponent('Text Personal Send')}&input=text&text=${encodeURIComponent(oneMessagePayload)}`,
  );
  check('shortcut url uses the Shortcuts scheme', oneLaunch.url.startsWith('shortcuts://run-shortcut?'));
  check('shortcut url sets input=text', oneLaunch.url.includes('&input=text&'));
  eq('buildShortcutUrl matches the one-message batch url', buildShortcutUrl('Text Personal Send', '+1 (415) 555-0142', 'Hi Maya'), oneLaunch.url);

  const multiLaunch = buildShortcutBatchUrl('Text Personal Send', [
    { phone: '+1 (415) 555-0142', body: 'Hi Maya' },
    { phone: '312-555-0198', body: 'Hi Jordan' },
  ]);
  eq('multi-message batch stays on input=text when short', multiLaunch.input, 'text');
  eq('multi-message payload keeps both people', JSON.parse(multiLaunch.payload), {
    messages: [
      { phone: '+14155550142', body: 'Hi Maya' },
      { phone: '3125550198', body: 'Hi Jordan' },
    ],
  });
  check('multi-message url includes encoded payload', multiLaunch.url.includes(encodeURIComponent(multiLaunch.payload)));

  const multiline = 'Hi Maya,\nSee you at 7.\nBring snacks.';
  const multilineLaunch = buildShortcutBatchUrl('Text Personal Send', [{ phone: '4155550142', body: multiline }]);
  const multilineUrl = multilineLaunch.url;
  const multilineText = decodeURIComponent(multilineUrl.split('&text=')[1] ?? '');
  eq('shortcut payload keeps newlines', JSON.parse(multilineText), {
    messages: [{ phone: '4155550142', body: multiline }],
  });
  check('shortcut url encodes newline characters', multilineUrl.includes('%0A') || multilineUrl.includes('%5Cn') || multilineText.includes('\n'));

  const emojiBody = 'Hello Maya 👋🎉 — see you soon!';
  const emojiUrl = buildShortcutBatchUrl('Text Personal Send', [{ phone: '4155550142', body: emojiBody }]).url;
  eq('shortcut payload keeps emojis', JSON.parse(decodeURIComponent(emojiUrl.split('&text=')[1] ?? '')), {
    messages: [{ phone: '4155550142', body: emojiBody }],
  });

  const quotedBody = 'Maya said "hello" and mentioned {braces}';
  const quotedUrl = buildShortcutBatchUrl('Text Personal Send', [{ phone: '4155550142', body: quotedBody }]).url;
  eq('shortcut payload keeps quotes', JSON.parse(decodeURIComponent(quotedUrl.split('&text=')[1] ?? '')), {
    messages: [{ phone: '4155550142', body: quotedBody }],
  });

  const intlUrl = buildShortcutBatchUrl('Text Personal Send', [{ phone: '+44 20 7946 0958', body: 'Hi' }]).url;
  eq('shortcut payload keeps international plus', JSON.parse(decodeURIComponent(intlUrl.split('&text=')[1] ?? '')), {
    messages: [{ phone: '+442079460958', body: 'Hi' }],
  });
  check('encoded international plus is present', intlUrl.includes(encodeURIComponent('+442079460958')) || decodeURIComponent(intlUrl).includes('+442079460958'));

  const longBody = 'A'.repeat(SHORTCUT_TEXT_URL_MAX_LENGTH);
  const longLaunch = buildShortcutBatchUrl('Text Personal Send', [
    { phone: '4155550142', body: longBody },
    { phone: '3125550198', body: longBody },
  ]);
  eq('oversized batch falls back to clipboard input', longLaunch.input, 'clipboard');
  eq(
    'clipboard fallback url reads Shortcut Input from the clipboard',
    longLaunch.url,
    `shortcuts://run-shortcut?name=${encodeURIComponent('Text Personal Send')}&input=clipboard`,
  );
  check('clipboard fallback still carries the same JSON payload', longLaunch.payload.includes(longBody.slice(0, 20)));
  check(
    'text url for the oversized batch would exceed the threshold',
    `shortcuts://run-shortcut?name=${encodeURIComponent('Text Personal Send')}&input=text&text=${encodeURIComponent(longLaunch.payload)}`.length >
      SHORTCUT_TEXT_URL_MAX_LENGTH,
  );
  check('short batches stay at or under the text url threshold', oneLaunch.url.length <= SHORTCUT_TEXT_URL_MAX_LENGTH);

  eq(
    'blank shortcut name falls back in the batch url',
    buildShortcutBatchUrl('   ', [{ phone: '4155550142', body: 'Hi' }]).url,
    buildShortcutBatchUrl(DEFAULT_SHORTCUT_NAME, [{ phone: '4155550142', body: 'Hi' }]).url,
  );

  eq(
    'blank shortcut name falls back in the url',
    buildShortcutUrl('   ', '4155550142', 'Hi'),
    buildShortcutUrl(DEFAULT_SHORTCUT_NAME, '4155550142', 'Hi'),
  );
  eq(
    'empty shortcut name falls back in the url',
    buildShortcutUrl('', '4155550142', 'Hi'),
    buildShortcutUrl(DEFAULT_SHORTCUT_NAME, '4155550142', 'Hi'),
  );

  const named = buildShortcutUrl('Send & Go', '4155550142', 'Hi');
  check('custom shortcut names are uri-encoded', named.includes(`name=${encodeURIComponent('Send & Go')}`));

  eq('empty data defaults sendMode to sms', emptyData().sendMode, 'sms');
  eq('empty data defaults shortcutName', emptyData().shortcutName, DEFAULT_SHORTCUT_NAME);
  eq('fresh install defaults sendMode to sms', resolveStoredData(null, null).data.sendMode, 'sms');
  eq('fresh install defaults shortcutName', resolveStoredData(null, null).data.shortcutName, DEFAULT_SHORTCUT_NAME);

  const olderV2 = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: true,
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          contacts: [{ id: 'maya', name: 'Maya Chen', phone: '4155550142', notes: '', messaged: false, messagedAt: null }],
        },
      ],
      directory: [],
    }),
  )!;
  eq('older v2 payloads default sendMode to sms', olderV2.sendMode, 'sms');
  eq('older v2 payloads default shortcutName', olderV2.shortcutName, DEFAULT_SHORTCUT_NAME);
  eq('older v2 payloads default queuedIds to []', olderV2.lists[0].queuedIds, []);
  eq('empty data lists start with queuedIds []', emptyData().lists[0].queuedIds, []);

  const invalidMode = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: false,
      sendMode: 'carrier-pigeon',
      shortcutName: 12,
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          contacts: [],
        },
      ],
      directory: [],
    }),
  )!;
  eq('unknown sendMode falls back to sms', invalidMode.sendMode, 'sms');
  eq('non-string shortcutName falls back to default', invalidMode.shortcutName, DEFAULT_SHORTCUT_NAME);

  const storedShortcut = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: true,
      sendMode: 'shortcut',
      shortcutName: 'My Sender',
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          contacts: [],
        },
      ],
      directory: [],
    }),
  )!;
  eq('parseV2 keeps shortcut sendMode', storedShortcut.sendMode, 'shortcut');
  eq('parseV2 keeps stored shortcutName', storedShortcut.shortcutName, 'My Sender');

  const v1 = JSON.stringify({
    template: 'Hello <name>!',
    placeholder: 'name',
    theme: 'dark',
    seenSmsTip: true,
    contacts: [{ id: 'a', name: 'Maya Chen', phone: '+1 415 555 0142', notes: '', messaged: false, messagedAt: null }],
  });
  const migrated = migrateV1(v1)!;
  eq('v1 migration defaults sendMode to sms', migrated.sendMode, 'sms');
  eq('v1 migration defaults shortcutName', migrated.shortcutName, DEFAULT_SHORTCUT_NAME);

  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null;
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value));
      },
      removeItem(key: string) {
        memory.delete(key);
      },
    },
  });

  let persisted: AppData = emptyData();
  persisted = {
    ...persisted,
    sendMode: 'shortcut',
    shortcutName: 'My Sender',
    lists: [
      {
        ...persisted.lists[0],
        contacts: [newContact({ id: 'maya', name: 'Maya Chen', phone: '+1 415 555 0142' })],
      },
    ],
  };
  saveData(persisted);
  const raw = memory.get(STORAGE_KEY) ?? '';
  check('localStorage payload includes sendMode', raw.includes('"sendMode":"shortcut"'));
  check('localStorage payload includes shortcutName', raw.includes('"shortcutName":"My Sender"'));
  const reloaded = loadData();
  eq('reload keeps shortcut sendMode', reloaded.sendMode, 'shortcut');
  eq('reload keeps shortcutName', reloaded.shortcutName, 'My Sender');

  const noop = () => {};
  const queueContact = newContact({ id: 'maya', name: 'Maya Chen', phone: '+1 415 555 0142' });
  const queueProps = {
    contacts: [queueContact],
    excludedIds: [] as string[],
    queuedIds: [] as string[],
    listName: 'My list',
    listSwitcher: null,
    template: 'Hi <name>',
    placeholder: 'name',
    seenSmsTip: true,
    sendMode: 'sms' as const,
    shortcutName: DEFAULT_SHORTCUT_NAME,
    onDismissTip: noop,
    onMarkMessaged: noop,
    onResetAll: noop,
    onExclude: noop,
    onRestore: noop,
    onQueue: noop,
    onUnqueue: noop,
    onMarkQueuedSent: noop,
    onCustomMessageChange: noop,
    onResetCustomMessage: noop,
    onAddPeople: noop,
    onEditTemplate: noop,
  };

  const smsMarkup = renderToStaticMarkup(createElement(Queue, queueProps));
  check('sms mode Text button uses an sms: link', smsMarkup.includes('href="sms:'));
  check('sms mode does not use a shortcuts: link', !smsMarkup.includes('shortcuts://run-shortcut'));
  check('sms mode hides the shortcut indicator', !smsMarkup.includes('Sending via Shortcut:'));
  check('sms mode still labels the button Text Maya Chen', smsMarkup.includes('Text Maya Chen'));

  const shortcutMarkup = renderToStaticMarkup(
    createElement(Queue, { ...queueProps, sendMode: 'shortcut', shortcutName: 'Text Personal Send' }),
  );
  check('shortcut mode queues instead of launching Shortcuts', shortcutMarkup.includes('Queue text for Maya Chen'));
  check('shortcut mode review step does not use an sms: link', !shortcutMarkup.includes('href="sms:'));
  check(
    'shortcut mode review step does not launch Shortcuts yet',
    !shortcutMarkup.includes('shortcuts://run-shortcut'),
  );
  check(
    'shortcut mode shows the active shortcut name',
    shortcutMarkup.includes('Sending via Shortcut: Text Personal Send'),
  );

  const customNameMarkup = renderToStaticMarkup(
    createElement(Queue, { ...queueProps, sendMode: 'shortcut', shortcutName: '  My Sender  ' }),
  );
  check(
    'shortcut mode indicator uses the trimmed custom name',
    customNameMarkup.includes('Sending via Shortcut: My Sender'),
  );
  check(
    'blank shortcut name still renders the default indicator',
    renderToStaticMarkup(
      createElement(Queue, { ...queueProps, sendMode: 'shortcut', shortcutName: '   ' }),
    ).includes('Sending via Shortcut: Text Personal Send'),
  );

  const jordanContact = newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' });
  const queuedMarkup = renderToStaticMarkup(
    createElement(Queue, {
      ...queueProps,
      contacts: [queueContact, jordanContact],
      queuedIds: ['maya'],
      sendMode: 'shortcut',
      shortcutName: 'Text Personal Send',
    }),
  );
  check('queued contacts appear in Ready to send', queuedMarkup.includes('Ready to send (1)'));
  check('queued contact shows a message snippet', queuedMarkup.includes(messageSnippet('Hi Maya Chen')));
  check('queued contact can be removed from the batch', queuedMarkup.includes('Remove'));
  check(
    'partial batch still offers Send all from Ready to send',
    queuedMarkup.includes('Send all 1 text via Shortcut'),
  );
  check('review continues with the next unqueued person', queuedMarkup.includes('Queue text for Jordan Alvarez'));
  const partialLaunch = buildShortcutBatchUrl('Text Personal Send', [
    { phone: queueContact.phone, body: 'Hi Maya Chen' },
  ]);
  check(
    'partial Send all uses the unified Shortcuts url',
    queuedMarkup.includes(`href="${partialLaunch.url.replaceAll('&', '&amp;')}"`),
  );

  const finishedMarkup = renderToStaticMarkup(
    createElement(Queue, {
      ...queueProps,
      contacts: [queueContact, jordanContact],
      queuedIds: ['maya', 'jordan'],
      sendMode: 'shortcut',
    }),
  );
  check('finished review shows the batch launch card', finishedMarkup.includes('Ready to send 2 texts'));
  check('finished review offers Send all 2 texts via Shortcut', finishedMarkup.includes('Send all 2 texts via Shortcut'));

  const smsQueuedMarkup = renderToStaticMarkup(
    createElement(Queue, {
      ...queueProps,
      contacts: [queueContact, jordanContact],
      queuedIds: ['maya'],
      sendMode: 'sms',
    }),
  );
  check('switching back to sms mode restores one-by-one Text', smsQueuedMarkup.includes('Text Maya Chen'));
  check('sms mode ignores Ready to send batch UI', !smsQueuedMarkup.includes('Ready to send'));
  check('sms mode with queued ids still uses sms: links', smsQueuedMarkup.includes('href="sms:'));

  const installNoop = () => {};
  const installProps = {
    theme: 'dark' as const,
    sendMode: 'sms' as const,
    shortcutName: DEFAULT_SHORTCUT_NAME,
    onThemeChange: installNoop,
    onSendModeChange: installNoop,
    onShortcutNameChange: installNoop,
  };
  const smsInstallMarkup = renderToStaticMarkup(createElement(InstallHelp, installProps));
  check('sms Install tab hides the Shortcut setup guide', !smsInstallMarkup.includes('Finished Shortcut'));
  check('sms Install tab hides Shortcuts quirks', !smsInstallMarkup.includes('Watch out for 3 Shortcuts quirks'));

  const shortcutInstallMarkup = renderToStaticMarkup(
    createElement(InstallHelp, { ...installProps, sendMode: 'shortcut' }),
  );
  check(
    'shortcut Install tab keeps setup brief',
    shortcutInstallMarkup.includes('add these 6 actions in order'),
  );
  check(
    'shortcut Install tab names the default shortcut',
    shortcutInstallMarkup.includes('Text Personal Send'),
  );
  check('shortcut Install tab shows the finished blueprint', shortcutInstallMarkup.includes('Finished Shortcut'));
  check(
    'blueprint starts with Get dictionary from Shortcut Input',
    shortcutInstallMarkup.includes('Get dictionary from') &&
      shortcutInstallMarkup.includes('Shortcut Input'),
  );
  check(
    'blueprint reads messages from Dictionary',
    shortcutInstallMarkup.includes('Get Value for') &&
      shortcutInstallMarkup.includes('messages') &&
      shortcutInstallMarkup.includes('Dictionary'),
  );
  check(
    'blueprint repeats over Dictionary Value',
    shortcutInstallMarkup.includes('Repeat with each item in') &&
      shortcutInstallMarkup.includes('Dictionary Value'),
  );
  check(
    'blueprint indents phone and body from Repeat Item',
    shortcutInstallMarkup.includes('Get Value for') &&
      shortcutInstallMarkup.includes('phone') &&
      shortcutInstallMarkup.includes('body') &&
      shortcutInstallMarkup.includes('Repeat Item') &&
      shortcutInstallMarkup.includes('is-indented'),
  );
  check(
    'blueprint Send Message uses Dictionary Value from body and phone',
    shortcutInstallMarkup.includes('Send') &&
      shortcutInstallMarkup.includes('(from body)') &&
      shortcutInstallMarkup.includes('(from phone)') &&
      shortcutInstallMarkup.includes('Show When Run'),
  );
  check('blueprint ends with End Repeat', shortcutInstallMarkup.includes('End Repeat'));
  check(
    'shortcut Install tab lists the three Shortcuts quirks',
    shortcutInstallMarkup.includes('Watch out for 3 Shortcuts quirks') &&
      shortcutInstallMarkup.includes('Both indented blocks must say') &&
      shortcutInstallMarkup.includes('Use Select Variable on Send Message') &&
      shortcutInstallMarkup.includes('Turn off the popup'),
  );
  check(
    'quirks tell people to pick Repeat Item after Clear',
    shortcutInstallMarkup.includes('Clear') && shortcutInstallMarkup.includes('Repeat Item'),
  );

  const customInstallMarkup = renderToStaticMarkup(
    createElement(InstallHelp, {
      ...installProps,
      sendMode: 'shortcut',
      shortcutName: 'My Sender',
    }),
  );
  check(
    'shortcut setup brief uses the saved shortcut name',
    customInstallMarkup.includes('My Sender'),
  );
}

// ---------- Shortcut batch queue ----------
{
  let data: AppData = emptyData();
  const maya = newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142' });
  const jordan = newContact({
    id: 'jordan',
    name: 'Jordan Alvarez',
    phone: '3125550198',
    customMessage: 'Jordan, see you at 7.',
  });
  const priya = newContact({ id: 'priya', name: 'Priya Shah', phone: '2065550107' });
  data = setActiveContacts(data, [maya, jordan, priya]);
  const listId = data.activeListId;

  eq('new lists start with empty queuedIds', data.lists[0].queuedIds, []);
  eq('review queue starts as the full pending list', reviewContacts(data.lists[0]).map((c) => c.id), [
    'maya',
    'jordan',
    'priya',
  ]);

  data = queueContact(data, listId, maya.id);
  eq('queue stores the contact id', data.lists[0].queuedIds, ['maya']);
  eq('queued person leaves the review queue', reviewContacts(data.lists[0]).map((c) => c.id), ['jordan', 'priya']);
  eq('queueing does not mark the person sent', data.lists[0].contacts.find((c) => c.id === 'maya')?.messaged, false);
  eq('pending count still includes queued people', pendingCount(data.lists[0]), 3);

  data = queueContact(data, listId, maya.id);
  eq('queueing twice does not duplicate the id', data.lists[0].queuedIds, ['maya']);

  data = queueContact(data, listId, jordan.id);
  eq('queue keeps insertion order', data.lists[0].queuedIds, ['maya', 'jordan']);

  data = unqueueContact(data, listId, maya.id);
  eq('unqueue removes the id', data.lists[0].queuedIds, ['jordan']);
  eq('unqueued person returns to review', reviewContacts(data.lists[0]).map((c) => c.id), ['maya', 'priya']);

  data = queueContact(data, listId, maya.id);
  data = excludeContact(data, listId, jordan.id);
  eq('excluding a queued person drops them from the batch', data.lists[0].queuedIds, ['maya']);
  eq('excluded queued person is not pending', pendingCount(data.lists[0]), 2);

  data = restoreContact(data, listId, jordan.id);
  eq('restore does not put the person back into the batch', data.lists[0].queuedIds, ['maya']);

  data = queueContact(data, listId, jordan.id);
  data = queueContact(data, listId, priya.id);
  eq('all three can be queued', data.lists[0].queuedIds, ['maya', 'jordan', 'priya']);
  eq('review queue is empty when everyone is queued', reviewContacts(data.lists[0]).length, 0);
  check('queued-only list is not send-complete yet', !queueIsComplete(data.lists[0]));

  const batchPayload = JSON.parse(
    buildShortcutBatchPayload(
      data.lists[0].queuedIds.map((id) => {
        const contact = data.lists[0].contacts.find((item) => item.id === id)!;
        return { phone: contact.phone, body: contact.customMessage ?? `Hi ${contact.name}` };
      }),
    ),
  );
  eq('batch payload uses customMessage when set', batchPayload.messages[1], {
    phone: '3125550198',
    body: 'Jordan, see you at 7.',
  });

  data = markQueuedSent(data, listId);
  eq('confirming the batch marks every queued person sent', data.lists[0].contacts.map((c) => c.messaged), [
    true,
    true,
    true,
  ]);
  eq('confirming the batch clears queuedIds', data.lists[0].queuedIds, []);
  check('confirmed batch completes the queue', queueIsComplete(data.lists[0]));

  data = resetListProgress(data, listId);
  eq('reset clears queued ids', data.lists[0].queuedIds, []);
  eq('reset clears sent marks after a batch', data.lists[0].contacts.map((c) => c.messaged), [false, false, false]);

  data = queueContact(data, listId, maya.id);
  data = {
    ...data,
    sendMode: 'sms',
  };
  eq('switching to sms keeps stored queued ids', data.lists[0].queuedIds, ['maya']);
  eq('sms pending queue still includes previously queued people', pendingCount(data.lists[0]), 3);

  const parsedQueued = parseV2(
    JSON.stringify({
      version: 2,
      template: 'Hi <name>',
      placeholder: 'name',
      theme: 'dark',
      seenSmsTip: true,
      sendMode: 'shortcut',
      shortcutName: 'Text Personal Send',
      activeListId: 'list-a',
      lists: [
        {
          id: 'list-a',
          name: 'My list',
          createdAt: 1,
          queuedIds: ['jordan', 'missing', 'jordan', 'maya'],
          contacts: [
            { id: 'maya', name: 'Maya Chen', phone: '4155550142', notes: '', messaged: true, messagedAt: 4 },
            { id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198', notes: '', messaged: false, messagedAt: null },
          ],
        },
      ],
      directory: [],
    }),
  )!;
  eq('parseV2 keeps valid queued ids and drops unknown, duplicate, and sent ids', parsedQueued.lists[0].queuedIds, [
    'jordan',
  ]);

  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null;
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value));
      },
      removeItem(key: string) {
        memory.delete(key);
      },
    },
  });

  let persisted: AppData = emptyData();
  persisted = {
    ...persisted,
    sendMode: 'shortcut',
  };
  persisted = setActiveContacts(persisted, [
    newContact({ id: 'maya', name: 'Maya Chen', phone: '4155550142' }),
    newContact({ id: 'jordan', name: 'Jordan Alvarez', phone: '3125550198' }),
  ]);
  persisted = queueContact(persisted, persisted.activeListId, 'maya');
  saveData(persisted);
  const raw = memory.get(STORAGE_KEY) ?? '';
  check('localStorage payload includes queuedIds', raw.includes('"queuedIds":["maya"]'));
  const reloaded = loadData();
  eq('reload keeps queued ids', reloaded.lists[0].queuedIds, ['maya']);
  eq('reload keeps shortcut mode', reloaded.sendMode, 'shortcut');
  eq('reload leaves the queued person unsent', reloaded.lists[0].contacts.find((c) => c.id === 'maya')?.messaged, false);

  persisted = { ...reloaded, sendMode: 'sms' };
  saveData(persisted);
  const smsReload = loadData();
  eq('reload after switching to sms keeps queued ids stored', smsReload.lists[0].queuedIds, ['maya']);
  eq('sms reload still treats the queued person as pending', pendingCount(smsReload.lists[0]), 2);
}

// ---------- Nicknames ----------
{
  const { parseVCards, nicknameFromVCardValue } = await import('../src/lib/vcard');

  eq('vcard nickname helper takes first value', nicknameFromVCardValue('Sare, Sarah'), 'Sare');
  eq('vcard nickname helper skips empty leading values', nicknameFromVCardValue(' , Danny'), 'Danny');
  eq('vcard nickname helper unescapes commas', nicknameFromVCardValue('Ann\\, Marie'), 'Ann, Marie');

  const nickCards = parseVCards([
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Sarah Chen',
    'NICKNAME:Sare',
    'TEL;type=CELL:4155550142',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Daniel Jeng',
    'item1.NICKNAME:Danny',
    'TEL;type=CELL:4155550199',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Folded Nick',
    'NICKNAME:Long',
    '  Nick',
    'TEL;type=CELL:4155550101',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:2.1',
    'FN:Jose Garcia',
    'NICKNAME;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9',
    'TEL;CELL:2125550199',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Ann Marie Cole',
    'NICKNAME:Ann\\, Marie',
    'TEL;type=CELL:6505550100',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Multi Nick',
    'NICKNAME: , Ace, Acey',
    'TEL;type=CELL:6505550102',
    'END:VCARD',
  ].join('\n'));
  eq('vcard NICKNAME parsed', nickCards.contacts[0]?.nickname, 'Sare');
  eq('apple itemN.NICKNAME parsed', nickCards.contacts[1]?.nickname, 'Danny');
  eq('folded NICKNAME parsed', nickCards.contacts[2]?.nickname, 'Long Nick');
  eq('quoted-printable NICKNAME decoded', nickCards.contacts[3]?.nickname, 'José');
  eq('escaped comma in NICKNAME', nickCards.contacts[4]?.nickname, 'Ann, Marie');
  eq('comma-separated NICKNAME uses first non-empty', nickCards.contacts[5]?.nickname, 'Ace');

  const nickCsv = parseCsvTable(
    'Full Name,Preferred Name,Mobile,Notes\nSarah Chen,Sare,4155550142,VIP\nDaniel Jeng,,4155550199,',
  );
  const nickMap = detectMapping(nickCsv);
  eq('csv detects preferred name as nickname', nickCsv.headers[nickMap.nicknameColumn ?? -1], 'Preferred Name');
  eq('csv keeps full name when preferred name is nickname', nickCsv.headers[nickMap.nameColumn ?? -1], 'Full Name');
  const nickImported = applyMapping(nickCsv, nickMap);
  eq('csv imports nickname', nickImported.contacts[0]?.nickname, 'Sare');
  eq('csv leaves blank nickname empty', nickImported.contacts[1]?.nickname, '');

  const nickHeaders = [
    ['Nickname', 'nickname'],
    ['Nick', 'nick'],
    ['Goes By', 'goes by'],
    ['Short Name', 'short name'],
    ['Alias', 'alias'],
    ['Preferred', 'preferred'],
  ] as const;
  for (const [header] of nickHeaders) {
    const table = parseCsvTable(`Name,${header},Phone\nSarah Chen,Sare,4155550142`);
    const mapping = detectMapping(table);
    eq(`csv auto-detects ${header} nickname column`, table.headers[mapping.nicknameColumn ?? -1], header);
    eq(`csv ${header} nickname value`, applyMapping(table, mapping).contacts[0]?.nickname, 'Sare');
  }

  const preferredOnly = parseCsvTable('Preferred Name,Phone\nSarah Chen,4155550142');
  const preferredMap = detectMapping(preferredOnly);
  eq('preferred name stays the name column when it is the only name', preferredOnly.headers[preferredMap.nameColumn ?? -1], 'Preferred Name');
  eq('preferred-only csv does not also treat that column as nickname', preferredMap.nicknameColumn, null);

  eq(
    'csv export includes nickname header',
    contactsToCsv([{ name: 'Sarah Chen', phone: '4155550142', notes: 'VIP', nickname: 'Sare' }]),
    'name,phone,notes,nickname\nSarah Chen,4155550142,VIP,Sare',
  );
  eq(
    'csv export leaves nickname blank when unset',
    contactsToCsv([{ name: 'Sarah Chen', phone: '4155550142', notes: '' }]),
    'name,phone,notes,nickname\nSarah Chen,4155550142,,',
  );

  const firstNick = upsertDirectory([], [
    { name: 'Sarah Chen', phone: '4155550142', notes: '', nickname: 'Sare' },
  ]);
  eq('directory stores imported nickname', firstNick.directory[0]?.nickname, 'Sare');
  const preserved = upsertDirectory(firstNick.directory, [
    { name: 'Sarah Chen', phone: '4155550142', notes: 'Updated', nickname: '' },
  ]);
  eq('reimport without nickname preserves existing nickname', preserved.directory[0]?.nickname, 'Sare');
  eq('reimport still updates notes', preserved.directory[0]?.notes, 'Updated');
  const replaced = upsertDirectory(preserved.directory, [
    { name: 'Sarah Chen', phone: '4155550142', notes: '', nickname: 'Sarah' },
  ]);
  eq('reimport with nickname updates it', replaced.directory[0]?.nickname, 'Sarah');

  let nickData: AppData = emptyData();
  const sarah = newContact({
    id: 'sarah',
    name: 'Sarah Chen',
    phone: '4155550142',
    nickname: 'Sare',
  });
  nickData = setListContacts(nickData, nickData.activeListId, [sarah]);
  nickData = upsertAppDirectory(nickData, [sarah]).data;
  nickData = updateDirectoryContact(nickData, nickData.directory[0].id, {
    name: 'Sarah Chen',
    phone: '4155550142',
    notes: '',
    nickname: '',
  });
  check('directory edit can clear a nickname', nickData.directory[0]?.nickname === undefined);
  check('clearing a directory nickname also clears the list contact', nickData.lists[0].contacts[0]?.nickname === undefined);

  nickData = updateDirectoryContact(nickData, nickData.directory[0].id, {
    name: 'Sarah Chen',
    phone: '4155550142',
    notes: '',
    nickname: 'Sare',
  });
  nickData = setDirectoryNickname(nickData, { name: 'Sarah Chen', phone: '4155550142', nickname: '' });
  check('list-contact nickname clear syncs to All Contacts', nickData.directory[0]?.nickname === undefined);

  let copyData = emptyData();
  copyData = {
    ...copyData,
    directory: [newContact({ id: 'dir-sarah', name: 'Sarah Chen', phone: '4155550142', nickname: 'Sare' })],
  };
  const copiedOntoList = addDirectoryContactsToList(copyData, copyData.activeListId, ['dir-sarah']);
  eq('adding from All Contacts copies nickname onto the list', copiedOntoList.data.lists[0].contacts[0]?.nickname, 'Sare');

  eq('render <nickname> with nickname', personalize('Hey <nickname>!', 'Sarah Chen', 'name', 'Sare'), 'Hey Sare!');
  eq('render {{nickname}} with nickname', personalize('Hey {{nickname}}!', 'Sarah Chen', 'name', 'Danny'), 'Hey Danny!');
  eq(
    'nickname tokens are case-insensitive',
    personalize('Hey <NICKNAME> / {{Nickname}}', 'Sarah Chen', 'name', 'Sare'),
    'Hey Sare / Sare',
  );
  eq(
    'empty nickname falls back to first name',
    personalize('Hey <nickname>!', 'Sarah Chen'),
    'Hey Sarah!',
  );
  eq(
    'whitespace nickname falls back to first name',
    personalize('Hey <nickname>!', 'Sarah Chen', 'name', '   '),
    'Hey Sarah!',
  );
  eq(
    'nickname fallback uses Last, First extraction',
    personalize('Hey <nickname>!', 'Chen, Sarah'),
    'Hey Sarah!',
  );
  eq(
    'nickname and first_name can both appear',
    personalize('Hey <nickname> (<first_name>)', 'Sarah Chen', 'name', 'Sare'),
    'Hey Sare (Sare)',
  );
  eq(
    'full-name placeholder uses nickname when present',
    personalize('Hi <name>!', 'Sarah Chen', 'name', 'Sare'),
    'Hi Sare!',
  );
  eq(
    '{{name}} uses nickname when present',
    personalize('Hi {{name}}!', 'Sarah Chen', 'name', 'Sare'),
    'Hi Sare!',
  );
  eq(
    'custom placeholder uses nickname when present',
    personalize('Hi <friend>!', 'Sarah Chen', 'friend', 'Sare'),
    'Hi Sare!',
  );
  eq(
    'full-name placeholder falls back to stored name',
    personalize('Hi <name>!', 'Sarah Chen'),
    'Hi Sarah Chen!',
  );
  eq(
    'first-name placeholder uses nickname when present',
    personalize('Hey <first_name>!', 'Sarah Chen', 'name', 'Sare'),
    'Hey Sare!',
  );
  eq(
    '{{first_name}} uses nickname when present',
    personalize('Hey {{first_name}}!', 'Sarah Chen', 'name', 'Sare'),
    'Hey Sare!',
  );
  eq(
    'first-name placeholder falls back to extracted first name',
    personalize('Hey <first_name>!', 'Sarah Chen'),
    'Hey Sarah!',
  );
  eq(
    'whitespace nickname does not replace the stored name',
    personalize('Hi <name> / <first_name>', 'Sarah Chen', 'name', '   '),
    'Hi Sarah Chen / Sarah',
  );
  eq(
    'messageForContact fills nickname into the shared template',
    messageForContact(
      newContact({ name: 'Sarah Chen', phone: '4155550142', nickname: 'Sare' }),
      'Hi <name>, from <first_name>.',
      'name',
    ),
    'Hi Sare, from Sare.',
  );
  check('detects <nickname> as personalized', templateHasPlaceholder('Hey <nickname>!'));
  check('detects {{nickname}} as personalized', templateHasPlaceholder('Hey {{nickname}}!'));
  check('nickname detection is case-insensitive', templateHasPlaceholder('Hey <NICKNAME>!'));
  eq(
    'preview contact keeps a stored nickname',
    templatePreviewContact([{ name: 'Sarah Chen', nickname: 'Sare' }]),
    { name: 'Sarah Chen', nickname: 'Sare' },
  );

  const olderWithoutNickname = parseV2(JSON.stringify({
    version: 2,
    template: 'Hi <name>',
    placeholder: 'name',
    theme: 'dark',
    seenSmsTip: false,
    activeListId: 'list-a',
    lists: [
      {
        id: 'list-a',
        name: 'My list',
        createdAt: 1,
        contacts: [
          { id: 'a1', name: 'Sarah Chen', phone: '4155550142', notes: '', messaged: false, messagedAt: null },
        ],
      },
    ],
    directory: [
      { id: 'd1', name: 'Sarah Chen', phone: '4155550142', notes: '', messaged: false, messagedAt: null },
    ],
  }))!;
  check('older v2 contacts without nickname still load', olderWithoutNickname.lists[0].contacts[0].nickname === undefined);
  check('older directory rows without nickname still load', olderWithoutNickname.directory[0].nickname === undefined);

  const storedNick = parseV2(JSON.stringify({
    ...olderWithoutNickname,
    lists: [
      {
        ...olderWithoutNickname.lists[0],
        contacts: [{ ...olderWithoutNickname.lists[0].contacts[0], nickname: 'Sare' }],
      },
    ],
    directory: [{ ...olderWithoutNickname.directory[0], nickname: 'Sare' }],
  }))!;
  eq('parseV2 keeps a stored list nickname', storedNick.lists[0].contacts[0].nickname, 'Sare');
  eq('parseV2 keeps a stored directory nickname', storedNick.directory[0].nickname, 'Sare');

  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null;
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value));
      },
      removeItem(key: string) {
        memory.delete(key);
      },
    },
  });
  let persistedNick: AppData = emptyData();
  persistedNick = setActiveContacts(persistedNick, [
    newContact({ id: 'sarah', name: 'Sarah Chen', phone: '4155550142', nickname: 'Sare' }),
  ]);
  persistedNick = upsertAppDirectory(persistedNick, persistedNick.lists[0].contacts).data;
  saveData(persistedNick);
  const nickRaw = memory.get(STORAGE_KEY) ?? '';
  check('localStorage payload includes nickname', nickRaw.includes('"nickname":"Sare"'));
  const nickReloaded = loadData();
  eq('reload keeps list nickname', nickReloaded.lists[0].contacts[0].nickname, 'Sare');
  eq('reload keeps directory nickname', nickReloaded.directory[0].nickname, 'Sare');

  const templateMarkup = renderToStaticMarkup(
    createElement(TemplateEditor, {
      template: 'Hey <first_name>!',
      placeholder: 'name',
      previewName: 'Sarah Chen',
      previewNickname: 'Sare',
      onTemplateChange: () => {},
      onPlaceholderChange: () => {},
    }),
  );
  check(
    'template tab keeps + <first_name> chip',
    templateMarkup.includes('+ &lt;first_name&gt;') || templateMarkup.includes('+ <first_name>'),
  );
  check(
    'template tab keeps + <name> chip',
    templateMarkup.includes('+ &lt;name&gt;') || templateMarkup.includes('+ <name>'),
  );
  check(
    'template tab does not offer a + <nickname> chip',
    !templateMarkup.includes('+ &lt;nickname&gt;') && !templateMarkup.includes('+ <nickname>'),
  );
  check('template tab preview fills nickname automatically', templateMarkup.includes('Hey Sare!'));
  check(
    'template tab notes automatic nickname fill-in',
    templateMarkup.includes('If a person has a nickname, it fills in automatically.'),
  );
}

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
