import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const defaultDist = fileURLToPath(new URL('../', import.meta.url));
const defaultRegister = new URL('./lernnetz-audit-v34.csv', import.meta.url);
const registerHeader = 'Register-ID;Ursprung;Verbindungstyp;Quelle;Ziel;Lernziel (Deutsch);Lernziel (简体中文);Freigabekontext;Stand;Priorität der früheren Prüfung';
const reviewContext = 'Nur außerhalb einer laufenden Prüfung oder in der Nachbereitung';
const trainingContext = 'Üben';
const pairKey = (from, to) => JSON.stringify([from, to].sort());
const ownKey = (from, to) => JSON.stringify([from, to]);

function parseRegister(input) {
  const [header, ...lines] = input.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/u);
  if (header !== registerHeader) throw Error('Unbekanntes Spaltenformat des v34-Registers');
  const ids = new Set();
  const pairs = new Set();
  return lines.map(line => {
    const parts = line.split(';');
    const [id, origin, kind, from, to, de, zh, context, stand, priority] = parts;
    if (parts.length < 9 || parts.length > 10 || !id || !from || !to || from === to ||
      !de || !/\p{Script=Han}/u.test(zh) || ids.has(id) || pairs.has(pairKey(from, to))) {
      throw Error(`Ungültige oder doppelte Registerzeile ${line}`);
    }
    ids.add(id);
    pairs.add(pairKey(from, to));
    return {id, origin, kind, from, to, reason: [de, zh], context, stand, priority: priority ?? ''};
  });
}

function collectLinks(network, crossLinks, directVerbAssignment, originalVerbRecommendations, originalEntryLinks, reviewedSkills, reviewedEntries) {
  const links = [];
  const push = (file, symbol, kind, from, to, details = {}) => {
    links.push({origin: `modules/study/${file}.js#${symbol}`, kind, from, to, ...details});
  };
  for (const {a, b, kind} of network.edges) {
    push('skill-network-model', 'createNetwork', kind, a, b);
  }
  for (const [from, to, de, zh] of crossLinks) {
    push('skill-network-cross-links', 'crossLinks', 'authored', from, to, {reason: [de, zh]});
  }
  for (const [from, ids] of Object.entries(directVerbAssignment)) {
    for (const id of ids) push('skill-network-direct-verb-data', 'directVerbAssignment', 'fixed', from, `verb:${id}`);
  }
  for (const [from, rows] of Object.entries(originalVerbRecommendations)) {
    for (const [kind, id] of rows) push('skill-network-verb-module', 'originalVerbRecommendations', 'reference', from, `${kind}:${id}`);
  }
  for (const [index, [from, to, de, zh, review]] of originalEntryLinks.entries()) {
    const registerId = `Kurs-${String(index + 1).padStart(2, '0')}`;
    push('skill-network-entry-links', 'originalEntryLinks', 'exercise', from.join('/'), to.join('/'), {
      registerId, reason: [de, zh], context: review ? reviewContext : trainingContext,
    });
  }
  for (const [registerId, priority, from, kind, to, de, zh] of reviewedSkills) {
    push('skill-network-reviewed-round2', 'reviewedSkills', 'reference', from, `${kind}:${to}`, {
      registerId, priority, reason: [de, zh], context: trainingContext,
    });
  }
  for (const [registerId, priority, from, to, de, zh] of reviewedEntries) {
    push('skill-network-reviewed-round2', 'reviewedEntries', 'exercise', from, to, {
      registerId, priority, reason: [de, zh], context: trainingContext,
    });
  }
  return links;
}

function findExcludedPairs(register, links) {
  const excluded = new Map(register.filter(row => row.context === 'Ausgeschlossen').map(row => [pairKey(row.from, row.to), row]));
  return links.flatMap(link => {
    const row = excluded.get(pairKey(link.from, link.to));
    return row ? [{id: row.id, origin: link.origin, from: link.from, to: link.to, decision: 'Ausgeschlossenes Paar entfernen'}] : [];
  });
}

// Accept the same stable endpoint IDs as the register, regardless of the order
// in which the consumer renders a reviewed pair.
export function assertExcludedPairs(register, links) {
  const violations = findExcludedPairs(register, links);
  if (violations.length) {
    throw Error(violations.map(row => `${row.id}: ${row.from} → ${row.to} (${row.origin})`).join('\n'));
  }
}

function verifyRegister(register, targets, links) {
  const recorded = new Map();
  for (const link of links) {
    if (!link.registerId) continue;
    const rows = recorded.get(link.registerId) ?? [];
    rows.push(link);
    recorded.set(link.registerId, rows);
  }
  return register.map(row => {
    const sources = recorded.get(row.id) ?? [];
    const [source] = sources;
    const from = targets.get(row.from);
    const to = targets.get(row.to);
    const issues = [];
    const type = to?.kind === 'entry' ? 'Aufgabe → Aufgabe' : to?.kind === 'verb' ? 'Lernschritt → Verb' : 'Lernschritt → Grammatik';
    const origin = row.id.startsWith('Kurs-') ? 'Ältere Kursanalyse' : 'Terra/Astra';
    if (!from || !to) issues.push('Ziel-ID fehlt');
    if (row.kind !== type || from?.kind !== (type === 'Aufgabe → Aufgabe' ? 'entry' : 'step') || row.origin !== origin) {
      issues.push('Quelltyp, Zieltyp oder Ursprung stimmt nicht');
    }
    if (row.context === 'Ausgeschlossen') {
      if (source || row.stand !== 'Gestrichen') issues.push('Ausschluss im Register stimmt nicht');
    } else {
      if (sources.length !== 1 || source.from !== row.from || source.to !== row.to ||
        JSON.stringify(source.reason) !== JSON.stringify(row.reason) || source.context !== row.context ||
        (source.priority ?? '') !== row.priority || row.stand !== 'In v34 hinterlegt') {
        issues.push('Endpunkte, Begründung, Kontext, Priorität oder Herkunft weichen vom Verbindungsregister ab');
      }
      if ((row.context === reviewContext) !== Boolean(from?.exam || to?.exam)) {
        issues.push('Prüfungsmarkierung passt nicht zum Katalog');
      }
    }
    const decision = issues.length ? 'Manuell klären' : source ? 'Übernommen' : 'Ausgeschlossen';
    return {...row, source: source?.origin ?? null, fromRoute: from?.href ?? null, toRoute: to?.href ?? null, decision, issues};
  });
}

function findOverlap(links) {
  const groups = new Map();
  for (const link of links) {
    const key = pairKey(link.from, link.to);
    const group = groups.get(key) ?? [];
    group.push(link);
    groups.set(key, group);
  }
  return [...groups.values()].filter(rows => rows.length > 1).map(rows => ({
    from: rows[0].from,
    to: rows[0].to,
    sources: rows.map(({kind, origin, reason}) => ({kind, origin, reason})),
    decision: rows.every(row => ['relation', 'authored'].includes(row.kind)) && rows.some(row => row.kind === 'authored')
      ? 'Redaktionelle Begründung im Fokus bevorzugen und beide Quellen erhalten'
      : 'Quellen und Funktionen erhalten',
  }));
}

export async function loadAudit(distDirectory = defaultDist, registerFile = defaultRegister) {
  const dist = pathToFileURL(resolve(distDirectory) + sep);
  const json = async path => JSON.parse(await readFile(new URL(path, dist), 'utf8'));
  const study = name => import(new URL(`modules/study/${name}.js`, dist));
  const [
    {createNetwork}, {validateCatalogue, validateSet}, {directEntryHref}, {crossLinks}, {verbAssignment}, {directVerbAssignment},
    {originalVerbRecommendations, verbRecommendations, parseVerbIndex, verbNodes}, {originalEntryLinks, entryLinks}, {reviewedSkills, reviewedEntries},
    rawCatalogue, rawLanguageIndex, input,
  ] = await Promise.all([
    study('skill-network-model'), study('model'), study('skill-network-catalog-model'), study('skill-network-cross-links'),
    study('skill-network-direct-verbs'), study('skill-network-direct-verb-data'), study('skill-network-verb-module'),
    study('skill-network-entry-links'), study('skill-network-reviewed-round2'), json('inhalte/lernen/katalog.json'),
    json('verben/catalog-index.json'), readFile(registerFile, 'utf8'),
  ]);
  const register = parseRegister(input);
  const active = register.filter(row => row.context !== 'Ausgeschlossen');
  if (active.length !== 50 || register.length !== 52) throw Error('Erwartet werden 50 Freigaben und zwei Ausschlüsse im v34-Register');

  const network = createNetwork();
  const languageIndex = parseVerbIndex(rawLanguageIndex);
  const assignments = verbAssignment(languageIndex, directVerbAssignment);
  const sets = validateCatalogue(rawCatalogue);
  const entriesBySet = await Promise.all(sets.map(async set => validateSet(await json(`inhalte/lernen/sets/${set.file}`), set)));
  const links = collectLinks(network, crossLinks, directVerbAssignment, originalVerbRecommendations, originalEntryLinks, reviewedSkills, reviewedEntries);
  const issues = [];
  const targets = new Map();
  function addTarget(target) {
    if (targets.has(target.id)) issues.push({id: target.id, origin: target.origin, decision: 'Mehrdeutige Ziel-ID korrigieren'});
    targets.set(target.id, target);
  }
  for (const set of sets) {
    const exam = set.track === 'pruefung';
    addTarget({id: set.id, kind: 'set', href: `./#${set.area}/${set.id}`, origin: 'inhalte/lernen/katalog.json', exam, track: set.track ?? null});
  }
  const withAudio = new Set();
  for (const [index, set] of sets.entries()) {
    for (const entry of entriesBySet[index]) {
      const id = `${set.id}/${entry.id}`;
      addTarget({id, kind: 'entry', href: directEntryHref(set, entry), origin: `inhalte/lernen/sets/${set.file}`, exam: set.track === 'pruefung', type: entry.type});
      if (entry.audio?.normal) withAudio.add(id);
    }
  }
  for (const node of network.nodes) {
    const source = node.step?.source?.join('/');
    const audioSource = node.step?.audioSource?.join('/');
    const origin = node.group === 'zug' ? 'modules/study/rail-pilot-data.js' : 'modules/study/skill-tree-data.js';
    if (source && targets.get(source)?.kind !== 'entry') issues.push({id: node.id, origin, decision: `Aufgabenquelle ${source} korrigieren`});
    if (audioSource && !withAudio.has(audioSource)) issues.push({id: node.id, origin, decision: `Audioquelle ${audioSource} korrigieren`});
    addTarget({id: node.id, kind: node.kind, href: `./${node.href}`, origin, group: node.group ?? null, ...(source && {source}), ...(audioSource && {audioSource})});
  }
  for (const {id, kind, href} of languageIndex.items) {
    addTarget({id, kind, href, origin: 'verben/catalog-index.json'});
  }

  const combinedExercises = entryLinks.map(([from, to, de, zh, review, priority]) => ({
    origin: 'modules/study/skill-network-entry-links.js#entryLinks', from: from.join('/'), to: to.join('/'),
    reason: [de, zh], context: review ? reviewContext : trainingContext, priority,
  }));
  const combinedCards = Object.keys(verbRecommendations).flatMap(from => verbNodes(languageIndex, from).map(({id, reason, priority}) => ({
    origin: 'modules/study/skill-network-verb-module.js#verbRecommendations', from, to: id,
    reason, context: trainingContext, priority,
  })));
  // Also check the raw combined recommendations, including rows the consumer
  // may omit because the target does not resolve to a language card.
  const combinedRaw = Object.entries(verbRecommendations).flatMap(([from, rows]) => rows.map(([kind, id]) => ({
    origin: 'modules/study/skill-network-verb-module.js#verbRecommendations', from, to: `${kind}:${id}`,
  })));
  const endpointLinks = [...links, ...combinedExercises, ...combinedRaw];
  issues.push(...findExcludedPairs(register, endpointLinks));
  const publishedPairs = new Map();
  for (const link of [...combinedExercises, ...combinedCards]) {
    const key = ownKey(link.from, link.to);
    const published = publishedPairs.get(key) ?? [];
    published.push(link);
    publishedPairs.set(key, published);
  }
  for (const link of endpointLinks) {
    const missing = [link.from, link.to].filter(id => !targets.has(id));
    if (missing.length) issues.push({...link, decision: `Fehlende Ziel-ID korrigieren: ${missing.join(', ')}`});
    const published = publishedPairs.get(ownKey(link.from, link.to));
    if (link.registerId && !published?.some(row => row.context === link.context && row.priority === link.priority &&
      JSON.stringify(row.reason) === JSON.stringify(link.reason))) {
      issues.push({...link, decision: 'Freigegebene Verbindung oder Metadaten fehlen in der verwendeten Datenquelle'});
    }
  }
  const registerRows = verifyRegister(register, targets, links);
  for (const row of registerRows.filter(row => row.issues.length)) {
    issues.push({id: row.id, origin: row.source ?? row.origin, decision: row.decision, detail: row.issues});
  }
  const overlaps = findOverlap(links);
  const countTargets = kind => [...targets.values()].filter(row => row.kind === kind).length;
  return {
    summary: {
      targetCount: targets.size, hubs: countTargets('hub'), steps: countTargets('step'), pilotEntries: countTargets('pilot'),
      sets: sets.length, entries: countTargets('entry'), modules: sets.filter(set => set.track === 'modul').length,
      examSets: sets.filter(set => set.track === 'pruefung').length, verbs: countTargets('verb'), grammar: countTargets('grammar'),
      directVerbSites: assignments.bySkill.size, sourceRelations: network.edges.filter(edge => edge.kind === 'relation').length,
      authoredRelations: crossLinks.length, originalLanguageReferences: Object.values(originalVerbRecommendations).flat().length,
      registerActive: active.length, registerExcluded: register.length - active.length,
      registerReview: active.filter(row => row.context === reviewContext).length,
      registerReserve: active.filter(row => row.priority === 'Reserve').length, overlapPairs: overlaps.length,
    },
    targets: [...targets.values()], links, register: registerRows, overlaps, issues,
  };
}

// Key links by source, purpose and endpoints so that a second authoring source
// stays visible even when the UI represents the pair with a single line.
export function compareAudit(baseline, current) {
  function compare(beforeRows, afterRows, keyFor) {
    const beforeByKey = new Map(beforeRows.map(row => [keyFor(row), row]));
    const afterByKey = new Map(afterRows.map(row => [keyFor(row), row]));
    return [...new Set([...beforeByKey.keys(), ...afterByKey.keys()])].flatMap(key => {
      const before = beforeByKey.get(key) ?? null;
      const after = afterByKey.get(key) ?? null;
      if (JSON.stringify(before) === JSON.stringify(after)) return [];
      const decision = !after ? 'Entfall prüfen' : !before ? 'Zugang für neuen Bestand prüfen' : 'Änderung und Rückwärtskompatibilität prüfen';
      return [{key, origin: (after ?? before).origin, before, after, decision}];
    });
  }
  return {
    targets: compare(baseline.targets, current.targets, row => row.id),
    links: compare(baseline.links, current.links, row => JSON.stringify([row.origin, row.kind, row.from, row.to])),
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const {values} = parseArgs({options: {dist: {type: 'string'}, against: {type: 'string'}, summary: {type: 'boolean'}}});
  const current = await loadAudit(values.dist);
  const comparison = values.against ? compareAudit(await loadAudit(values.against), current) : undefined;
  const report = values.summary ? {summary: current.summary, issues: current.issues} : current;
  console.log(JSON.stringify({...report, ...(comparison && {comparison})}, null, 2));
  if (current.issues.length) process.exitCode = 1;
}
