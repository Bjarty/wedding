import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { prepareStaticRoster } from '../../../scripts/prepare-static-roster.mjs';

const codePath = fileURLToPath(new URL('../Code.gs', import.meta.url));
const migration = readFileSync(new URL('./2026-12-06-groups.gs', import.meta.url), 'utf8');
const source = readFileSync(new URL('../test.mjs', import.meta.url), 'utf8');
const marker = "run('initSheet()');";
assert.ok(source.includes(marker));
const setup = source.slice(0, source.indexOf(marker)).replace(/^import .*?;\r?\n/gmu, '')
  .replace("const scriptPath = fileURLToPath(new URL('./Code.gs', import.meta.url));", 'const scriptPath = codePath;');
const initialize = new Function('assert', 'createHash', 'createHmac', 'randomUUID', 'readFileSync', 'vm', 'codePath',
  setup + '\nreturn { spreadsheet, properties, run, hostValue, faults, urlFetch, context, resetFaults };');
// Freeze only the migration's historical ID topology. Generic names keep this
// test independent of future public-roster additions and private RSVP records.
const counts = [2, 1, 2, 1, 1, 1, 3, 1, 1, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 1, 3, 2, 2, 2,
  2, 2, 1, 2, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1, 2, 2, 2, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 1, 2];
const original = { version: 1, groups: counts.map((count, index) => {
  const householdId = `rsvp_g${String(index + 1).padStart(3, '0')}`;
  const letters = String.fromCharCode(65 + Math.floor(index / 26)) + String.fromCharCode(65 + index % 26);
  return { householdId, familyNames: [`Voorbeeld ${letters}`],
    invitationVariant: index < 30 || index === 31 ? 'day' : 'evening',
    guests: Array.from({ length: count }, (_, person) => ({
      guestId: `${householdId}_p${String(person + 1).padStart(2, '0')}`,
      firstName: `Gast ${letters} ${String.fromCharCode(65 + person)}`,
    })) };
}) };
const candidate = structuredClone(original);
for (const [guestId, sourceId, targetId] of [
  ['rsvp_g037_p01', 'rsvp_g037', 'rsvp_g036'],
  ['rsvp_g039_p01', 'rsvp_g039', 'rsvp_g038'],
  ['rsvp_g049_p01', 'rsvp_g049', 'rsvp_g048'],
]) {
  const target = candidate.groups.find((group) => group.householdId === targetId);
  const member = candidate.groups.find((group) => group.householdId === sourceId).guests.find((guest) => guest.guestId === guestId);
  assert.ok(member);
  target.guests.push(member);
  candidate.groups = candidate.groups.filter((group) => group.householdId !== sourceId);
}
candidate.groups.find((group) => group.householdId === 'rsvp_g048').guests.reverse();
candidate.groups.find((group) => group.householdId === 'rsvp_g036').familyNames.push('Ippen');
candidate.groups.find((group) => group.householdId === 'rsvp_g013').familyNames = ['van Hugten', 'Lubken'];
candidate.groups.find((group) => group.householdId === 'rsvp_g050').familyNames = ['Joosen'];
candidate.groups.find((group) => group.householdId === 'rsvp_g040').guests.pop();
candidate.groups.push({ householdId: 'rsvp_g058', familyNames: [], invitationVariant: 'evening', guests: [
  { guestId: 'rsvp_g058_p01', firstName: 'Pim' }, { guestId: 'rsvp_g058_p02', firstName: 'Rowina' },
] });
function stagedRows(roster) {
  const result = prepareStaticRoster(roster).text.trimEnd().split('\n').map((line) => line.split('\t'));
  result.slice(1).forEach((row) => { while (row.length < 7) row.push(''); row[5] = row[5] === 'TRUE'; });
  return result;
}
const staging = stagedRows(candidate);
const oldStaging = stagedRows(original);
const pendingKey = 'GROUPS_20261206_PENDING';
const doneKey = 'GROUPS_20261206_DONE';
const paused = (harness) => {
  harness.properties.set('RSVP_CLOSE_AT', '2020-01-01T00:00:00Z');
  harness.properties.set('NAME_LOOKUP_ENABLED', 'false');
  harness.properties.set('CONFIRMATION_EMAIL_ENABLED', 'false');
};
const rows = (harness, name) => harness.spreadsheet.getSheetByName(name).rows;
const state = (harness) => JSON.stringify([...harness.spreadsheet.sheets].map(([name, sheet]) => [name, sheet.rows]));
const records = (harness, name) => rows(harness, name).slice(1).filter((row) => row.some((value) => value !== ''))
  .map((row) => Object.fromEntries(rows(harness, name)[0].map((key, index) => [key, row[index] ?? ''])));
const update = (harness, name, key, value, changes) => {
  const table = rows(harness, name);
  const row = table.find((line, index) => index > 0 && line[table[0].indexOf(key)] === value);
  assert.ok(row);
  for (const [field, next] of Object.entries(changes)) row[table[0].indexOf(field)] = next;
};
function makeHarness(snapshot, staged = staging) {
  const harness = initialize(assert, createHash, createHmac, randomUUID, readFileSync, vm, codePath);
  vm.runInContext(migration, harness.context);
  paused(harness);
  if (snapshot) {
    for (const [name, values] of Object.entries(snapshot)) harness.spreadsheet.insertSheet(name).rows = structuredClone(values);
  } else {
    harness.run('initSheet()'); harness.run('initNameLookupSheets()');
    harness.spreadsheet.getSheetByName('GuestRoster').rows = structuredClone(oldStaging);
    harness.run('importGuestRoster()');
  }
  harness.spreadsheet.getSheetByName('GuestRoster').rows = structuredClone(staged);
  harness.resetFaults();
  return harness;
}
function finish(harness) {
  harness.run('prepareGuestGroups20261206()');
  harness.run('importGuestRoster()');
  return harness.hostValue(harness.run('finalizeGuestGroups20261206()'));
}
const good = makeHarness();
const before = state(good);
assert.deepEqual(good.hostValue(good.run('previewGuestGroups20261206()')), {
  readyGroups: 55, readyGuests: 90, changedGroups: 7, excludedGroups: 0, excludedGuests: 0,
});
assert.equal(state(good), before, 'Preview must not mutate sheets');
assert.equal(good.properties.has(pendingKey), false);
const protectedTables = ['Responses', 'Idempotency', 'Audit', 'EmailOutbox'];
const protectedBefore = Object.fromEntries(protectedTables.map((name) => [name, structuredClone(rows(good, name))]));
assert.equal(finish(good).completed, true);
for (const name of protectedTables) assert.deepEqual(rows(good, name), protectedBefore[name]);
assert.equal(good.properties.has(pendingKey), false);
assert.ok(good.properties.get(doneKey));
assert.equal(good.properties.get('NAME_LOOKUP_ENABLED'), 'false');
assert.equal(good.properties.get('CONFIRMATION_EMAIL_ENABLED'), 'false');
assert.equal(good.urlFetch.requests.length, 0);
for (const [sourceId, targetId, guestId] of [
  ['rsvp_g037', 'rsvp_g036', 'rsvp_g037_p01'], ['rsvp_g039', 'rsvp_g038', 'rsvp_g039_p01'],
  ['rsvp_g049', 'rsvp_g048', 'rsvp_g049_p01'],
]) {
  assert.equal(records(good, 'GuestDetails').find((row) => row.guestId === guestId).householdId, targetId);
  assert.equal(records(good, 'Invitations').find((row) => row.householdId === sourceId).active, false);
  assert.equal(records(good, 'NameDirectory').find((row) => row.householdId === sourceId).active, false);
}
assert.equal(records(good, 'GuestDetails').some((row) => row.guestId === 'rsvp_g040_p02'), false);
assert.equal(records(good, 'GuestDetails').filter((row) => row.householdId === 'rsvp_g054').length, 2);
const complete = state(good);
assert.equal(good.hostValue(good.run('prepareGuestGroups20261206()')).alreadyCompleted, true);
assert.equal(good.hostValue(good.run('finalizeGuestGroups20261206()')).alreadyCompleted, true);
assert.equal(state(good), complete);

// Every guard fails before a sheet write, including empty-looking false attendance.
const mutations = [
  (h) => h.properties.set('RSVP_CLOSE_AT', '2099-01-01T00:00:00Z'),
  (h) => h.properties.set('NAME_LOOKUP_ENABLED', 'true'),
  (h) => h.properties.set('CONFIRMATION_EMAIL_ENABLED', 'true'),
  (h) => h.properties.set('NAME_ROSTER_IMPORT_PENDING', '{}'),
  (h) => update(h, 'Invitations', 'householdId', 'rsvp_g037', { currentRevision: 1 }),
  (h) => update(h, 'Invitations', 'householdId', 'rsvp_g037', { active: false }),
  (h) => update(h, 'Invitations', 'householdId', 'rsvp_g037', { maxGuests: 2 }),
  (h) => update(h, 'Invitations', 'householdId', 'rsvp_g040', { invitationVariant: 'day' }),
  ...['attending', 'mealChoice', 'updatedAt', 'revision'].map((field) => (h) => update(h, 'GuestDetails', 'guestId',
    'rsvp_g040_p02', { [field]: field === 'attending' ? false : field === 'revision' ? 1 : 'unexpected' })),
  (h) => update(h, 'GuestDetails', 'guestId', 'rsvp_g037_p01', { householdId: 'rsvp_g054' }),
  (h) => update(h, 'GuestRoster', 'guestId', 'rsvp_g037_p01', { householdId: 'rsvp_g054' }),
  (h) => update(h, 'GuestRoster', 'guestId', 'rsvp_g036_p01', { firstName: 'Unexpected' }),
  (h) => update(h, 'GuestRoster', 'guestId', 'rsvp_g036_p01', { searchEnabled: false }),
  (h) => update(h, 'GuestRoster', 'guestId', 'rsvp_g001_p01', { familyNames: 'Unexpected' }),
  (h) => { rows(h, 'Responses').push(['response', 'receipt', 'rsvp_g040']); },
  (h) => { rows(h, 'Idempotency').push(['request', 'submit', '', '', 'rsvp_g040', '', '', 'completed']); },
  (h) => { rows(h, 'Idempotency').push(['request', 'submit', '', '', 'unrelated', '', '', 'pending']); },
];
for (const mutate of mutations) {
  const h = makeHarness(); mutate(h); const unchanged = state(h);
  assert.throws(() => h.run('prepareGuestGroups20261206()'));
  assert.equal(state(h), unchanged); assert.equal(h.properties.has(pendingKey), false);
}

// Interrupt after every groundwork write. The next call must safely resume,
// remain paused and preserve all unrelated data; finalize refuses incomplete import.
const groundwork = makeHarness(); groundwork.run('prepareGuestGroups20261206()');
const writeCount = groundwork.faults.rangeWrites.length;
assert.equal(writeCount, 10);
for (let flush = 1; flush <= writeCount; flush += 1) {
  const h = makeHarness(); h.faults.failAtFlush = flush;
  assert.throws(() => h.run('prepareGuestGroups20261206()'), /Injected flush failure/);
  assert.ok(h.properties.has(pendingKey));
  assert.throws(() => h.run('finalizeGuestGroups20261206()'));
  assert.equal(finish(h).completed, true);
  assert.equal(h.urlFetch.requests.length, 0);
}
for (const write of groundwork.faults.rangeWrites) {
  const h = makeHarness(); h.faults.rangeWrite = { sheetName: write.sheetName, row: write.row, column: write.column };
  assert.throws(() => h.run('prepareGuestGroups20261206()'), /Injected range-write failure/);
  assert.equal(finish(h).completed, true);
}
const changedDuringPause = makeHarness(); changedDuringPause.run('prepareGuestGroups20261206()');
rows(changedDuringPause, 'Responses').push(['unexpected', 'receipt', 'unrelated']);
assert.throws(() => changedDuringPause.run('prepareGuestGroups20261206()'));
assert.throws(() => changedDuringPause.run('finalizeGuestGroups20261206()'));
const changedRoster = makeHarness(); changedRoster.run('prepareGuestGroups20261206()');
update(changedRoster, 'GuestRoster', 'guestId', 'rsvp_g058_p01', { firstName: 'Other' });
assert.throws(() => changedRoster.run('prepareGuestGroups20261206()'));

const importing = makeHarness(); importing.run('prepareGuestGroups20261206()'); importing.resetFaults();
importing.run('importGuestRoster()');
const importFlushes = importing.faults.flushCount;
for (let flush = 1; flush <= importFlushes; flush += 1) {
  const h = makeHarness(); h.run('prepareGuestGroups20261206()'); h.resetFaults(); h.faults.failAtFlush = flush;
  assert.throws(() => h.run('importGuestRoster()'), /Injected flush failure/);
  assert.ok(h.properties.has(pendingKey));
  assert.equal(finish(h).completed, true);
}
// Crash between writing the completed marker and deleting the checkpoint.
const cleanup = makeHarness(); cleanup.run('prepareGuestGroups20261206()'); cleanup.run('importGuestRoster()');
const originalProperties = cleanup.context.PropertiesService.getScriptProperties;
let failCleanup = true;
cleanup.context.PropertiesService.getScriptProperties = () => {
  const delegate = originalProperties();
  return { ...delegate, deleteProperty(name) {
    if (name === pendingKey && failCleanup) { failCleanup = false; throw new Error('Interrupted checkpoint cleanup'); }
    return delegate.deleteProperty(name);
  } };
};
assert.throws(() => cleanup.run('finalizeGuestGroups20261206()'), /Interrupted checkpoint cleanup/);
assert.ok(cleanup.properties.has(pendingKey)); assert.ok(cleanup.properties.has(doneKey));
assert.equal(cleanup.hostValue(cleanup.run('finalizeGuestGroups20261206()')).completed, true);
assert.equal(cleanup.properties.has(pendingKey), false);

// Optional local-only fresh workbook proof: never print or commit snapshot data.
if (process.argv[2]) {
  const snapshot = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const liveCandidate = JSON.parse(readFileSync(new URL('../../../src/content/rsvpRoster.json', import.meta.url), 'utf8'));
  const h = makeHarness(snapshot, stagedRows(liveCandidate));
  const frozen = Object.fromEntries(protectedTables.map((name) => [name, structuredClone(rows(h, name))]));
  const answerIds = new Set(records(h, 'Responses').map((row) => row.householdId));
  const answeredGuests = records(h, 'GuestDetails').filter((row) => answerIds.has(row.householdId));
  assert.equal(finish(h).completed, true);
  for (const name of protectedTables) {
    assert.ok(JSON.stringify(rows(h, name)) === JSON.stringify(frozen[name]), `${name} preservation failed; inspect private backup locally.`);
  }
  assert.ok(JSON.stringify(records(h, 'GuestDetails').filter((row) => answerIds.has(row.householdId)))
    === JSON.stringify(answeredGuests), 'Answered guest preservation failed; inspect private backup locally.');
  assert.equal(h.urlFetch.requests.length, 0);
  console.log('Private snapshot migration: all response/history/mail rows and answered guest rows preserved.');
}
console.log(`Scoped group migration passed: ${mutations.length} preflight guards, ${writeCount * 2 + importFlushes + 1} interrupted-write resumptions, exact protected records, no external calls.`);
