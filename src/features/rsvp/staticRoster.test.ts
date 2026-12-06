import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStaticRoster, publicRsvpRoster, searchStaticRoster, staticGroupDisplayName, type StaticRosterGroup } from './staticRoster';

const examples: StaticRosterGroup[] = [
  {
    householdId: 'example-day',
    familyNames: ['Voorbeeld', 'de Test'],
    invitationVariant: 'day',
    guests: [{ guestId: 'example-alex', firstName: 'Alex' }, { guestId: 'example-zoe', firstName: 'Zoë' }],
  },
  {
    householdId: 'example-evening',
    familyNames: ['Voorbeeld'],
    invitationVariant: 'evening',
    guests: [{ guestId: 'example-sam', firstName: 'Sam' }],
  },
  {
    householdId: 'example-no-surname',
    familyNames: [],
    invitationVariant: 'day',
    guests: [{ guestId: 'example-ines', firstName: 'Inès' }],
  },
];

test('de openbare lijst bevat alleen expliciete publieke velden en unieke groepen/personen', () => {
  const roster = { version: 1, groups: examples };
  assert.deepEqual(parseStaticRoster(roster), roster);
  assert.equal(staticGroupDisplayName(examples[0]), 'Alex & Zoë — Voorbeeld / de Test');
  assert.equal(staticGroupDisplayName(examples[2]), 'Inès');
  assert.throws(() => parseStaticRoster({ ...roster, source: 'private' }));
  for (const extra of ['email', 'address', 'reviewNote', 'searchEnabled', 'tokenHash']) {
    assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], [extra]: 'private' }] }));
  }
  assert.throws(() => parseStaticRoster({ version: 2, groups: examples }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [examples[0], examples[0]] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [examples[0], { ...examples[1], guests: examples[0].guests }] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], invitationVariant: 'maybe' }] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], guests: [] }] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], familyNames: ['Voorbeeld?'] }] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], familyNames: ['Voorbéeld', 'VOORBEELD'] }] }));
  assert.throws(() => parseStaticRoster({ version: 1, groups: [{ ...examples[0], householdId: '../private' }] }));
});

test('twee ononderscheidbare groepsnamen worden afgewezen voordat gasten kunnen kiezen', () => {
  assert.throws(() => parseStaticRoster({ version: 1, groups: [examples[2], {
    ...examples[2], householdId: 'example-other', guests: [{ guestId: 'example-other-guest', firstName: 'INES' }],
  }] }));
});

test('zoeken vindt ieder groepslid en iedere familienaam zonder hoofdletters of accenten', () => {
  for (const query of ['ALex', 'zoe', 'ZOE\u0308', 'de test', 'alex voorbeeld', ' zoë ']) {
    assert.deepEqual(searchStaticRoster(query, examples), {
      matches: [{ householdId: 'example-day', displayName: 'Alex & Zoë — Voorbeeld / de Test' }], tooMany: false,
    });
  }
  assert.deepEqual(searchStaticRoster('ines', examples).matches, [{ householdId: 'example-no-surname', displayName: 'Inès' }]);
  assert.deepEqual(searchStaticRoster('voorbeeld', examples).matches.map((group) => group.householdId), ['example-day', 'example-evening']);
});

test('zoeken ondersteunt samengestelde voornamen en apostrofs in familienamen', () => {
  const groups: StaticRosterGroup[] = [{ householdId: 'example-punctuation', invitationVariant: 'day',
    familyNames: ['O’Voorbeeld'], guests: [{ guestId: 'example-double', firstName: 'Marie-Lou' }] }];
  for (const query of ['marie lou', 'marie-lou', 'ovoorbeeld', "o'voorbeeld", 'O’Voorbeeld']) {
    assert.equal(searchStaticRoster(query, groups).matches.length, 1);
  }
});

test('een lege, te korte of ongeldige naam geeft geen lijst terug', () => {
  for (const query of ['', 'A', ' A ', '-.', '12', 'A?', 'x'.repeat(81), 'onbekende naam']) {
    assert.deepEqual(searchStaticRoster(query, examples), { matches: [], tooMany: false });
  }
});

test('meer dan acht treffers vraagt om een specifiekere naam zonder afgekorte lijst', () => {
  const names = ['Amber', 'Berit', 'Cleo', 'Dara', 'Ellis', 'Faye', 'Guus', 'Hugo', 'Iris'];
  const groups = Array.from({ length: 9 }, (_, index): StaticRosterGroup => ({
    householdId: `example-${index}`, invitationVariant: 'day', familyNames: ['Voorbeeld'],
    guests: [{ guestId: `example-person-${index}`, firstName: `Alex ${names[index]}` }],
  }));
  assert.equal(searchStaticRoster('Voorbeeld', groups.slice(0, 8)).matches.length, 8);
  assert.deepEqual(searchStaticRoster('Voorbeeld', groups), { matches: [], tooMany: true });
  assert.deepEqual(searchStaticRoster('Alex Amber', groups).matches.map((group) => group.householdId), ['example-0']);
});

test('typen en zoeken werkt geheel lokaal zonder netwerkverzoek', () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Zoeken mag geen netwerk gebruiken.'); };
  try {
    assert.equal(searchStaticRoster('zoe', examples).matches[0]?.householdId, 'example-day');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('de aangevulde lijst behoudt de oorspronkelijke groeps- en persoons-IDs, ook voor eerder gereserveerde groepen', () => {
  // These identities were allocated before invitations were sent. Names can be
  // corrected; membership changes require an explicit, reviewed migration.
  const originalGroups = [
    ['Anne', 'Trees'], ['Alyne'], ['Yulia', 'Francis'], ['Nelleke'], ['Dineke'], ['Joke'],
    ['Wout', 'Riny', 'Petra'], ['Fleur'], ['Miguel'], ['Lisa', 'Bob'], ['Lianne', 'Sjoerd'],
    ['Naomi'], ['Vera', 'Rafiq'], ['Hannah', 'Riaad'], ['Lisette', 'Stijn'], ['Jenna', 'Luciën'],
    ['Kimberley', 'Stan'], ['Fleur'], ['Mélanie', 'Luuk'], ['Mandy', 'Max'], ['Beppe'],
    ['Bernadette', 'Diego'], ['Derrel', 'Tayna'], ['Felice', 'Milan'], ['Arif', 'Bart'],
    ['Christy', 'Ruben'], ['Wieger', 'Iduna'], ['Orlando'], ['Tim', 'Demi'], ['Oma Dolly'],
    ['Diede', 'Jiske'], ['Emil'], ['Maaike'], ['Marten'], ['Liza', 'Alper'], ['Elsemieke'],
  ];
  for (const [index, names] of originalGroups.entries()) {
    const householdId = `rsvp_g${String(index + 1).padStart(3, '0')}`;
    const group = publicRsvpRoster.groups.find((candidate) => candidate.householdId === householdId);
    assert.ok(group, `Bestaande groep ${householdId} ontbreekt`);
    assert.deepEqual(group.guests.slice(0, names.length), names.map((firstName, person) => ({
      guestId: `${householdId}_p${String(person + 1).padStart(2, '0')}`,
      firstName,
    })));
    // Martin was added later; Bas joins Elsemieke through an explicit migration.
    assert.equal(group.guests.length, names.length + (['rsvp_g022', 'rsvp_g036'].includes(householdId) ? 1 : 0));
  }
  const newGroups = publicRsvpRoster.groups.filter((group) => Number(group.householdId.slice(-3)) > 36);
  assert.deepEqual(newGroups.map((group) => group.householdId), Array.from({ length: 22 }, (_, index) =>
    `rsvp_g${String(index + 37).padStart(3, '0')}`).filter(id => !['rsvp_g037', 'rsvp_g039', 'rsvp_g049'].includes(id)));
});

test('Martin sluit met een nieuw persoons-ID aan bij de bestaande groep van Bernadette en Diego', () => {
  const group = publicRsvpRoster.groups.find((candidate) => candidate.householdId === 'rsvp_g022');
  assert.ok(group);
  assert.deepEqual(group.guests, [
    { guestId: 'rsvp_g022_p01', firstName: 'Bernadette' },
    { guestId: 'rsvp_g022_p02', firstName: 'Diego' },
    { guestId: 'rsvp_g022_p03', firstName: 'Martin' },
  ]);
  assert.deepEqual(group.familyNames, ['Garcia', 'Joosen']);
  assert.equal(group.invitationVariant, 'day');
  for (const query of ['Martin', 'Martin Garcia', 'Martin Joosen']) {
    assert.deepEqual(searchStaticRoster(query), {
      matches: [{ householdId: 'rsvp_g022', displayName: 'Bernadette & Diego & Martin — Garcia / Joosen' }],
      tooMany: false,
    });
  }
});

test('de bevestigde indeling bevat 52 daggasten en 38 avondgasten zonder maaltijdbeleid te verwisselen', () => {
  assert.equal(publicRsvpRoster.groups.length, 55);
  for (const group of publicRsvpRoster.groups) {
    const number = Number(group.householdId.slice(-3));
    assert.equal(group.invitationVariant, number <= 30 || number === 32 ? 'day' : 'evening');
  }
  for (const [variant, expectedGroups, expectedPeople] of [['day', 31, 52], ['evening', 24, 38]] as const) {
    const groups = publicRsvpRoster.groups.filter((group) => group.invitationVariant === variant);
    assert.equal(groups.length, expectedGroups);
    assert.equal(groups.reduce((sum, group) => sum + group.guests.length, 0), expectedPeople);
  }
});

test('beide Fleurs en beide groepen met Bas zijn herkenbaar afzonderlijk te kiezen', () => {
  assert.deepEqual(searchStaticRoster('Fleur').matches.map((match) => [match.householdId, match.displayName]).sort(), [
    ['rsvp_g008', 'Fleur — van der Steen'],
    ['rsvp_g018', 'Fleur — Van Beek'],
  ]);
  assert.deepEqual(searchStaticRoster('Bas').matches.map((match) => [match.householdId, match.displayName]).sort(), [
    ['rsvp_g036', 'Elsemieke & Bas — van Bommel / Ippen'],
    ['rsvp_g054', 'Bas & Ryanne'],
  ]);
});

test('gecorrigeerde familienamen en nieuwe personen zoeken naar dezelfde blijvende groep', () => {
  const searches: Array<[string, string[]]> = [
    ['moller', ['rsvp_g009']], ['lianne eilander', ['rsvp_g011']], ['lucien', ['rsvp_g016']],
    ['melanie', ['rsvp_g019']], ['stellingwerff', ['rsvp_g030']], ['sanders', ['rsvp_g033', 'rsvp_g034']],
    ['daskapan', ['rsvp_g035']], ['sanne gort', ['rsvp_g040']],
    ['joosen', ['rsvp_g022', 'rsvp_g025', 'rsvp_g048', 'rsvp_g050']], ['arif joosen', ['rsvp_g025']],
    ['michel joosen', ['rsvp_g050']], ['vera van hugten', ['rsvp_g013']],
    ['jia li', ['rsvp_g056']], ['corneel rog', ['rsvp_g057']],
  ];
  for (const [query, expected] of searches) {
    const result = searchStaticRoster(query);
    assert.equal(result.tooMany, false);
    assert.deepEqual(result.matches.map((group) => group.householdId).sort(), expected, query);
  }
  assert.equal(searchStaticRoster('stellingwerf').matches[0]?.displayName, 'Oma Dolly — Garcia / Stellingwerff');
  assert.equal(searchStaticRoster('moller').matches[0]?.displayName, 'Miguel — Möller');
  assert.equal(searchStaticRoster('lucien').matches[0]?.displayName, 'Jenna & Luciën — The');
  assert.equal(searchStaticRoster('melanie').matches[0]?.displayName, 'Mélanie & Luuk — van Barreveld');
  assert.equal(searchStaticRoster('lisette zwartkruis').matches[0]?.displayName, 'Lisette & Stijn — Zwartkruis');
});

test('samengevoegde groepen blijven via ieder lid vindbaar met behoud van persoons-IDs', () => {
  for (const [householdId, members] of [
    ['rsvp_g036', [['rsvp_g036_p01', 'Elsemieke'], ['rsvp_g037_p01', 'Bas']]],
    ['rsvp_g038', [['rsvp_g038_p01', 'Maxime'], ['rsvp_g039_p01', 'Leon']]],
    ['rsvp_g048', [['rsvp_g049_p01', 'Angelo'], ['rsvp_g048_p01', 'Marjon']]],
    ['rsvp_g058', [['rsvp_g058_p01', 'Pim'], ['rsvp_g058_p02', 'Rowina']]],
  ] as const) {
    const group = publicRsvpRoster.groups.find(candidate => candidate.householdId === householdId);
    assert.ok(group);
    assert.deepEqual(group.guests, members.map(([guestId, firstName]) => ({ guestId, firstName })));
    assert.equal(group.invitationVariant, 'evening');
    for (const [, firstName] of members) {
      assert.ok(searchStaticRoster(firstName).matches.some(match => match.householdId === householdId));
    }
  }
  assert.deepEqual(searchStaticRoster('Jaap').matches, []);
  assert.equal(searchStaticRoster('Sanne').matches[0]?.displayName, 'Sanne — Gort');
  assert.ok(!publicRsvpRoster.groups.some(group => ['rsvp_g037', 'rsvp_g039', 'rsvp_g049'].includes(group.householdId)));
});
