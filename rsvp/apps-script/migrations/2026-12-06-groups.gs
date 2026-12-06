/**
 * One-off administration helper. Add beside Code.gs in the editor; do not deploy.
 * Back up the private workbook, pause RSVP/name lookup/mail, and stage the reviewed
 * 90-row GuestRoster. Run preview, prepare, importGuestRoster, then finalize.
 * Keep all three switches paused until the independent workbook comparison passes.
 * This helper never changes switches, sends mail, or edits historical responses.
 * Jaap's pristine, unanswered row is retained in the private pre-migration backup.
 */
const GROUPS_20261206_PENDING_ = 'GROUPS_20261206_PENDING';
const GROUPS_20261206_DONE_ = 'GROUPS_20261206_DONE';
const GROUPS_20261206_MOVES_ = [
  ['rsvp_g037_p01', 'rsvp_g037', 'rsvp_g036'],
  ['rsvp_g039_p01', 'rsvp_g039', 'rsvp_g038'],
  ['rsvp_g049_p01', 'rsvp_g049', 'rsvp_g048'],
];
const GROUPS_20261206_MEMBERS_ = {
  rsvp_g036: ['rsvp_g036_p01'], rsvp_g037: ['rsvp_g037_p01'],
  rsvp_g038: ['rsvp_g038_p01'], rsvp_g039: ['rsvp_g039_p01'],
  rsvp_g040: ['rsvp_g040_p01', 'rsvp_g040_p02'],
  rsvp_g048: ['rsvp_g048_p01'], rsvp_g049: ['rsvp_g049_p01'],
};
const GROUPS_20261206_CHANGED_ = ['rsvp_g013', 'rsvp_g036', 'rsvp_g038',
  'rsvp_g040', 'rsvp_g048', 'rsvp_g050', 'rsvp_g058'];

function groups20261206Assert_(condition) {
  if (!condition) throw new Error('Group migration precondition failed; keep RSVP paused and inspect the private backup.');
}

function groups20261206Read_(spreadsheet) {
  const result = {};
  for (const name of Object.values(SHEETS_).concat(NAME_SHEETS_)) {
    const sheet = spreadsheet.getSheetByName(name);
    groups20261206Assert_(Boolean(sheet));
    const headers = HEADERS_[name];
    const range = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), headers.length);
    groups20261206Assert_(!range.getFormulas().some((row) => row.some(Boolean)));
    result[name] = range.getValues();
    groups20261206Assert_(arraysEqual_(result[name][0], headers));
  }
  return result;
}

function groups20261206Rows_(tables, name) {
  const headers = tables[name][0];
  return tables[name].slice(1).filter((row) => row.some((value) => value !== '' && value !== null))
    .map((row) => Object.fromEntries(headers.map((key, index) => [key, row[index] ?? ''])));
}

function groups20261206Protected_(tables) {
  const retired = GROUPS_20261206_MOVES_.map((move) => move[1]);
  const fingerprints = {};
  for (const name of ['Responses', 'Idempotency', 'Audit', 'EmailOutbox']) {
    fingerprints[name] = sha256Hex_(JSON.stringify(tables[name]));
  }
  const guests = groups20261206Rows_(tables, 'GuestDetails')
    .filter((row) => row.guestId !== 'rsvp_g040_p02' && !row.guestId.startsWith('rsvp_g058_'))
    .map((row) => ({ ...row, householdId: GROUPS_20261206_MOVES_
      .find((move) => move[0] === row.guestId)?.[1] || row.householdId }))
    .sort((a, b) => a.guestId.localeCompare(b.guestId));
  fingerprints.guests = sha256Hex_(JSON.stringify(guests));
  const invitations = groups20261206Rows_(tables, 'Invitations').filter((row) => row.householdId !== 'rsvp_g058')
    .map((row) => {
      const value = { ...row };
      if (GROUPS_20261206_CHANGED_.includes(row.householdId)) {
        value.displayName = ''; value.updatedAt = ''; value.active = true;
        if (row.householdId in GROUPS_20261206_MEMBERS_) {
          value.maxGuests = GROUPS_20261206_MEMBERS_[row.householdId].length;
        }
      }
      if (retired.includes(row.householdId)) value.active = true;
      return value;
    }).sort((a, b) => a.householdId.localeCompare(b.householdId));
  fingerprints.invitations = sha256Hex_(JSON.stringify(invitations));
  const directory = groups20261206Rows_(tables, 'NameDirectory')
    .filter((row) => !GROUPS_20261206_CHANGED_.includes(row.householdId))
    .map((row) => retired.includes(row.householdId) ? { ...row, active: true } : row);
  fingerprints.directory = sha256Hex_(JSON.stringify(directory));
  return fingerprints;
}

function groups20261206View_(tables) {
  return { getSheetByName(name) {
    const rows = tables[name];
    if (!rows) return null;
    return {
      getName: () => name, getLastRow: () => rows.length,
      getRange(row, column, rowCount = 1, columnCount = 1) {
        const values = () => Array.from({ length: rowCount }, (_, r) =>
          Array.from({ length: columnCount }, (_, c) => rows[row - 1 + r]?.[column - 1 + c] ?? ''));
        return { getValues: values, getDisplayValues: () => values().map((line) => line.map(String)),
          getFormulas: () => values().map((line) => line.map(() => '')) };
      },
    };
  } };
}

function groups20261206Plan_() {
  const properties = PropertiesService.getScriptProperties();
  const closeAt = Date.parse(getRequiredProperty_('RSVP_CLOSE_AT'));
  groups20261206Assert_(Number.isFinite(closeAt) && closeAt <= Date.now()
    && properties.getProperty('NAME_LOOKUP_ENABLED') === 'false'
    && properties.getProperty('CONFIRMATION_EMAIL_ENABLED') === 'false');
  const spreadsheet = getReadySpreadsheet_();
  const tables = groups20261206Read_(spreadsheet);
  const pendingRaw = properties.getProperty(GROUPS_20261206_PENDING_);
  const pending = pendingRaw ? JSON.parse(pendingRaw) : null;
  const rosterFingerprint = sha256Hex_(JSON.stringify(tables.GuestRoster));
  const protectedState = groups20261206Protected_(tables);
  groups20261206Assert_(!pending || (pending.version === 1 && pending.rosterFingerprint === rosterFingerprint
    && JSON.stringify(pending.protectedState) === JSON.stringify(protectedState)));
  const importPending = properties.getProperty('NAME_ROSTER_IMPORT_PENDING');
  groups20261206Assert_(!importPending || Boolean(pending));
  const ids = Object.keys(GROUPS_20261206_MEMBERS_);
  const guestRows = groups20261206Rows_(tables, 'GuestDetails');
  const guestMap = new Map(guestRows.map((row) => [row.guestId, row]));
  const invitations = groups20261206Rows_(tables, 'Invitations');
  const invitationMap = new Map(invitations.map((row) => [row.householdId, row]));
  const directory = groups20261206Rows_(tables, 'NameDirectory');
  groups20261206Assert_(guestMap.size === guestRows.length && invitationMap.size === invitations.length
    && new Set(directory.map((row) => row.householdId)).size === directory.length);
  const submissions = groups20261206Rows_(tables, 'Idempotency').filter((row) => row.operation === 'submit');
  groups20261206Assert_(!submissions.some((row) => row.status !== 'completed' || ids.includes(row.householdId))
    && !groups20261206Rows_(tables, 'Responses').some((row) => ids.includes(row.householdId))
    && !groups20261206Rows_(tables, 'Audit').some((row) => ids.includes(row.householdId)));
  for (const id of ids) {
    const invitation = invitationMap.get(id);
    const entry = directory.find((row) => row.householdId === id);
    const originalCount = GROUPS_20261206_MEMBERS_[id].length;
    const targetCount = ['rsvp_g036', 'rsvp_g038', 'rsvp_g048'].includes(id) ? 2 : id === 'rsvp_g040' ? 1 : originalCount;
    groups20261206Assert_(invitation && entry && Number(invitation.currentRevision) === 0
      && invitation.invitationVariant === 'evening' && invitation.mealChoiceRequired === false
      && (Number(invitation.maxGuests) === originalCount || (pending && Number(invitation.maxGuests) === targetCount))
      && (invitation.active === true || (pending && invitation.active === false))
      && (entry.active === true || (pending && entry.active === false)));
  }
  const expectedIds = Object.values(GROUPS_20261206_MEMBERS_).flat();
  groups20261206Assert_(guestRows.filter((row) => ids.includes(row.householdId))
    .every((row) => expectedIds.includes(row.guestId)));
  for (const guestId of expectedIds) {
    const guest = guestMap.get(guestId);
    if (!guest && guestId === 'rsvp_g040_p02' && pending) continue;
    const original = Object.keys(GROUPS_20261206_MEMBERS_).find((id) => GROUPS_20261206_MEMBERS_[id].includes(guestId));
    const target = GROUPS_20261206_MOVES_.find((move) => move[0] === guestId)?.[2] || original;
    groups20261206Assert_(guest && (guest.householdId === original || (pending && guest.householdId === target))
      && Number(guest.revision) === 0 && guest.attending === '' && guest.mealChoice === '' && guest.updatedAt === '');
  }
  const roster = groups20261206Rows_(tables, 'GuestRoster');
  const rosterMap = new Map(roster.map((row) => [row.guestId, row]));
  groups20261206Assert_(roster.length === 90 && rosterMap.size === 90
    && new Set(roster.map((row) => row.householdId)).size === 55
    && roster.every((row) => row.searchEnabled === true && row.reviewNote === '')
    && !rosterMap.has('rsvp_g040_p02'));
  for (const guest of guestRows) {
    if (!guest.guestId.startsWith('rsvp_g') || guest.guestId === 'rsvp_g040_p02') continue;
    const desired = rosterMap.get(guest.guestId);
    const target = GROUPS_20261206_MOVES_.find((move) => move[0] === guest.guestId)?.[2] || guest.householdId;
    groups20261206Assert_(desired && desired.householdId === target && desired.firstName === guest.displayName
      && desired.invitationVariant === invitationMap.get(guest.householdId)?.invitationVariant);
  }
  for (const row of roster) {
    if (guestMap.has(row.guestId)) continue;
    groups20261206Assert_(row.householdId === 'rsvp_g058' && row.invitationVariant === 'evening'
      && row.familyNames === '' && ((row.guestId === 'rsvp_g058_p01' && row.firstName === 'Pim')
        || (row.guestId === 'rsvp_g058_p02' && row.firstName === 'Rowina')));
  }
  groups20261206Assert_(rosterMap.get('rsvp_g058_p01')?.firstName === 'Pim'
    && rosterMap.get('rsvp_g058_p02')?.firstName === 'Rowina');
  const projected = { ...tables, GuestDetails: tables.GuestDetails.map((row) => row.slice()),
    Invitations: tables.Invitations.map((row) => row.slice()), NameDirectory: tables.NameDirectory.map((row) => row.slice()) };
  for (const row of projected.GuestDetails.slice(1)) {
    const move = GROUPS_20261206_MOVES_.find((item) => item[0] === row[1]);
    if (move) row[0] = move[2];
    if (row[1] === 'rsvp_g040_p02') row.fill('');
  }
  for (const move of GROUPS_20261206_MOVES_) {
    projected.Invitations.find((row) => row[0] === move[1])[7] = false;
    projected.NameDirectory.find((row) => row[0] === move[1])[3] = false;
  }
  const importPlan = guestRosterImportPlan_(groups20261206View_(projected));
  const summary = guestRosterSummary_(importPlan);
  groups20261206Assert_(summary.readyGroups === 55 && summary.readyGuests === 90 && summary.excludedGroups === 0
    && importPlan.plans.filter((group) => group.changed).every((group) => GROUPS_20261206_CHANGED_.includes(group.householdId)));
  return { spreadsheet, tables, projected, pending, rosterFingerprint, protectedState, summary };
}

function previewGuestGroups20261206() {
  return withScriptLock_(() => groups20261206Plan_().summary);
}

function prepareGuestGroups20261206() {
  return withScriptLock_(() => {
    const properties = PropertiesService.getScriptProperties();
    if (properties.getProperty(GROUPS_20261206_DONE_) && !properties.getProperty(GROUPS_20261206_PENDING_)) {
      return { alreadyCompleted: true };
    }
    const plan = groups20261206Plan_();
    if (!plan.pending) properties.setProperty(GROUPS_20261206_PENDING_, JSON.stringify({
      version: 1, rosterFingerprint: plan.rosterFingerprint, protectedState: plan.protectedState,
    }));
    // Retire old access first. Target groups remain globally paused until import completes.
    for (const name of ['Invitations', 'NameDirectory', 'GuestDetails']) {
      for (let index = 1; index < plan.projected[name].length; index += 1) {
        if (JSON.stringify(plan.tables[name][index]) === JSON.stringify(plan.projected[name][index])) continue;
        plan.spreadsheet.getSheetByName(name).getRange(index + 1, 1, 1, HEADERS_[name].length)
          .setValues([plan.projected[name][index]]);
        SpreadsheetApp.flush();
      }
    }
    const verified = groups20261206Plan_();
    return { prepared: true, ...verified.summary };
  });
}

function finalizeGuestGroups20261206() {
  return withScriptLock_(() => {
    const properties = PropertiesService.getScriptProperties();
    const done = properties.getProperty(GROUPS_20261206_DONE_);
    if (done && !properties.getProperty(GROUPS_20261206_PENDING_)) return { alreadyCompleted: true };
    const plan = groups20261206Plan_();
    groups20261206Assert_((!done || done === plan.rosterFingerprint) && plan.pending && !properties.getProperty('NAME_ROSTER_IMPORT_PENDING')
      && plan.summary.changedGroups === 0);
    for (const name of ['Invitations', 'NameDirectory', 'GuestDetails']) {
      groups20261206Assert_(JSON.stringify(plan.tables[name]) === JSON.stringify(plan.projected[name]));
    }
    properties.setProperty(GROUPS_20261206_DONE_, plan.rosterFingerprint);
    properties.deleteProperty(GROUPS_20261206_PENDING_);
    return { completed: true, ...plan.summary };
  });
}
