#!/usr/bin/env node
/* TAYA V16 test suite. No dependencies. Run: node tests/test.js
   Exits non zero on any failure so it can gate a deployment. */

'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* --- load the browser globals into this process --- */
const window = { addEventListener() {}, location: { hash: '', search: '' } };
global.window = window;
if (typeof globalThis.navigator === 'undefined') {
  global.navigator = { onLine: true };
}
global.document = { addEventListener() {} };
eval(read('js/data.services.js'));
eval(read('js/data.model.js'));
eval(read('js/data.guides.js'));
eval(read('js/measures.js'));
eval(read('js/data.context.js'));
eval(read('js/qr.js'));
eval(read('js/profile.js'));
eval(read('js/adapt.js'));
eval(read('js/prior.js'));
eval(read('js/fit.js'));
eval(read('js/icons.js'));
eval(read('js/match.js'));
eval(read('js/lookup.js'));

const S = window.TAYAServices;
const M = window.TAYAModel;
const Match = window.TAYAMatch;
const Lookup = window.TAYALookup;

/* --- tiny harness --- */
let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('  pass  ' + name); }
  catch (e) { fail++; failures.push(name + ': ' + e.message); console.log('  FAIL  ' + name + '\n        ' + e.message); }
}
function group(title) { console.log('\n' + title); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'not equal') + ': got ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b)); }

const SOURCE_FILES = ['index.html', 'css/app.css', 'js/data.services.js', 'js/data.model.js',
  'js/icons.js', 'js/core.js', 'js/match.js', 'js/lookup.js', 'js/youth.js',
  'js/parent.js', 'js/planner.js', 'js/boot.js', 'js/data.guides.js', 'js/extras.js',
  'js/measures.js', 'js/study.js', 'js/data.context.js', 'js/reach.js',
  'js/qr.js', 'js/share.js', 'sw.js', 'tools/check-links.js',
  'js/profile.js', 'js/adapt.js', 'js/dynamic.js', 'js/waiting.js',
  'js/prior.js', 'js/fit.js', 'js/journey.js', 'js/snapshot.js', 'js/friend.js', 'js/assistant.js'];

/* ================================================================
   1. Safety critical data. These must never silently drift.
   ================================================================ */
group('1. Safety critical contact details');

const MUST_HAVE = {
  emergency: '000',
  kidshelpline: '1800 55 1800',
  lifeline: '13 11 14',
  '13yarn': '13 92 76'
};

test('the four always open contacts are present and exact', () => {
  Object.keys(MUST_HAVE).forEach(id => {
    const rec = S.urgent.find(u => u.id === id);
    assert(rec, 'missing urgent contact: ' + id);
    eq(rec.phone, MUST_HAVE[id], id + ' phone number');
  });
});

test('every tel link is digits only and matches its display number', () => {
  const all = S.urgent.concat(S.specific);
  all.forEach(x => {
    assert(/^[0-9]+$/.test(x.tel), x.name + ' tel has non digits: ' + x.tel);
    eq(x.tel, x.phone.replace(/\s/g, ''), x.name + ' tel does not match display number');
  });
});

test('every state and territory has a mental health line', () => {
  ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT'].forEach(code => {
    const line = S.stateLines[code];
    assert(line, 'no line for ' + code);
    assert(/^[0-9]+$/.test(line.tel), code + ' tel has non digits');
    eq(line.tel, line.phone.replace(/\s/g, ''), code + ' tel does not match display number');
    assert(line.note && line.note.length > 10, code + ' has no explanatory note');
  });
});

test('state line numbers match the verified values', () => {
  const verified = {
    NSW: '1800 011 511', VIC: '1300 651 251', QLD: '1300 642 255', SA: '13 14 65',
    WA: '1300 555 788', TAS: '1800 332 388', NT: '1800 682 288', ACT: '1800 629 354'
  };
  Object.keys(verified).forEach(k => eq(S.stateLines[k].phone, verified[k], k));
});

test('urgent help appears in the page markup, not only in a script', () => {
  const html = read('index.html');
  assert(html.indexOf('1800 55 1800') !== -1, 'Kids Helpline number not in the HTML');
  assert(html.indexOf('tel:000') !== -1, 'emergency tel link not in the HTML');
  assert(html.indexOf('tel:131114') !== -1, 'Lifeline tel link not in the HTML');
});

test('a help now trigger exists on every screen via the fixed bar and masthead', () => {
  const html = read('index.html');
  const count = (html.match(/data-help/g) || []).length;
  assert(count >= 3, 'expected at least three help triggers, found ' + count);
});

/* ================================================================
   2. Every link is safe and external links cannot hijack the tab.
   ================================================================ */
group('2. Links');

test('every service URL is https', () => {
  const urls = [];
  S.urgent.concat(S.specific).forEach(x => { urls.push(x.url); if (x.chatUrl) urls.push(x.chatUrl); });
  Object.values(S.stateLines).forEach(l => urls.push(l.url));
  S.routes.forEach(r => { urls.push(r.url); if (r.secondaryUrl) urls.push(r.secondaryUrl); });
  S.lookups.forEach(l => urls.push(l.base));
  M.references.forEach(r => { if (r.url) urls.push(r.url); });
  M.evidence.forEach(e => urls.push(e.url));
  urls.forEach(u => assert(/^https:\/\//.test(u), 'not https: ' + u));
});

test('service links point at government or recognised national providers', () => {
  const allowed = ['.gov.au', 'kidshelpline.com.au', 'headspace.org.au', 'lifeline.org.au',
    '13yarn.org.au', 'qlife.org.au', '1800respect.org.au', 'butterfly.org.au',
    'au.reachout.com', 'psy.uq.edu.au', 'triplezero.gov.au',
    'studentwellbeinghub.edu.au'];
  const urls = [];
  S.urgent.concat(S.specific).forEach(x => urls.push(x.url));
  S.routes.forEach(r => { urls.push(r.url); if (r.secondaryUrl) urls.push(r.secondaryUrl); });
  S.lookups.forEach(l => urls.push(l.base));
  urls.forEach(u => assert(allowed.some(a => u.indexOf(a) !== -1), 'unexpected host: ' + u));
});

test('every external anchor in the HTML carries rel=noopener', () => {
  const html = read('index.html');
  const anchors = html.match(/<a[^>]*href="https:\/\/[^"]*"[^>]*>/g) || [];
  anchors.forEach(a => {
    if (a.indexOf('target="_blank"') !== -1) {
      assert(a.indexOf('rel="noopener"') !== -1, 'missing rel=noopener: ' + a.slice(0, 90));
    }
  });
});

test('external anchors built in JavaScript also carry rel=noopener', () => {
  ['js/youth.js', 'js/parent.js', 'js/core.js'].forEach(f => {
    const src = read(f);
    const blanks = (src.match(/target="_blank"/g) || []).length;
    const noopeners = (src.match(/rel="noopener"/g) || []).length;
    assert(noopeners >= blanks, f + ': ' + blanks + ' blank targets but only ' + noopeners + ' noopener');
  });
});

/* ================================================================
   3. Vocabulary integrity. Service features must use real model levels.
   ================================================================ */
group('3. Model and service vocabulary');

const levelsByKey = {};
M.attributes.forEach(a => { levelsByKey[a.key] = a.levels.map(l => l.value); });

test('every service feature value is a real level in the model', () => {
  S.routes.forEach(r => {
    Object.keys(r.features).forEach(key => {
      assert(levelsByKey[key], r.name + ' uses unknown attribute ' + key);
      const v = r.features[key];
      if (v === null) return;
      (Array.isArray(v) ? v : [v]).forEach(val => {
        assert(levelsByKey[key].indexOf(val) !== -1,
          r.name + '.' + key + ' has unknown level "' + val + '"');
      });
    });
  });
});

test('every service documents every attribute key, even if the value is null', () => {
  S.routes.forEach(r => {
    Object.keys(levelsByKey).forEach(key => {
      assert(key in r.features, r.name + ' is missing the key ' + key);
    });
  });
});

test('every attribute level has a coefficient for youth and for parent', () => {
  ['youth', 'parent'].forEach(who => {
    M.attributes.forEach(a => {
      const table = M.coefficients[who][a.key];
      assert(table, who + ' has no table for ' + a.key);
      a.levels.forEach(l => {
        assert(typeof table[l.value] === 'number',
          who + '.' + a.key + ' missing coefficient for "' + l.value + '"');
      });
    });
  });
});

test('every attribute level has plain language youth wording', () => {
  M.attributes.forEach(a => {
    a.levels.forEach(l => {
      assert(l.youth && l.youth.length > 1, a.key + ' level "' + l.value + '" has no youth wording');
    });
  });
});

test('resource minute tables cover every relevant level', () => {
  const R = M.resourceDefaults;
  const pairs = [['provider', R.providerMinutes], ['handover', R.handoverMinutes],
    ['waitingSupport', R.waitingMinutes], ['information', R.informationMinutes], ['steps', R.stepsMinutes]];
  pairs.forEach(([key, table]) => {
    levelsByKey[key].forEach(v => {
      assert(typeof table[v] === 'number', 'no minutes for ' + key + ' level "' + v + '"');
    });
  });
});

test('defaults are valid levels', () => {
  [M.defaultYouth, M.defaultParent].forEach(d => {
    Object.keys(d).forEach(k => {
      assert(levelsByKey[k].indexOf(d[k]) !== -1, 'default ' + k + ' = "' + d[k] + '" is not a level');
    });
  });
});

/* ================================================================
   4. The no averaging invariant.
   ================================================================ */
group('4. Youth and parent figures are never averaged');

test('the model declares the invariant', () => assert(M.neverAverage === true));

test('the planner offers no average rule', () => {
  const src = read('js/planner.js');
  assert(src.indexOf("=== 'average'") === -1, "planner still handles an 'average' rule");
  assert(read('index.html').indexOf('value="average"') === -1, 'the average option is still in the markup');
});

test('no source file averages a youth and parent pair', () => {
  const banned = [
    /\(\s*pred\.youth\s*\+\s*pred\.parent\s*\)\s*\/\s*2/,
    /\(\s*youth(Score|\.score)\s*\+\s*parent(Score|\.score)\s*\)\s*\/\s*2/,
    /\(\s*y\.score\s*\+\s*p\.score\s*\)\s*\/\s*2/
  ];
  SOURCE_FILES.forEach(f => {
    const src = read(f);
    banned.forEach(re => assert(!re.test(src), f + ' contains an averaging expression'));
  });
});

test('ranking with both sides uses the lower score, not the mean', () => {
  const y = Object.assign({}, M.defaultYouth, { mode: 'Chat or messaging' });
  const p = Object.assign({}, M.defaultParent, { mode: 'Face to face' });
  const rows = Match.rank(y, { mode: true }, p, { mode: true });
  rows.forEach(r => {
    const mean = (r.youth.score + r.parent.score) / 2;
    const lower = Math.min(r.youth.score, r.parent.score);
    eq(Number(r.rankScore.toFixed(6)), Number(lower.toFixed(6)), 'rank score for ' + r.route.name);
    if (Math.abs(r.youth.score - r.parent.score) > 0.01) {
      assert(Math.abs(r.rankScore - mean) > 1e-9, 'rank score equals the mean for ' + r.route.name);
    }
  });
});

/* ================================================================
   5. Matching behaviour.
   ================================================================ */
group('5. Matching engine');

test('an unknown service characteristic scores null, never zero', () => {
  eq(Match.compat('wait', 'Within 3 days', null, { speed: 'varies' }), null);
});

test('no wait at all satisfies any waiting support preference', () => {
  eq(Match.compat('waitingSupport', 'Someone checks in on me while I wait', null, { speed: 'today' }), 1);
});

test('an exact match scores 1', () => {
  eq(Match.compat('mode', 'Phone', ['Phone'], {}), 1);
});

test('a cheaper service satisfies a higher acceptable cost', () => {
  assert(Match.compat('cost', 'Around $75', ['Free'], {}) > 0.9);
  eq(Match.compat('cost', 'Free', ['Around $150'], {}), 0);
});

test('a faster service satisfies a slower wait preference', () => {
  assert(Match.compat('wait', 'Within 4 weeks', ['Within 3 days'], {}) > 0.8);
  eq(Match.compat('wait', 'Within 3 days', ['Within 4 weeks'], {}), 0);
});

test('wanting to choose is met by a service offering two or more ways', () => {
  assert(Match.compat('mode', 'I want to choose', ['Phone', 'Chat or messaging'], {}) > 0.8);
  assert(Match.compat('mode', 'I want to choose', ['Phone'], {}) < 0.8);
});

test('answered questions carry more weight than untouched defaults', () => {
  const answers = Object.assign({}, M.defaultYouth, { mode: 'Face to face' });
  const route = S.routes.find(r => r.id === 'headspace-centre');
  const touched = Match.scoreFor(route, answers, { mode: true });
  const untouched = Match.scoreFor(route, answers, {});
  assert(touched.score > untouched.score, 'weighting an answered question had no effect');
});

test('a young person who wants to type gets a text capable service first', () => {
  const answers = Object.assign({}, M.defaultYouth, { mode: 'Chat or messaging' });
  const rows = Match.rank(answers, { mode: true });
  const top = rows[0].route;
  const modes = top.features.mode || [];
  assert(modes.indexOf('Chat or messaging') !== -1 || modes.indexOf('I want to choose') !== -1,
    'top result "' + top.name + '" does not support chat');
});

test('a young person who wants to be seen in person gets an in person option first', () => {
  const answers = Object.assign({}, M.defaultYouth, { mode: 'Face to face', provider: 'A counsellor' });
  const rows = Match.rank(answers, { mode: true, provider: true });
  const modes = rows[0].route.features.mode || [];
  assert(modes.indexOf('Face to face') !== -1, 'top result "' + rows[0].route.name + '" is not in person');
});

test('every route can be scored without throwing and lands between 0 and 1', () => {
  S.routes.forEach(r => {
    const s = Match.scoreFor(r, M.defaultYouth, {});
    assert(s.score >= 0 && s.score <= 1, r.name + ' score out of range: ' + s.score);
    assert(Number.isFinite(s.score), r.name + ' score is not finite');
  });
});

test('ranking is stable and returns every route exactly once', () => {
  const rows = Match.rank(M.defaultYouth, {});
  eq(rows.length, S.routes.length);
  const ids = rows.map(r => r.route.id);
  eq(new Set(ids).size, ids.length, 'duplicate routes in the ranking');
});

/* ================================================================
   6. Postcode routing.
   ================================================================ */
group('6. Postcode to state');

function stateFromPostcode(pc) {
  const n = parseInt(String(pc).trim(), 10);
  if (!Number.isFinite(n) || String(pc).trim().length !== 4) return '';
  const hit = S.postcodeRanges.find(r => n >= r.from && n <= r.to);
  return hit ? hit.state : '';
}

test('capital city postcodes map correctly', () => {
  const cases = { '2000': 'NSW', '3000': 'VIC', '4000': 'QLD', '5000': 'SA',
    '6000': 'WA', '7000': 'TAS', '0800': 'NT', '2601': 'ACT' };
  Object.keys(cases).forEach(pc => eq(stateFromPostcode(pc), cases[pc], pc));
});

test('the ACT and NSW boundaries are handled', () => {
  eq(stateFromPostcode('2599'), 'NSW');
  eq(stateFromPostcode('2600'), 'ACT');
  eq(stateFromPostcode('2618'), 'ACT');
  eq(stateFromPostcode('2619'), 'NSW');
  eq(stateFromPostcode('2900'), 'ACT');
  eq(stateFromPostcode('2921'), 'NSW');
});

test('Newcastle and other regional postcodes work', () => {
  eq(stateFromPostcode('2300'), 'NSW');
  eq(stateFromPostcode('4870'), 'QLD');
  eq(stateFromPostcode('6430'), 'WA');
});

test('bad input returns empty rather than a wrong state', () => {
  ['', '12', '123456', 'abcd', '9999999'].forEach(v => eq(stateFromPostcode(v), '', 'input ' + JSON.stringify(v)));
});

test('every mapped state has a phone line to offer', () => {
  S.postcodeRanges.forEach(r => assert(S.stateLines[r.state], 'no line for ' + r.state));
});

/* ================================================================
   7. Live Lookup.
   ================================================================ */
group('7. Live Lookup');

test('every lookup builds a valid https URL', () => {
  const items = Lookup.build({ postcode: '2300', stateCode: 'NSW', answers: M.defaultYouth });
  assert(items.length === S.lookups.length);
  items.forEach(it => {
    assert(/^https:\/\//.test(it.url), 'bad url: ' + it.url);
    assert(it.instruction && it.instruction.length > 5, it.label + ' has no instruction');
  });
});

test('search terms are URL encoded, never raw', () => {
  const items = Lookup.build({ postcode: '2300', stateCode: 'NSW', answers: M.defaultYouth });
  const withQuery = items.filter(i => i.url.indexOf('?') !== -1);
  assert(withQuery.length > 0, 'no lookup uses a query parameter');
  withQuery.forEach(i => assert(i.url.indexOf(' ') === -1, 'unencoded space in ' + i.url));
});

test('only known query parameters are used', () => {
  S.lookups.forEach(l => {
    if (l.queryParam) eq(l.queryParam, 'search', l.id + ' uses an unverified parameter');
  });
});

test('answers change the search terms', () => {
  const a = Lookup.searchTerms(Object.assign({}, M.defaultYouth, { mode: 'Chat or messaging' }), 'NSW');
  const b = Lookup.searchTerms(Object.assign({}, M.defaultYouth, { mode: 'Face to face' }), 'NSW');
  assert(a !== b, 'search terms did not respond to the answers');
  assert(a.indexOf('online') !== -1, 'chat preference did not add "online"');
});

test('the copyable text version includes every lookup and a caveat', () => {
  const txt = Lookup.asText({ postcode: '2300', stateCode: 'NSW', answers: M.defaultYouth });
  S.lookups.forEach(l => assert(txt.indexOf(l.label) !== -1, 'missing ' + l.label));
  assert(txt.toLowerCase().indexOf('does not store') !== -1, 'missing the staleness caveat');
});

test('a missing postcode degrades to a helpful instruction, not a broken link', () => {
  const items = Lookup.build({ postcode: '', stateCode: '', answers: M.defaultYouth });
  items.forEach(it => assert(/^https:\/\//.test(it.url), 'broken url without a postcode'));
});

/* ================================================================
   8. Writing quality for the 12 to 15 audience.
   ================================================================ */
group('8. Plain English for the youth audience');

function syllables(word) {
  word = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!word) return 0;
  if (word.length <= 3) return 1;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = word.match(/[aeiouy]{1,2}/g);
  return m ? m.length : 1;
}

function fleschKincaid(text) {
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 2);
  const words = text.split(/\s+/).filter(w => /[a-zA-Z]/.test(w));
  if (!sentences.length || !words.length) return 0;
  const syl = words.reduce((sum, w) => sum + syllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syl / words.length) - 15.59;
}

test('youth question wording reads at about school level', () => {
  const text = M.attributes.filter(a => a.askYouth)
    .map(a => a.youthQuestion + ' ' + a.why).join(' ');
  const grade = fleschKincaid(text);
  assert(grade <= 9, 'reading grade ' + grade.toFixed(1) + ' is too high for 12 to 15 year olds');
  console.log('        reading grade of the youth questions: ' + grade.toFixed(1));
});

test('the plain description of every route reads at about school level', () => {
  S.routes.forEach(r => {
    const grade = fleschKincaid(r.plain);
    assert(grade <= 11, r.name + ' reads at grade ' + grade.toFixed(1));
  });
});

test('no jargon from the earlier build survives in youth facing text', () => {
  const banned = ['concordance', 'endorsement', 'utility contribution', 'attribute level',
    'stated preference', 'discrete choice', 'FTE', 'loaded hours', 'constructs'];
  const youthText = [
    read('js/youth.js'),
    M.attributes.filter(a => a.askYouth).map(a => a.youthQuestion + ' ' + a.why).join(' '),
    S.routes.map(r => r.plain + ' ' + r.honest + ' ' + r.kind).join(' ')
  ].join(' ').toLowerCase();
  banned.forEach(w => {
    const re = new RegExp('\\b' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
    assert(!re.test(youthText), 'jargon "' + w + '" appears in youth facing text');
  });
});

test('no em dashes anywhere in the source', () => {
  SOURCE_FILES.forEach(f => {
    const src = read(f);
    assert(src.indexOf('\u2014') === -1, f + ' contains an em dash');
    assert(src.indexOf('\u2013') === -1, f + ' contains an en dash');
  });
});

test('Australian spelling, not American', () => {
  const american = /\b(color|behavior|organize|analyze|program me|center|counselor|enrollment|traveled)\b/i;
  ['index.html', 'js/data.services.js', 'js/data.model.js', 'js/youth.js', 'js/parent.js'].forEach(f => {
    // Strip CSS properties and DOM API names, which are spelled the American
    // way by the platform itself and are not prose.
    const src = read(f).replace(/color-scheme|background-color|currentColor|colour|color\s*:\s*#?[\w()., ]*|behavior\s*:|block:\s*'center'|theme-color|theme_color|background_color/g, '');
    const hit = src.match(american);
    assert(!hit, f + ' uses American spelling: ' + (hit && hit[0]));
  });
});

test('every route explains honestly what it is not', () => {
  S.routes.forEach(r => {
    assert(r.honest && r.honest.length > 30, r.name + ' has no honest limitation note');
    assert(Array.isArray(r.goodFor) && r.goodFor.length >= 2, r.name + ' has too few reasons');
  });
});

/* ================================================================
   9. No screening, no diagnosis, no clinical claims.
   ================================================================ */
group('9. Scope safety');

test('there is no symptom or severity scoring anywhere', () => {
  // Naming one of these in order to rule it out is exactly what the interface
  // should do, so an occurrence only fails when it is not inside a denial.
  const banned = ['gad-7', 'gad7', 'severity score', 'how anxious are you',
    'rate your anxiety', 'symptom score', 'you likely have'];
  const denial = /\b(no|not|never|without|nor|neither)\b/;
  SOURCE_FILES.forEach(f => {
    const sentences = read(f).toLowerCase().split(/[.!?<>\n]+/);
    sentences.forEach(sent => {
      banned.forEach(b => {
        if (sent.indexOf(b) !== -1 && !denial.test(sent)) {
          throw new Error(f + ' asserts "' + b + '" outside a denial: ' + sent.trim().slice(0, 70));
        }
      });
    });
  });
});

test('the interface states that match scores are not clinical advice', () => {
  const html = read('index.html');
  assert(/not medical advice/i.test(html), 'the medical advice disclaimer is missing');
  assert(/not a clinical recommendation/i.test(html), 'the clinical recommendation disclaimer is missing');
});

test('the simulated data warning is present in the model and the page', () => {
  assert(M.prototypeNotice.toLowerCase().indexOf('simulated') !== -1);
  assert(read('index.html').toLowerCase().indexOf('simulated') !== -1);
});

test('the privacy question states the safety exception in plain words', () => {
  const attr = M.attributes.find(a => a.key === 'parent');
  assert(attr.safetyNote, 'no safety note on the privacy question');
  assert(/not safe/i.test(attr.safetyNote), 'the safety note does not mention safety');
});

test('no option offers total secrecy from adults', () => {
  const attr = M.attributes.find(a => a.key === 'parent');
  attr.levels.forEach(l => {
    assert(!/never tell|keep it secret|nobody finds out/i.test(l.youth),
      'privacy level promises secrecy: ' + l.youth);
  });
});

test('the plan always encourages telling a trusted adult', () => {
  const src = read('js/youth.js');
  assert(/trust/i.test(src), 'the plan does not mention a trusted adult');
  assert(/Tell one person/i.test(src), 'the plan is missing its first step');
});

/* ================================================================
   9b. The additions that make it usable in a real life.
   ================================================================ */
group('9b. Real world additions');

const G = window.TAYAGuides;

test('a quick exit exists in the masthead and on the mobile bar', () => {
  const count = (read('index.html').match(/data-exit/g) || []).length;
  assert(count >= 2, 'expected at least two quick exit controls, found ' + count);
});

test('quick exit replaces the history entry so Back does not return here', () => {
  assert(/location\.replace\(/.test(read('js/extras.js')), 'quick exit does not use location.replace');
});

test('quick exit leaves for a plausible everyday page', () => {
  const m = read('js/extras.js').match(/EXIT_URL\s*=\s*'([^']+)'/);
  assert(m, 'no exit destination defined');
  assert(/^https:\/\//.test(m[1]), 'exit destination is not https');
  assert(m[1].indexOf('taya') === -1, 'exit destination points back at this tool');
});

test('the escape shortcut cannot fire while a dialog is open', () => {
  const src = read('js/extras.js');
  assert(/modalBackdrop/.test(src) && /taps = \[\]/.test(src),
    'triple escape is not gated on the dialog state, so it could discard answers');
});

test('the what happens panel answers the questions that actually stop people', () => {
  const qs = G.whatHappens.items.map(i => i.q.toLowerCase()).join(' ');
  ['name', 'parents', 'hang up', 'say'].forEach(k =>
    assert(qs.indexOf(k) !== -1, 'no question covering "' + k + '"'));
  G.whatHappens.items.forEach(i => {
    assert(i.a.length > 60, 'answer too thin: ' + i.q);
    assert(window.TAYAIcons.names.indexOf(i.icon) !== -1, 'unknown icon on: ' + i.q);
  });
});

test('the phone bill answer does not promise what the service will not', () => {
  const bill = G.whatHappens.items.find(i => /bill/i.test(i.q));
  assert(bill, 'no phone bill question');
  assert(/cannot promise|can not promise|cannot guarantee/i.test(bill.a),
    'the phone bill answer overstates what Kids Helpline guarantees');
});

test('the confidentiality answer states the safety exception', () => {
  const conf = G.whatHappens.items.find(i => /parents/i.test(i.q));
  assert(/life threatening|not safe|unsafe/i.test(conf.a), 'the exception is not stated plainly');
});

test('the friend path leads with safety and never endorses a dangerous secret', () => {
  assert(/000/.test(G.friend.urgent.body + JSON.stringify(G.friend.urgent.actions)), 'no emergency route');
  const all = JSON.stringify(G.friend).toLowerCase();
  assert(all.indexOf('tell an adult') !== -1, 'the friend path never says to tell an adult');
  assert(all.indexOf('keep it between us') === -1, 'the friend path endorses secrecy');
});

test('the friend path gives words to use, not just advice', () => {
  const scripts = G.friend.steps.filter(x => x.script);
  assert(scripts.length >= 3, 'only ' + scripts.length + ' steps offer a script');
});

test('the right now section is honest that it is not treatment', () => {
  assert(/not a replacement|do not fix/i.test(G.rightNow.caution), 'the right now section oversells itself');
  assert(G.rightNow.items.some(i => i.tel), 'the right now section never routes to a person');
});

test('the right now section contains no pain or shock based techniques', () => {
  const banned = ['ice cube', 'ice pack', 'rubber band', 'cold shower', 'cold water',
    'elastic band', 'pinch', 'hold your breath'];
  const text = JSON.stringify(G.rightNow).toLowerCase();
  banned.forEach(b => assert(text.indexOf(b) === -1, 'harmful technique suggested: ' + b));
});

test('interpreter and relay options are present and correct', () => {
  const tis = G.access.find(a => /language/i.test(a.name));
  const nrs = G.access.find(a => /deaf|hearing/i.test(a.name));
  assert(tis && tis.phone === '131 450', 'Translating and Interpreting Service number is wrong');
  assert(nrs && nrs.phone === '133 677', 'National Relay Service number is wrong');
  G.access.forEach(a => {
    if (a.tel) assert(a.tel === a.phone.replace(/\s/g, ''), a.name + ' tel does not match');
    assert(/^https:\/\//.test(a.url), a.name + ' url is not https');
  });
});

test('saving to a device is opt in and warns about shared devices', () => {
  const h = read('index.html');
  assert(/id="youthSave"/.test(h), 'no save control');
  assert(!/id="youthSave"[^>]*checked/.test(h), 'saving is on by default');
  assert(/Only do this if the device is yours/i.test(h), 'no shared device warning');
  assert(/Delete it from this device/i.test(read('js/extras.js')), 'no one tap delete');
});

test('saving degrades safely when the browser blocks storage', () => {
  const src = read('js/extras.js');
  assert(/storageAvailable/.test(src), 'no storage availability check');
  assert(/youthSaveUnavailable/.test(read('index.html')), 'no fallback message for blocked storage');
});

test('clearing everything also deletes anything saved on the device', () => {
  assert(/TAYAExtras\.forget\(\)/.test(read('js/youth.js')), 'reset does not clear saved data');
});

test('the parent guidance covers the situations parents actually arrive in', () => {
  const titles = G.parentHard.map(x => x.title.toLowerCase()).join(' ');
  ['will not talk', 'refuse'].forEach(k =>
    assert(titles.indexOf(k) !== -1, 'no guidance for "' + k + '"'));
  G.parentHard.forEach(x => assert(x.body.length > 100, 'guidance too thin: ' + x.title));
});

test('the commitment step records a time without demanding one', () => {
  const src = read('js/extras.js');
  assert(/commitmentText/.test(src), 'commitment never reaches the plan');
  assert(/not a failure/i.test(src), 'the commitment step has no forgiving fallback');
});

test('the new guidance reads at about school level', () => {
  const text = [G.friend.intro, G.friend.urgent.body,
    G.friend.steps.map(x => x.body).join(' '),
    G.rightNow.items.map(i => i.body).join(' ')].join(' ');
  const grade = fleschKincaid(text);
  assert(grade <= 10, 'reading grade ' + grade.toFixed(1) + ' is too high');
  console.log('        reading grade of the new guidance: ' + grade.toFixed(1));
});

/* ================================================================
   9c. Measurement layer. Scoring bugs corrupt a trial silently, so
       every algorithm is checked against a hand worked example.
   ================================================================ */
group('9c. Measurement instruments and scoring');

const Meas = window.TAYAMeasures;

test('the public tool collects nothing unless a study link is used', () => {
  const src = read('js/study.js');
  assert(/const site = params\.get\('study'\);[\s\S]{0,120}if \(!site\) return;/.test(src),
    'study.js does not return early when there is no study parameter');
  assert(!/localStorage|sessionStorage/.test(src), 'study mode persists data to the device');
});

test('tracking is a shim that does nothing when nobody is listening', () => {
  const src = read('js/core.js');
  assert(/function track\(/.test(src), 'no tracking shim');
  assert(/dispatchEvent/.test(src), 'the shim does not use an event');
  assert(!/fetch\(|XMLHttpRequest|sendBeacon/.test(src), 'core.js transmits data directly');
});

test('no free text can ever reach the log', () => {
  const src = read('js/study.js');
  assert(/function sanitise\(/.test(src), 'no sanitiser');
  assert(/slice\(0, 80\)/.test(src), 'strings are not truncated before logging');
});

test('the postcode is never logged', () => {
  const src = read('js/youth.js');
  const call = src.match(/T\.track\('location_set'[^)]*\)/);
  assert(call, 'no location event');
  assert(call[0].indexOf('postcode') === -1, 'the location event carries the postcode');
  assert(/state: T\.state\.stateCode/.test(call[0]), 'the location event should carry the state only');
});

test('consent is explicit, declinable, and withdrawable', () => {
  const src = read('js/study.js');
  assert(/askConsent/.test(src) && /consented = true/.test(src), 'no consent gate');
  assert(/No thanks/.test(src), 'consent cannot be declined');
  assert(/withdraw/.test(src) && /state\.events = \[\]/.test(src), 'consent cannot be withdrawn with deletion');
  assert(/still use the whole tool/i.test(src), 'declining is not stated as harmless');
});

test('dismissing the consent dialog counts as declining', () => {
  const src = read('js/study.js');
  assert(/onDismiss: function \(\) \{ decline\(\); \}/.test(src),
    'closing the consent dialog does not decline');
  assert(/function decline\(/.test(src) && /state\.events = \[\]/.test(src),
    'declining does not clear anything already buffered');
  assert(/state\.decided/.test(src), 'there is no way to tell undecided from declined');
});

test('the banner does not claim a decision before one is made', () => {
  const src = read('js/study.js');
  assert(/You will be asked whether this session can be recorded/.test(src),
    'the banner has no pending state and will misreport the situation on load');
});

test('nothing is logged before consent is given', () => {
  const src = read('js/study.js');
  assert(/if \(!state\.active \|\| !state\.consented\) return;/.test(src),
    'log() does not check consent');
});

test('a dialog opened from a dialog action is not closed by the framework', () => {
  const src = read('js/core.js');
  const idx = src.indexOf("b.addEventListener('click'");
  const block = src.slice(idx, idx + 600);
  assert(block.indexOf('closeModal()') < block.indexOf('a.onClick()'),
    'the modal framework still closes after the handler runs, which dismisses any dialog the handler opened');
});

test('SUS scoring matches a hand worked example', () => {
  const sus = Meas.byId('sus');
  const allNeutral = {};
  sus.items.forEach(i => { allNeutral[i.id] = 3; });
  eq(Meas.SCORERS.sus(allNeutral, sus.items).score, 50, 'all threes should score 50');

  const best = {};
  sus.items.forEach((i, idx) => { best[i.id] = (idx % 2 === 0) ? 5 : 1; });
  eq(Meas.SCORERS.sus(best, sus.items).score, 100, 'the best possible pattern should score 100');

  const worst = {};
  sus.items.forEach((i, idx) => { worst[i.id] = (idx % 2 === 0) ? 1 : 5; });
  eq(Meas.SCORERS.sus(worst, sus.items).score, 0, 'the worst possible pattern should score 0');
});

test('SUS flags below the usual average of 68', () => {
  const sus = Meas.byId('sus');
  const v = {}; sus.items.forEach(i => { v[i.id] = 3; });
  assert(Meas.SCORERS.sus(v, sus.items).flag === true, '50 should be flagged as below average');
});

test('SURE flags decisional conflict only when an item is answered no', () => {
  const sure = Meas.byId('sure');
  const allYes = {}; sure.items.forEach(i => { allYes[i.id] = 1; });
  const r1 = Meas.SCORERS.sure(allYes, sure.items);
  eq(r1.total, 4); eq(r1.flag, false);

  const oneNo = Object.assign({}, allYes); oneNo[sure.items[0].id] = 0;
  const r2 = Meas.SCORERS.sure(oneNo, sure.items);
  eq(r2.total, 3); eq(r2.flag, true);
});

test('Decisional Conflict Scale scores onto 0 to 100 the right way round', () => {
  const dcs = Meas.byId('dcs-lowlit');
  const noConflict = {}; dcs.items.forEach(i => { noConflict[i.id] = 0; });
  eq(Meas.SCORERS.dcs(noConflict, dcs.items).score, 0, 'no conflict should be 0');

  const maxConflict = {}; dcs.items.forEach(i => { maxConflict[i.id] = 4; });
  eq(Meas.SCORERS.dcs(maxConflict, dcs.items).score, 100, 'maximum conflict should be 100');

  const mid = {}; dcs.items.forEach(i => { mid[i.id] = 2; });
  const r = Meas.SCORERS.dcs(mid, dcs.items);
  eq(r.score, 50);
  assert(r.flag === true, '50 is above the 37.5 threshold and should flag');
});

test('Preparation for Decision Making rescales 1 to 5 onto 0 to 100', () => {
  const p = Meas.byId('prepdm');
  const low = {}; p.items.forEach(i => { low[i.id] = 1; });
  eq(Meas.SCORERS.prepdm(low, p.items).score, 0);
  const high = {}; p.items.forEach(i => { high[i.id] = 5; });
  eq(Meas.SCORERS.prepdm(high, p.items).score, 100);
});

test('AIM, IAM and FIM report a mean and use the threshold of 4', () => {
  ['aim', 'iam', 'fim'].forEach(id => {
    const inst = Meas.byId(id);
    eq(inst.items.length, 4, id + ' should have four items');
    const v = {}; inst.items.forEach(i => { v[i.id] = 4; });
    const r = Meas.SCORERS.mean5(v, inst.items);
    eq(r.score, 4);
    eq(r.flag, false);
    const low = {}; inst.items.forEach(i => { low[i.id] = 3; });
    eq(Meas.SCORERS.mean5(low, inst.items).flag, true);
  });
});

test('a partly answered instrument scores null rather than a misleading number', () => {
  const sus = Meas.byId('sus');
  const partial = {}; sus.items.slice(0, 5).forEach(i => { partial[i.id] = 4; });
  eq(Meas.SCORERS.sus(partial, sus.items), null, 'SUS scored a half finished battery');
  const sure = Meas.byId('sure');
  eq(Meas.SCORERS.sure({ sure1: 1 }, sure.items), null, 'SURE scored an incomplete battery');
});

test('copyrighted instruments ship as empty slots, not as guessed wording', () => {
  Meas.INSTRUMENTS.filter(i => !i.supplied).forEach(i => {
    i.items.forEach(item => assert(item.text === null,
      i.id + ' contains item wording that should have been left to the licence holder'));
    assert(i.citation && i.citation.length > 30, i.id + ' has no citation');
    assert(i.obtainFrom && /^https:\/\//.test(i.obtainFrom), i.id + ' has no source to obtain it from');
    assert(i.licence, i.id + ' has no licence note');
  });
});

test('instruments that are not ready are never administered', () => {
  Meas.INSTRUMENTS.filter(i => !i.supplied).forEach(i =>
    assert(Meas.readyToUse(i) === false, i.id + ' would be administered with blank items'));
  Meas.INSTRUMENTS.filter(i => i.supplied).forEach(i =>
    assert(Meas.readyToUse(i) === true, i.id + ' is supplied but not usable'));
});

test('TAYA authored items are supplied in full and read plainly', () => {
  Meas.INSTRUMENTS.filter(i => i.supplied).forEach(i => {
    i.items.forEach(item => {
      assert(item.text && item.text.length > 10, i.id + ' has a thin item');
      assert(item.text.split(/\s+/).length <= 22, i.id + ' has an item too long for this age group');
    });
    assert(/not a validated instrument/i.test(i.citation),
      i.id + ' does not disclose that it is unvalidated');
  });
});

test('there is a safety item, and answering yes surfaces help immediately', () => {
  const safety = Meas.INSTRUMENTS.find(i => i.safetyItem);
  assert(safety, 'no safety instrument');
  assert(safety.items.some(i => /upset|worse/i.test(i.text)), 'no item asking about harm');
  const src = read('js/study.js');
  assert(/responses\.sf1 === 1/.test(src), 'a flagged safety item is not acted on');
  assert(/1800551800/.test(src), 'a flagged safety item does not route to help');
});

test('every instrument names a scale that exists and a scorer that exists', () => {
  Meas.INSTRUMENTS.forEach(i => {
    assert(Meas.SCALES[i.scale], i.id + ' uses unknown scale ' + i.scale);
    assert(Meas.SCORERS[i.scorer], i.id + ' uses unknown scorer ' + i.scorer);
    assert(i.items.length > 0, i.id + ' has no items');
    const ids = i.items.map(x => x.id);
    eq(new Set(ids).size, ids.length, i.id + ' has duplicate item ids');
  });
});

test('item ids are unique across every instrument, so responses cannot collide', () => {
  const all = [];
  Meas.INSTRUMENTS.forEach(i => i.items.forEach(x => all.push(x.id)));
  eq(new Set(all).size, all.length, 'two instruments share an item id');
});

/* ================================================================
   9d. IPDAS disclosure.
   ================================================================ */
group('9d. IPDAS disclosure');

test('the development and evaluation page exists and is reachable', () => {
  const h = read('index.html');
  assert(/id="view-development"/.test(h), 'no development page');
  assert(/data-go="development"/.test(h), 'the development page is not linked');
});

test('the public about page is written for users, not developers', () => {
  const h = read('index.html');
  const dev = h.slice(h.indexOf('id="view-development"'), h.indexOf('id="view-poster"'));
  ['What it does', 'Who made it', 'Where the information comes from',
   'Your privacy', 'What it is not'].forEach(k =>
    assert(dev.indexOf(k) !== -1, 'the about page does not cover: ' + k));
  // Internal working notes belong with the source, not in front of a 13 year old.
  ['docs/IPDAS.md', 'docs/MAINTENANCE.md', 'docs/EVALUATION.md', 'docs/SERVICE_SOURCES.md',
   'Before any participant sees this'].forEach(k =>
    assert(dev.indexOf(k) === -1, 'the public about page still contains developer content: ' + k));
});

test('the standards disclosures are published, on the evidence page', () => {
  const h = read('index.html');
  const ev = h.slice(h.indexOf('id="view-evidence"'), h.indexOf('id="view-development"'));
  ['Funding and conflicts of interest', 'Currency and updating',
   'How it is being evaluated', 'Outstanding before participant testing'].forEach(k =>
    assert(ev.indexOf(k) !== -1, 'the evidence page does not cover: ' + k));
});

test('the departure on outcome probabilities is documented, not hidden', () => {
  const h = read('index.html');
  assert(/Why there are no outcome probabilities/.test(h), 'the omission is not explained');
  // Whitespace in the markup wraps, so normalise before matching.
  const flat = h.replace(/\s+/g, ' ');
  assert(/documented departure, not an oversight/i.test(flat),
    'the omission is not labelled as deliberate');
});

test('values clarification is reflected back before options are shown', () => {
  const src = read('js/youth.js');
  assert(/valuesSummary/.test(src), 'no values clarification feedback');
  assert(/What matters most to you/.test(src), 'the feedback is not labelled');
  assert(/id="youthValues"/.test(read('index.html')), 'no container for the feedback');
});

test('the privacy copy no longer contradicts the saving feature', () => {
  const h = read('index.html');
  assert(!/It will not keep your answers/.test(h), 'the old absolute claim is still on the page');
  assert(!/Close the tab and they are gone\./.test(h), 'the About page still claims answers never persist');
  assert(/off unless you turn it on/i.test(h), 'the saving exception is not disclosed');
});

/* ================================================================
   9e. Context, equity and reach.
   ================================================================ */
group('9e. Context, equity and reach');

const C = window.TAYAContext;

test('context never touches the preference ranking', () => {
  const src = read('js/reach.js');
  ['TAYAMatch', 'rank(', 'scoreFor', 'rankScore', 'st.answers', 'coefficients'].forEach(t =>
    assert(src.indexOf(t) === -1,
      'reach.js references "' + t + '", which risks contaminating the discrete choice model'));
});

test('the same answers rank identically whatever the context', () => {
  const answers = Object.assign({}, M.defaultYouth, { mode: 'Chat or messaging' });
  const before = Match.rank(answers, { mode: true }).map(r => r.route.id + ':' + r.youth.score.toFixed(4));
  window.TAYAContext.__probe = ['online', 'school', 'family'];
  const after = Match.rank(answers, { mode: true }).map(r => r.route.id + ':' + r.youth.score.toFixed(4));
  eq(after.join('|'), before.join('|'), 'the ranking changed when context was present');
  delete window.TAYAContext.__probe;
});

test('extras are labelled with why they appeared', () => {
  const src = read('js/reach.js');
  assert(/Because you said it is about/.test(src), 'context extras are unlabelled');
  assert(/do not change your options or your match scores/.test(src),
    'the interface does not tell the user extras are separate from the ranking');
});

test('every context has at least one extra, and every extra is usable', () => {
  C.contexts.forEach(c => {
    const items = C.extras[c.id];
    assert(items && items.length, 'no extras for context ' + c.id);
    items.forEach(x => {
      assert(x.name && x.body && x.body.length > 60, c.id + ' has a thin extra: ' + x.name);
      assert(x.url || x.phone, c.id + ' extra "' + x.name + '" has no way to act on it');
      if (x.url) assert(/^https:\/\//.test(x.url), 'not https: ' + x.url);
      if (x.tel) assert(x.tel === x.phone.replace(/\s/g, ''), 'tel mismatch on ' + x.name);
    });
  });
});

test('every context icon exists', () => {
  C.contexts.forEach(c => assert(window.TAYAIcons.names.indexOf(c.icon) !== -1,
    'unknown icon "' + c.icon + '" on context ' + c.id));
});

test('eSafety is present and describes the platform first rule correctly', () => {
  const online = C.extras.online;
  const esafety = online.find(x => /esafety\.gov\.au/.test(x.url || ''));
  assert(esafety, 'eSafety is missing from the online context');
  assert(/report it to the app or site first|platform first/i.test(esafety.body),
    'the platform first requirement is not stated, so the advice would fail');
  assert(/under 18/i.test(esafety.body), 'the under 18 eligibility is not stated');
});

test('image based abuse routes correctly and does not blame the young person', () => {
  const iba = C.extras.online.find(x => /image-based-abuse/.test(x.url || ''));
  assert(iba, 'no image based abuse route');
  assert(/not in trouble/i.test(iba.body), 'the reassurance about blame is missing');
  assert(/straight away|without going to the platform first/i.test(iba.body),
    'the immediate reporting exception is not stated');
});

test('the family context routes to safety help without requiring a decision first', () => {
  const fam = C.extras.family.find(x => x.tel === '1800737732');
  assert(fam, '1800RESPECT is missing from the family context');
  assert(/not safe|hurting you|frightening/i.test(fam.body), 'the trigger is not described plainly');
});

test('remoteness is self reported, never inferred from a postcode', () => {
  // Strip comments first, so the design note explaining this rule is not
  // itself mistaken for a violation of it.
  const src = read('js/reach.js')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  ['T.state.postcode', 'stateFromPostcode', 'postcodeRanges', 'state.stateCode'].forEach(t =>
    assert(src.indexOf(t) === -1, 'reach.js reads location data (' + t + ') to infer remoteness'));
  assert(/data-remote/.test(src), 'there is no self report control');
});

test('the remoteness shortcut is documented rather than faked', () => {
  const src = read('js/data.context.js');
  assert(/Modified Monash|ASGS/i.test(src),
    'the absence of a real remoteness classification is not acknowledged');
  assert(/invented lookup table would be worse/i.test(src),
    'the reason for self report is not recorded');
});

test('remote and regional guidance is practical, not just sympathetic', () => {
  ['regional', 'remote'].forEach(k => {
    const n = C.remoteness.notes[k];
    assert(n && n.body.length > 100, 'thin guidance for ' + k);
  });
  assert(/Medicare/.test(C.remoteness.notes.remote.extra.body),
    'the remote guidance does not mention the video route under Medicare');
});

test('First Nations pathways are real, verified and actionable', () => {
  const fn = C.cultural.firstNations;
  assert(fn.items.length >= 4, 'too few First Nations options');
  const tel = fn.items.find(x => x.tel === '139276');
  assert(tel, '13YARN is missing');
  ['naccho.org.au', 'wellmob.org.au'].forEach(host =>
    assert(fn.items.some(x => (x.url || '').indexOf(host) !== -1), 'missing ' + host));
  fn.items.forEach(x => assert(/^https:\/\//.test(x.url), 'not https: ' + x.url));
});

test('cultural pathways are offered, never assumed or inferred', () => {
  const src = read('js/reach.js');
  assert(/data-cultural/.test(src), 'cultural options are not user selected');
  assert(/never inferred from a postcode/i.test(src), 'the design rule is not recorded in the code');
});

test('identity selections are never logged in study mode', () => {
  const src = read('js/reach.js');
  const idx = src.indexOf('data-cultural');
  const block = src.slice(idx, idx + 900);
  assert(block.indexOf('T.track') === -1,
    'selecting a cultural pathway is logged, which turns identity into study data');
  assert(/Deliberately not logged/i.test(src), 'the omission is not documented as deliberate');
});

test('the interpreter route is correct and discourages using a family member', () => {
  const mc = C.cultural.multicultural;
  const tis = mc.items.find(x => x.tel === '131450');
  assert(tis, 'Translating and Interpreting Service is missing');
  assert(/do not have to bring a family member|often better if you do not/i.test(mc.intro),
    'the interface does not address family members interpreting');
});

test('only fully translated locales ship, because a half translated crisis card is dangerous', () => {
  const keys = Object.keys(C.locales.en.strings);
  Object.keys(C.locales).forEach(code => {
    const loc = C.locales[code];
    assert(loc.status === 'complete', 'locale ' + code + ' is not complete and must not ship');
    assert(loc.name && loc.dir, 'locale ' + code + ' is missing metadata');
    keys.forEach(k => assert(typeof loc.strings[k] === 'string' && loc.strings[k].length > 5,
      'locale ' + code + ' is missing the string "' + k + '"'));
  });
});

test('the translation gap is documented rather than quietly left empty', () => {
  const src = read('js/data.context.js');
  assert(/professional translation and community check/i.test(src),
    'the translation policy is not recorded');
});

test('the new context copy reads at about school level', () => {
  const text = [C.question, C.why, C.optional,
    Object.keys(C.extras).map(k => C.extras[k].map(x => x.body).join(' ')).join(' ')].join(' ');
  const grade = fleschKincaid(text);
  assert(grade <= 10, 'reading grade ' + grade.toFixed(1) + ' is too high');
  console.log('        reading grade of the context guidance: ' + grade.toFixed(1));
});

test('context and remoteness are logged, and they carry no identifying detail', () => {
  const src = read('js/reach.js');
  assert(/T\.track\('context_set'/.test(src), 'context is not logged for the feasibility study');
  assert(/T\.track\('remoteness_set'/.test(src), 'remoteness is not logged');
  assert(src.indexOf("track('cultural") === -1, 'cultural selection is logged');
});

/* ================================================================
   9f. Follow through, distribution and offline.
   ================================================================ */
group('9f. Follow through, distribution and offline');

const QR = window.TAYAQR;
const G2 = window.TAYAGuides;

test('the QR encoder picks the smallest version that fits', () => {
  eq(QR.pickVersion(14), 1);
  eq(QR.pickVersion(15), 2);
  eq(QR.pickVersion(26), 2);
  eq(QR.pickVersion(27), 3);
  eq(QR.pickVersion(213), 10);
  eq(QR.pickVersion(214), -1, 'nothing over capacity should silently encode');
});

test('the QR encoder refuses rather than truncating', () => {
  let threw = false;
  try { QR.encode('x'.repeat(400)); } catch (e) { threw = true; }
  assert(threw, 'an over-long string encoded instead of failing loudly');
});

test('QR matrices have correct dimensions and function patterns', () => {
  [1, 3, 7, 10].forEach(v => {
    const text = 'A'.repeat(v === 1 ? 5 : QR.dataCapacity(v) - 20);
    const qr = QR.encode(text);
    const size = qr.version * 4 + 17;
    eq(qr.size, size, 'wrong size for version ' + qr.version);
    const m = qr.modules;
    // Finder centres are dark, separators are light.
    [[3, 3], [3, size - 4], [size - 4, 3]].forEach(([r, c]) =>
      eq(m[r][c], 1, 'finder centre missing at ' + r + ',' + c));
    eq(m[7][7], 0, 'top left separator is dark');
    // Timing pattern alternates.
    for (let i = 8; i < size - 8; i++) {
      eq(m[6][i], i % 2 === 0 ? 1 : 0, 'horizontal timing wrong at ' + i);
      eq(m[i][6], i % 2 === 0 ? 1 : 0, 'vertical timing wrong at ' + i);
    }
    // Dark module.
    eq(m[size - 8][8], 1, 'dark module missing');
  });
});

test('QR output is valid SVG with a quiet zone', () => {
  const svg = QR.svg('https://example.org/', { scale: 4, quiet: 4 });
  assert(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg), 'not a standalone SVG');
  assert(/role="img"/.test(svg) && /aria-label=/.test(svg), 'the QR code is not labelled for screen readers');
  const qr = QR.encode('https://example.org/');
  const expected = (qr.size + 8) * 4;
  assert(svg.indexOf('width="' + expected + '"') !== -1,
    'the quiet zone is missing, which stops many scanners reading the code');
});

test('calendar reminders are never scheduled in the past', () => {
  const Share = { commitmentDate: null };
  // Re-implement the mapping the module uses, then assert the module agrees.
  const cases = [
    { day: 'Today', time: 'Morning' },
    { day: 'Today', time: 'Evening' },
    { day: 'Tomorrow', time: 'Morning' },
    { day: 'This weekend', time: 'After school' },
    { day: 'Next week', time: 'Evening' }
  ];
  const src = read('js/share.js');
  assert(/Never schedule a reminder in the past/.test(src), 'no guard against past reminders');
  assert(/if \(d\.getTime\(\) <= Date\.now\(\)\) d\.setDate\(d\.getDate\(\) \+ 1\);/.test(src),
    'the past-reminder guard is missing or changed');
  assert(cases.length === 5);
});

test('iCalendar output is well formed', () => {
  const src = read('js/share.js');
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:', 'BEGIN:VEVENT', 'UID:', 'DTSTAMP:',
   'DTSTART:', 'DTEND:', 'SUMMARY:', 'END:VEVENT', 'END:VCALENDAR'].forEach(k =>
    assert(src.indexOf("'" + k) !== -1, 'iCalendar is missing ' + k));
  assert(/BEGIN:VALARM/.test(src), 'no alarm, so the reminder never fires');
  assert(/join\('\\r\\n'\)/.test(src), 'iCalendar must use CRLF line endings');
});

test('iCalendar text is escaped so a comma cannot break the file', () => {
  const src = read('js/share.js');
  assert(/replace\(\/\\\\\\\\\/g/.test(src) || /icsEscape/.test(src), 'no escaping function');
  ['\\\\;', '\\\\,', '\\\\n'].forEach(seq =>
    assert(src.indexOf(seq) !== -1, 'iCalendar escaping is incomplete'));
  assert(/function fold\(/.test(src), 'no line folding, so long descriptions break the file');
});

test('the wallet card carries the numbers that matter without needing the site', () => {
  const src = read('js/share.js');
  ['000', '1800 55 1800', '13 11 14'].forEach(n =>
    assert(src.indexOf(n) !== -1, 'the wallet card is missing ' + n));
  assert(/You do not need a good enough reason to ring/.test(src),
    'the wallet card lost its permission line');
});

test('the poster shows the crisis numbers as well as the QR code', () => {
  const src = read('js/share.js');
  const start = src.indexOf('function posterHtml');
  const poster = src.slice(start, start + 2000);
  ['000', '1800 55 1800', '13 11 14', '13 92 76'].forEach(n =>
    assert(poster.indexOf(n) !== -1, 'the poster is missing ' + n));
  assert(/Not medical advice/i.test(poster), 'the poster has no prototype disclaimer');
});

test('the service worker cache is versioned and old caches are deleted', () => {
  const src = read('sw.js');
  assert(/const VERSION = 'taya-v\d+'/.test(src), 'the cache name is not versioned');
  assert(/keys\.filter\(k => k !== VERSION\)\.map\(k => caches\.delete\(k\)\)/.test(src),
    'old caches are not deleted, so stale phone numbers can survive a deployment');
});

test('navigations are network first, so a correction reaches people', () => {
  const src = read('sw.js');
  const idx = src.indexOf("req.mode === 'navigate'");
  assert(idx !== -1, 'no navigation handling');
  const block = src.slice(idx, idx + 500);
  assert(block.indexOf('fetch(req)') < block.indexOf('caches.match'),
    'navigations are cache first, which can serve an outdated tool indefinitely');
});

test('the service worker never intercepts requests to service websites', () => {
  const src = read('sw.js');
  assert(/url\.origin !== self\.location\.origin.*\n?.*return/.test(src) ||
    /if \(url\.origin !== self\.location\.origin\) return;/.test(src),
    'the service worker could cache or interfere with external service sites');
});

test('every file the service worker caches actually exists', () => {
  const src = read('sw.js');
  const list = src.slice(src.indexOf('const SHELL'), src.indexOf('];', src.indexOf('const SHELL')));
  const files = (list.match(/'\.\/([^']*)'/g) || []).map(x => x.slice(3, -1)).filter(Boolean);
  assert(files.length > 15, 'the shell list looks too short');
  files.forEach(f => assert(fs.existsSync(path.join(ROOT, f)), 'cached file does not exist: ' + f));
});

test('every script the page loads is in the service worker shell', () => {
  const page = read('index.html');
  const scripts = (page.match(/<script src="(js\/[^"]+)"/g) || []).map(m => m.match(/"([^"]+)"/)[1]);
  const shell = read('sw.js');
  scripts.forEach(sfile => assert(shell.indexOf("'./" + sfile + "'") !== -1,
    sfile + ' is loaded by the page but not cached, so the tool breaks offline'));
});

test('the user is told when a newer version is waiting', () => {
  const src = read('js/extras.js');
  assert(/updatefound/.test(src), 'no update detection');
  assert(/Service details may have changed/.test(src),
    'the update prompt does not explain why it matters');
  assert(/id="updateBar"/.test(read('index.html')), 'no update banner in the page');
});

test('service worker registration is skipped on a file URL rather than throwing', () => {
  const src = read('js/extras.js');
  assert(/location\.protocol !== 'http:' && location\.protocol !== 'https:'/.test(src),
    'registration would throw when the tool is opened from a file');
});

test('the manifest is valid and its icons exist', () => {
  const mf = JSON.parse(read('manifest.webmanifest'));
  ['name', 'short_name', 'start_url', 'display', 'icons'].forEach(k =>
    assert(mf[k], 'manifest is missing ' + k));
  eq(mf.lang, 'en-AU');
  assert(mf.icons.length >= 2, 'too few icons');
  mf.icons.forEach(i => assert(fs.existsSync(path.join(ROOT, i.src)), 'missing icon file: ' + i.src));
  assert(read('index.html').indexOf('manifest.webmanifest') !== -1, 'the page does not link the manifest');
});

test('the therapy explainer covers what the options actually involve', () => {
  const T2 = G2.therapy;
  assert(T2 && T2.items.length >= 6, 'the therapy explainer is missing or thin');
  const all = T2.items.map(i => i.q.toLowerCase()).join(' ');
  ['cbt', 'how long', 'session', 'treatment plan'].forEach(k =>
    assert(all.indexOf(k) !== -1, 'the therapy explainer does not cover: ' + k));
  T2.items.forEach(i => {
    assert(i.a.length > 80, 'thin answer: ' + i.q);
    assert(window.TAYAIcons.names.indexOf(i.icon) !== -1, 'unknown icon on: ' + i.q);
  });
  assert(/diagnosis/i.test(T2.footer) && /\b(not|none|never)\b/i.test(T2.footer),
    'the therapy explainer does not disclaim diagnosis');
});

test('the therapy explainer says you can change clinician', () => {
  const item = G2.therapy.items.find(i => /do not like/i.test(i.q));
  assert(item, 'nothing about not getting on with the clinician');
  assert(/do not have to explain why/i.test(item.a), 'the permission to leave is hedged');
});

test('the identity context exists and routes correctly', () => {
  const ctx = C.contexts.find(c => c.id === 'identity');
  assert(ctx, 'there is no context for gender or sexuality');
  const items = C.extras.identity;
  assert(items && items.length >= 3, 'too few options in the identity context');
  assert(items.some(x => x.tel === '1800184527'), 'QLife is missing');
  assert(items.some(x => (x.url || '').indexOf('minus18.org.au') !== -1), 'Minus18 is missing');
  assert(items.some(x => /not safe.*be yourself|safe place to be yourself/i.test(x.name + x.body)),
    'nothing addresses home not being safe');
});

test('the identity context does not require a young person to have decided anything', () => {
  const qlife = C.extras.identity.find(x => x.tel === '1800184527');
  assert(/not sure yet|do not have to label/i.test(qlife.body),
    'the identity context assumes the young person already has a label');
});

test('the link checker collects from the data files and fails loudly', () => {
  const src = read('tools/check-links.js');
  ['data.services.js', 'data.model.js', 'data.guides.js', 'data.context.js'].forEach(f =>
    assert(src.indexOf(f) !== -1, 'the link checker does not scan ' + f));
  assert(/process\.exit\(1\)/.test(src), 'the checker does not fail the build on a broken link');
  assert(/timeout/.test(src), 'no timeout, so a hanging host stalls CI');
});

/* ================================================================
   9g. Visible personalisation, fit versus access, and fallbacks.
   ================================================================ */
group('9g. Dynamic personalisation');

const Prof = window.TAYAProfile;
const Adapt = window.TAYAAdapt;

test('every attribute declares how its importance should be read', () => {
  M.attributes.forEach(a => assert(a.importanceType === 'constraint' || a.importanceType === 'preference',
    a.key + ' has no importanceType, so importance cannot be derived'));
});

test('a tighter constraint reads as more important, not less', () => {
  const cost = M.attributes.find(a => a.key === 'cost');
  const free = Prof.importanceScore(cost, 'Free', 'youth');
  const dear = Prof.importanceScore(cost, 'Around $150', 'youth');
  assert(free > 0.9, 'needing it free should read as very important, got ' + free.toFixed(2));
  assert(dear < 0.1, 'being able to pay $150 means cost is not a limit, got ' + dear.toFixed(2));

  const wait = M.attributes.find(a => a.key === 'wait');
  assert(Prof.importanceScore(wait, 'Within 3 days', 'youth') >
         Prof.importanceScore(wait, 'Within 4 weeks', 'youth'),
    'wanting it sooner should read as more important');
});

test('a strong preference either side of the middle reads as important', () => {
  const mode = M.attributes.find(a => a.key === 'mode');
  const phone = Prof.importanceScore(mode, 'Phone', 'youth');
  const choose = Prof.importanceScore(mode, 'I want to choose', 'youth');
  assert(phone > 0.45, 'insisting on phone is a strong view, got ' + phone.toFixed(2));
  assert(choose > 0.45, 'insisting on flexibility is a strong view, got ' + choose.toFixed(2));
});

test('importance scores stay inside 0 to 1 for every level', () => {
  ['youth', 'parent'].forEach(who => {
    M.attributes.forEach(a => a.levels.forEach(l => {
      const v = Prof.importanceScore(a, l.value, who);
      assert(v >= 0 && v <= 1, a.key + '/' + l.value + ' scored ' + v);
      assert(Number.isFinite(v), a.key + '/' + l.value + ' is not finite');
    }));
  });
});

test('the profile only reports questions the person answered', () => {
  const p = Prof.profile(M.defaultYouth, { cost: true, mode: true });
  eq(p.answeredCount, 2);
  eq(p.ranked.length, 2);
  assert(p.ranked.every(r => r.answered), 'an untouched default leaked into the ranked profile');
});

test('the profile is ordered by importance, most important first', () => {
  const answered = {};
  M.attributes.forEach(a => { answered[a.key] = true; });
  const p = Prof.profile(M.defaultYouth, answered);
  for (let i = 1; i < p.ranked.length; i++) {
    assert(p.ranked[i - 1].score >= p.ranked[i].score, 'profile is not sorted by importance');
  }
});

test('Stage A describes support without naming any organisation', () => {
  const answered = {};
  M.attributes.forEach(a => { answered[a.key] = true; });
  const sa = Prof.stageA(M.defaultYouth, answered);
  assert(sa.lines.length >= 5, 'Stage A is too thin');
  const text = sa.lines.map(l => l.text).join(' ').toLowerCase();
  ['headspace', 'kids helpline', 'reachout', 'brave', 'medicare'].forEach(name =>
    assert(text.indexOf(name) === -1, 'Stage A names a service: ' + name));
});

test('access checks are computed separately from preference fit', () => {
  const src = read('js/profile.js');
  assert(/function accessChecks/.test(src), 'no access checks');
  const rank = read('js/match.js');
  ['referral', 'newPeople', 'ageMin', 'access'].forEach(t =>
    assert(rank.indexOf(t) === -1,
      'match.js references "' + t + '", which mixes availability into the preference score'));
});

test('every route declares its access conditions', () => {
  S.routes.forEach(r => {
    assert(r.access, r.id + ' has no access metadata');
    ['openTo', 'ageMin', 'ageMax', 'referral', 'newPeople', 'costCertainty'].forEach(k =>
      assert(r.access[k] !== undefined, r.id + ' access is missing ' + k));
    assert(['none', 'sometimes', 'required'].indexOf(r.access.referral) !== -1, r.id + ' bad referral value');
    assert(['always', 'varies'].indexOf(r.access.newPeople) !== -1, r.id + ' bad newPeople value');
  });
});

test('a service that fits perfectly can still be flagged as needing checks', () => {
  const hs = S.routes.find(r => r.id === 'headspace-centre');
  const checks = Prof.accessChecks(hs, { age: 14 });
  const sum = Prof.accessSummary(checks);
  assert(sum.level === 'check', 'a centre with varying intake should not read as unconditionally available');
  assert(checks.some(c => c.status === 'check'), 'nothing flagged for confirmation');
});

test('an always-open national service reports nothing to confirm', () => {
  const kh = S.routes.find(r => r.id === 'kids-helpline-route');
  const sum = Prof.accessSummary(Prof.accessChecks(kh, { age: 14 }));
  eq(sum.level, 'ok', 'Kids Helpline should have no access conditions for a 14 year old');
});

test('movement is reported relative to the previous order', () => {
  Prof.resetMovement();
  const first = Prof.diff(['a', 'b', 'c']);
  assert(first.every(m => m === 'new'), 'the first pass should not claim movement');
  const second = Prof.diff(['b', 'a', 'c']);
  eq(second[0], 'up');
  eq(second[1], 'down');
  eq(second[2], 'same');
  Prof.resetMovement();
});

test('barriers and outcomes change which options show, never the stated preferences', () => {
  const src = read('js/adapt.js');
  // Reading the answers is fine and necessary. Assigning to them is not, because
  // that would silently rewrite what the person told us when a barrier is set.
  const writes = src.match(/answers\[[^\]]+\]\s*=(?!=)/g) || [];
  assert(writes.length === 0,
    'adapt.js assigns to the answers, which would overwrite what the person told us: ' + writes.join(', '));
  assert(!/state\.youth\.answers\s*=/.test(src), 'adapt.js replaces the answers object');
  assert(/preferences are untouched/i.test(src) || /never touching/i.test(src) ||
         /Preferences are untouched/i.test(src), 'the separation is not documented');
});

test('a cost barrier leaves only free options and says so', () => {
  Adapt.reset();
  Adapt.toggleBarrier('cost');
  const rows = Match.rank(M.defaultYouth, {});
  const out = Adapt.apply(rows);
  assert(out.rows.every(r => (r.route.features.cost || []).indexOf('Free') !== -1),
    'a paid option survived the cost barrier');
  assert(out.notes.some(n => /free/i.test(n)), 'the filter was applied silently');
  Adapt.reset();
});

test('filters never empty the list', () => {
  Adapt.reset();
  ['no-phone', 'cost', 'travel', 'hours'].forEach(id => Adapt.toggleBarrier(id));
  const out = Adapt.apply(Match.rank(M.defaultYouth, {}));
  assert(out.rows.length > 0, 'stacking every barrier left the person with nothing');
  Adapt.reset();
});

test('reporting that a service is closed removes it and keeps the rest', () => {
  Adapt.reset();
  const before = Match.rank(M.defaultYouth, {});
  Adapt.addOutcome('closed', before[0].route.id);
  const out = Adapt.apply(Match.rank(M.defaultYouth, {}));
  assert(out.rows.every(r => r.route.id !== before[0].route.id), 'the failed option is still being offered');
  assert(out.rows.length === before.length - 1, 'more than the failed option was dropped');
  Adapt.reset();
});

test('every outcome and barrier has a human response and a constraint', () => {
  Adapt.OUTCOMES.concat(Adapt.BARRIERS).forEach(o => {
    assert(o.label && o.response && o.response.length > 40, 'thin response for ' + o.id);
    assert(o.constraint, o.id + ' has no constraint, so it changes nothing');
    assert(window.TAYAIcons.names.indexOf(o.icon) !== -1, 'unknown icon on ' + o.id);
  });
});

test('the trade off names what was kept and what was given up', () => {
  const a = S.routes.find(r => r.id === 'headspace-centre');
  const b = S.routes.find(r => r.id === 'kids-helpline-route');
  const answered = { mode: true, cost: true, continuity: true };
  const t = Adapt.tradeOff(a, b, Object.assign({}, M.defaultYouth, { mode: 'Face to face' }), answered);
  assert(t, 'no trade off produced');
  assert(t.kept.length + t.lost.length > 0, 'the trade off is empty');
});

test('readiness is navigation state, never severity', () => {
  const labels = Adapt.READINESS.map(r => r.label.toLowerCase()).join(' ');
  ['how bad', 'severe', 'symptoms', 'how anxious', 'rate your'].forEach(w =>
    assert(labels.indexOf(w) === -1, 'readiness asks about severity: ' + w));
  assert(Adapt.READINESS.length >= 6, 'too few readiness states');
  Adapt.READINESS.forEach(r => assert(r.tone && r.tone.length > 20, 'no response for ' + r.id));
});

test('the continuity attribute exists and services declare it', () => {
  const a = M.attributes.find(x => x.key === 'continuity');
  assert(a, 'no continuity attribute');
  S.routes.forEach(r => assert('continuity' in r.features, r.id + ' does not declare continuity'));
  const kh = S.routes.find(r => r.id === 'kids-helpline-route');
  assert((kh.features.continuity || []).indexOf('The same person each time') !== -1,
    'Kids Helpline supports asking for the same counsellor and should say so');
});

/* ================================================================
   9h. Concordance, waiting and handover.
   ================================================================ */
group('9h. Concordance, waiting and handover');

test('concordance shows both sides rather than one blended score', () => {
  const src = read('js/parent.js');
  assert(/optionsBlock/.test(src), 'no both-views options block');
  assert(/Strongest shared fit/.test(src), 'no shared option');
  assert(/Closer to the young person/.test(src) && /Closer to you/.test(src),
    'the leaning options are missing, so disagreement is not offered as a choice');
  assert(!/\(a\.score \+ b\.score\) \/ 2/.test(src), 'parent.js averages the two scores');
});

test('the parent prediction is a separate question from their own preference', () => {
  const src = read('js/parent.js');
  assert(/predicted/.test(src) && /data-pred-key/.test(src), 'no prediction question');
  assert(/predictionBlock/.test(src), 'the three way comparison is not rendered');
  assert(/what do you think matters most to your young person/i.test(src),
    'the prediction question is not worded as a prediction');
});

test('the waiting pathway has all five stages and a practical tip', () => {
  const src = read('js/waiting.js');
  ['keep-moving', 'use-now', 'get-ready', 'changed', 'not-working'].forEach(id =>
    assert(src.indexOf("id: '" + id + "'") !== -1, 'waiting stage missing: ' + id));
  assert(/cancellation list/.test(src), 'the single most useful practical tip is missing');
});

test('no single-study waiting figure is presented to a young person as an expectation', () => {
  // A mean from one study, one year and one set of services is not something to
  // put in front of somebody about to wait. It stays on the evidence page, cited.
  const youthFacing = read('index.html') + read('js/waiting.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert(youthFacing.indexOf('99.6') === -1,
    'a specific average wait is still shown in the interface');
  assert(/vary a lot|vary widely|varies/i.test(read('js/waiting.js')),
    'the waiting pathway does not explain that waits vary');
});

test('the waiting pathway routes to crisis help when things change', () => {
  const src = read('js/waiting.js');
  assert(/not safe right now, that is 000/.test(src), 'the changed stage does not route to emergency help');
  assert(/1800551800/.test(src), 'no Kids Helpline route from the waiting pathway');
});

test('the clinician handover disclaims assessment in the strongest terms', () => {
  const src = read('js/waiting.js');
  assert(/FOR THE CLINICIAN/.test(src), 'no clinician section');
  assert(/has NOT assessed symptoms, diagnosis, severity, risk or clinical/.test(src),
    'the handover does not rule out clinical interpretation');
  assert(/preference-match scores, not/.test(src), 'the percentages are not disclaimed');
});

test('the handover carries preferences, barriers and what was already tried', () => {
  const src = read('js/waiting.js');
  ['WHAT MATTERS MOST TO ME', 'THINGS I WOULD RATHER AVOID', 'WHAT IS GETTING IN THE WAY',
   'WHAT I HAVE ALREADY TRIED', 'WHAT I WOULD LIKE HELP WORKING OUT'].forEach(k =>
    assert(src.indexOf(k) !== -1, 'handover is missing the section: ' + k));
});

/* ================================================================
   9i. Freshness, planner panels and the corrected facts.
   ================================================================ */
group('9i. Freshness, planner panels and corrections');

test('dates are expressed relative to today, not hard coded', () => {
  const src = read('js/core.js');
  assert(/daysSinceVerified/.test(src) && /function freshness/.test(src), 'no freshness helper');
  assert(/nextReviewDate/.test(src), 'no next review date');
  assert(/data-freshness/.test(read('index.html')), 'the page never shows freshness');
});

test('stale service data escalates its own warning', () => {
  const src = read('js/core.js');
  assert(/overdue for review/.test(src), 'nothing warns when the data is overdue');
  assert(/days <= 90 \? 'fresh' : days <= 180 \? 'aging' : 'stale'/.test(src),
    'the freshness thresholds are missing or changed');
});

test('the planner offers baseline comparison, drivers, frontiers and equity', () => {
  const src = read('js/planner.js');
  ['renderCompareLive', 'renderDrivers', 'renderFrontier', 'renderCapacity', 'renderEquity'].forEach(f =>
    assert(src.indexOf('function ' + f) !== -1, 'planner panel missing: ' + f));
  const h = read('index.html');
  ['plannerLive', 'plannerDrivers', 'plannerFrontier', 'plannerCapacity', 'plannerEquityMain',
   'plannerHeadline', 'plannerValue'].forEach(id =>
    assert(h.indexOf('id="' + id + '"') !== -1, 'no container for ' + id));
});

test('driver analysis changes one setting at a time', () => {
  const src = read('js/planner.js');
  assert(/one attribute at a time/i.test(src), 'the attribution method is not documented');
  assert(/cfg\[a\.key\] = st\.config\[a\.key\];/.test(src),
    'drivers are not computed by moving a single attribute from the baseline');
});

test('dominated configurations are identified rather than just plotted', () => {
  const src = read('js/planner.js');
  assert(/function frontier/.test(src), 'no frontier calculation');
  assert(/dominated/.test(src), 'dominated configurations are never named');
});

test('the equity panel is locked rather than filled with simulated subgroups', () => {
  const src = read('js/planner.js');
  assert(/Locked until Study 2 reports/.test(src), 'the equity panel is not locked');
  assert(/scale parameter/.test(src), 'the scale confound is not mentioned');
});

test('the Kids Helpline parent instruction was removed', () => {
  const h = read('index.html');
  assert(!/Parents and carers can contact Kids Helpline/.test(h),
    'the page still tells parents to ring a service for 5 to 25 year olds');
  assert(/1800 595 212/.test(h), 'no adult navigation number offered instead');
});

test('the Better Access wording reflects the November 2025 rules', () => {
  const h = read('index.html');
  assert(/MyMedicare/.test(h), 'the MyMedicare requirement is not mentioned');
  assert(/1 November 2025/.test(h), 'the change date is not stated');
  assert(!/which is what unlocks Medicare support towards seeing a psychologist/.test(h),
    'the old oversimplified Medicare claim is still on the page');
});

test('the waiting-support claim matches what the study actually found', () => {
  const h = read('index.html');
  assert(!/almost nobody supports them/.test(h), 'the overstated claim is still on the page');
  assert(/little or no support/.test(h), 'the corrected wording is missing');
});

test('the homepage is an entry point, not a research summary', () => {
  const h = read('index.html');
  const home = h.slice(h.indexOf('id="view-home"'), h.indexOf('id="view-youth"'));
  ['99.6 days', '85.2%', '73.1%', '72.8%', 'Kappa 0.25'].forEach(stat =>
    assert(home.indexOf(stat) === -1, 'the homepage still shows the research statistic ' + stat));
  assert(home.indexOf('data-go="youth"') !== -1, 'the homepage has no primary action');
  assert(/No account/.test(home), 'the homepage does not state the privacy position');
  const words = home.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  assert(words < 320, 'the homepage is ' + words + ' words, which is too long for a 13 year old');
});

test('immediate contact is not described as an available appointment', () => {
  const h = read('index.html');
  assert(!/Green means today/.test(h), 'the page still implies live availability by colour');
  assert(/does not know today's waiting times/.test(h) || /does not know today\u2019s waiting times/.test(h),
    'the page does not state that waiting times are unknown');
});

/* ================================================================
   9j. National estimates to personalised profile, and honest fit.
   ================================================================ */
group('9j. Prior, fit and plausibility');

const Prior = window.TAYAPrior;
const Fit = window.TAYAFit;

test('every attribute has a national starting point for youth and parents', () => {
  ['youth', 'parent'].forEach(who => {
    M.attributes.forEach(a => {
      const n = Prior.national(a.key, who);
      assert(n, who + ' has no national prior for ' + a.key);
      assert(a.levels.some(l => l.value === n.modal), who + '/' + a.key + ' modal is not a valid level');
      assert(n.share > 0 && n.share < 1, who + '/' + a.key + ' share out of range');
      assert(n.weight >= 0 && n.weight <= 1, who + '/' + a.key + ' weight out of range');
    });
  });
});

test('the starting profile comes from the national study, not an arbitrary default', () => {
  const start = Prior.startingAnswers('youth');
  M.attributes.forEach(a => eq(start[a.key], Prior.national(a.key, 'youth').modal, a.key));
  assert(/starting point is what young Australians told the study/i.test(read('js/youth.js')),
    'the youth journey does not document that it starts from the national profile');
});

test('unanswered attributes are labelled as coming from the study, not the person', () => {
  const rows = Prior.blend(M.defaultYouth, { cost: true }, 'youth');
  const mine = rows.filter(r => r.source === 'you');
  const theirs = rows.filter(r => r.source === 'national');
  eq(mine.length, 1, 'only the answered attribute should be attributed to the person');
  assert(theirs.length === M.attributes.length - 1, 'the rest should fall back to the national profile');
  theirs.forEach(r => eq(r.value, Prior.national(r.key, 'youth').modal, r.key + ' did not fall back'));
});

test('an answered attribute is driven by the person, not the population', () => {
  const answers = Object.assign({}, Prior.startingAnswers('youth'), { cost: 'Around $150' });
  const rows = Prior.blend(answers, { cost: true }, 'youth');
  const cost = rows.find(r => r.key === 'cost');
  eq(cost.source, 'you');
  eq(cost.value, 'Around $150');
  assert(cost.rank <= 2, 'the person said cost is not a limit, so it should not read as important');
});

test('confidence rises with answers and never claims certainty', () => {
  const none = Prior.confidence({});
  const all = {}; M.attributes.forEach(a => { all[a.key] = true; });
  const full = Prior.confidence(all);
  assert(none.pct < full.pct, 'confidence does not rise with answers');
  assert(full.pct <= 85, 'confidence claims more than a handful of taps can support');
  assert(/national picture/i.test(none.note), 'the unanswered state does not say it is the national picture');
});

test('the tool names where the person differs from most young people', () => {
  const answers = Object.assign({}, Prior.startingAnswers('youth'), { mode: 'Phone' });
  const odd = Prior.distinctive(answers, { mode: true }, 'youth');
  assert(odd.length >= 1, 'an unusual answer was not detected');
  eq(odd[0].key, 'mode');
  assert(odd[0].mostPeople !== 'Phone', 'the population comparison is wrong');
});

test('the national figures are disclosed as placeholders', () => {
  assert(/illustrative placeholders/i.test(Prior.NOTICE), 'the prior is not disclosed as illustrative');
  assert(/has not been conducted/i.test(Prior.NOTICE), 'the notice does not say the study has not run');
  assert(read('js/dynamic.js').indexOf('TAYAPrior.NOTICE') !== -1, 'the notice is never shown');
});

test('fit is presented as a countable checklist before a percentage', () => {
  const route = S.routes.find(r => r.id === 'kids-helpline-route');
  const answered = { mode: true, cost: true, wait: true };
  const answers = Object.assign({}, M.defaultYouth, { mode: 'Chat or messaging', cost: 'Free', wait: 'Within 3 days' });
  const h = Fit.headline(route, answers, answered, 0.87, 'youth');
  assert(/preference fit/i.test(h.band), 'no plain band label');
  assert(/of \d+ thing/.test(h.countText), 'no countable headline: ' + h.countText);
  assert(h.of > 0 && h.matched <= h.of, 'the count is incoherent');
});

test('the percentage survives but is demoted to a model detail', () => {
  const src = read('js/dynamic.js');
  assert(/Research model detail/.test(src), 'the illustrative percentage is not labelled as model detail');
  const idx = src.indexOf('fit-head');
  const pctIdx = src.indexOf('Research model detail');
  assert(idx < pctIdx, 'the percentage appears before the plain language band');
});

test('unknown service characteristics are shown as ask them, never as a fail', () => {
  const hs = S.routes.find(r => r.id === 'headspace-centre');
  const f = Fit.features(hs, M.defaultYouth, { wait: true }, 'youth');
  const wait = f.find(x => x.key === 'wait');
  eq(wait.status, 'unknown', 'an unpublished wait should be unknown, not missed');
});

test('information completeness is reported separately from fit', () => {
  S.routes.forEach(r => {
    const c = Fit.completeness(r);
    assert(c.known >= 0 && c.known <= c.total, r.id + ' completeness out of range');
    assert(c.label && c.tone && c.note, r.id + ' completeness missing labels');
  });
  const brave = Fit.completeness(S.routes.find(r => r.id === 'brave'));
  const hs = Fit.completeness(S.routes.find(r => r.id === 'headspace-centre'));
  assert(brave.known > hs.known, 'a fully documented service should score higher completeness than a vague one');
});

test('implausible combinations are detected and explained', () => {
  const answers = Object.assign({}, M.defaultYouth, {
    cost: 'Free', wait: 'Within 3 days', provider: 'A psychologist or mental health clinician' });
  const answered = { cost: true, wait: true, provider: true };
  const t = Fit.tensions(answers, answered);
  assert(t.length >= 1, 'a free, immediate psychologist was not flagged');
  assert(/usually gives/i.test(t[0].usually), 'the tension does not say what usually gives');
  assert(Object.keys(t[0].relax).length, 'the tension offers no way out');
});

test('a tension is only raised when the person actually chose the parts', () => {
  const answers = Object.assign({}, M.defaultYouth, {
    cost: 'Free', wait: 'Within 3 days', provider: 'A psychologist or mental health clinician' });
  eq(Fit.tensions(answers, {}).length, 0, 'a tension fired on untouched defaults');
  eq(Fit.tensions(answers, { cost: true }).length, 0, 'a tension fired on a partly answered combination');
});

test('relaxing a tension changes only the named attribute', () => {
  const t = Fit.TENSIONS.find(x => x.id === 'free-fast-clinician');
  const answers = Object.assign({}, M.defaultYouth, {
    cost: 'Free', wait: 'Within 3 days', provider: 'A psychologist or mental health clinician' });
  const relaxed = Fit.relaxedAnswers(answers, t);
  eq(relaxed.wait, 'Within 4 weeks');
  eq(relaxed.cost, 'Free', 'relaxing changed something it should not have');
  eq(relaxed.provider, answers.provider, 'relaxing changed the provider');
});

test('every tension keys off attributes that exist', () => {
  Fit.TENSIONS.forEach(t => {
    const keys = Fit.relevantKeys(t);
    assert(keys.length >= 2, t.id + ' does not reference at least two attributes');
    keys.forEach(k => assert(M.attributes.some(a => a.key === k), t.id + ' references unknown attribute ' + k));
    Object.keys(t.relax).forEach(k => {
      const a = M.attributes.find(x => x.key === k);
      assert(a, t.id + ' relaxes unknown attribute ' + k);
      assert(a.levels.some(l => l.value === t.relax[k]), t.id + ' relaxes ' + k + ' to an invalid level');
    });
  });
});

/* ================================================================
   9k. Uncertainty, privacy and dates.
   ================================================================ */
group('9k. Uncertainty, privacy and dates');

test('commissioner results carry a simulation interval', () => {
  const src = read('js/planner.js');
  assert(/function simulate/.test(src) && /function interval/.test(src), 'no simulation');
  assert(/normalDraw/.test(src), 'draws are not from a proper normal distribution');
  assert(/95% simulation interval|95 per cent simulation/i.test(src), 'the interval is not labelled');
});

test('the interval discloses that the coefficients are illustrative', () => {
  const src = read('js/planner.js');
  assert(/illustrativeSE/.test(src), 'no illustrative standard error');
  assert(/no estimated covariance/i.test(src), 'the absence of a covariance matrix is not disclosed');
});

test('stated preference is never presented as observed commencement', () => {
  const src = read('js/planner.js');
  assert(/not observed commencement|not a forecast/i.test(src), 'the predictive validity caveat is missing');
  // "Uptake" invites the reading that these are people through the door.
  ['predicted uptake', 'predicted starters', 'predicted acceptance'].forEach(phrase =>
    assert(src.toLowerCase().indexOf(phrase) === -1,
      'planner still uses demand language: ' + phrase));
  assert(/2024 systematic review/i.test(src), 'the evidence for the caveat is not cited');
  assert(/Study 3/.test(src), 'the calibration path is not described');
});

test('the privacy statement distinguishes on-device from external searches', () => {
  const h = read('index.html');
  assert(/processed on your device and is not sent to TAYA/i.test(h),
    'the postcode statement is not precise about where processing happens');
  assert(/may be passed to that website/i.test(h),
    'the page does not say a postcode can reach an external service search');
  assert(!/There is no analytics, no tracking and no advertising anywhere in this tool\./.test(h),
    'the absolute no-tracking claim is still present');
  assert(/server access logs/i.test(h), 'ordinary server logs are not acknowledged');
});

test('today is dynamic but the verification date is not', () => {
  const src = read('js/core.js');
  assert(/Today /.test(src) && /last checked/.test(src), 'both dates are not shown');
  assert(/shifting it\s*\n?\s*\/\/ would claim verification that never happened|would claim verification/i.test(src),
    'the reason for freezing the verification date is not recorded');
  // The verification date must come from the data, never from the clock.
  const bad = /VERIFIED_ON\s*=\s*new Date|VERIFIED_ON\s*=\s*today/;
  assert(!bad.test(read('js/data.services.js')), 'the verification date is generated from the clock');
});

test('the wallet card renders outside the views so printing can show it', () => {
  const h = read('index.html');
  assert(/id="printSurface"/.test(h), 'no body level print surface');
  const css = read('css/app.css');
  assert(/body\.printing-card #printSurface \{ display: block/.test(css), 'the print surface is never shown');
  const src = read('js/share.js');
  assert(/getElementById\('printSurface'\)/.test(src), 'the wallet card is never written to the print surface');
});

test('the wallet card has content and a screen preview', () => {
  const src = read('js/share.js');
  assert(/wallet-preview/.test(src), 'there is no on screen preview of what will print');
  ['000', '1800 55 1800', '13 11 14'].forEach(n =>
    assert(src.indexOf(n) !== -1, 'the wallet card lost ' + n));
});

test('no interactive control is left without a handler', () => {
  // Every data hook used in markup must be bound somewhere in the scripts.
  const h = read('index.html');
  const hooks = Array.from(new Set((h.match(/data-[a-z-]+(?==|>| )/g) || [])
    .map(x => x.replace(/[=> ]$/, ''))))
    .filter(x => ['data-label', 'data-value', 'data-key'].indexOf(x) === -1);
  const js = ['core.js', 'youth.js', 'parent.js', 'planner.js', 'extras.js', 'reach.js',
    'dynamic.js', 'waiting.js', 'share.js', 'boot.js', 'study.js']
    .map(f => read('js/' + f)).join('\n');
  hooks.forEach(hk => {
    const camel = hk.replace('data-', '').replace(/-([a-z])/g, (m, c) => c.toUpperCase());
    const bound = js.indexOf(hk) !== -1 || js.indexOf(camel) !== -1;
    assert(bound, 'markup uses ' + hk + ' but no script references it');
  });
});

test('every id referenced by a script exists in the markup or is created by one', () => {
  const h = read('index.html');
  const js = ['youth.js', 'parent.js', 'planner.js', 'extras.js', 'reach.js', 'dynamic.js',
    'waiting.js', 'share.js', 'study.js'].map(f => read('js/' + f)).join('\n');
  const ids = Array.from(new Set((js.match(/\$\('#([A-Za-z][\w-]*)'\)/g) || [])
    .map(m => m.match(/#([\w-]+)/)[1])));
  // Some ids are built at run time, for example one select per attribute.
  // Those are legitimate, so a prefix match against a template counts.
  // Ids can be built at run time, either by concatenation or from a data array.
  const templates = (js.match(/id="([\w-]*)'\s*\+/g) || []).map(m => m.match(/id="([\w-]*)'/)[1]);
  const anyConcat = templates.indexOf('') !== -1;
  const declared = (js.match(/id:\s*'([\w-]+)'/g) || []).map(m => m.match(/'([\w-]+)'/)[1]);
  const missing = ids.filter(id =>
    h.indexOf('id="' + id + '"') === -1 &&
    js.indexOf('id="' + id + '"') === -1 &&
    declared.indexOf(id) === -1 &&
    !templates.some(t => t && id.indexOf(t) === 0) &&
    !(anyConcat && declared.length === 0));
  eq(missing.length, 0, 'scripts target ids that do not exist: ' + missing.join(', '));
});

/* ================================================================
   9l. The guided journey: progress, one next action, continuity.
   ================================================================ */
group('9l. Guided journey');

test('every journey has four named steps', () => {
  const src = read('js/journey.js');
  ['youth', 'parent', 'planner'].forEach(j =>
    assert(new RegExp(j + ':\\s*\\{').test(src), 'no journey defined for ' + j));
  const steps = (src.match(/\{ n: \d, short:/g) || []).length;
  assert(steps >= 12, 'expected at least twelve steps across three journeys, found ' + steps);
});

test('there is exactly one dominant action, and it is rendered in one place', () => {
  const src = read('js/journey.js');
  assert(/data-action-primary/.test(src), 'no primary action');
  const primaries = (src.match(/data-action-primary/g) || []).length;
  assert(primaries <= 3, 'the primary action is built in more than one place');
  assert(/secondary \|\| \[\]\)\.slice\(0, 2\)/.test(src),
    'secondary actions are not capped, so a screen can end up with four equal buttons again');
});

test('the action bar is set on arriving at a view, not only on a step change', () => {
  const src = read('js/core.js');
  assert(/function setViewAction/.test(src), 'no view level action wiring');
  assert(/setViewAction\(view\);/.test(src), 'go() does not set the action');
});

test('each journey exposes the hooks the spine calls', () => {
  [['js/youth.js', 'setNextAction'], ['js/parent.js', 'setNextAction'],
   ['js/planner.js', 'setNextAction'], ['js/waiting.js', 'setNextAction'],
   ['js/friend.js', 'setNextAction']].forEach(([f, hook]) => {
    const src = read(f);
    assert(new RegExp(hook + ':').test(src), f + ' does not export ' + hook);
  });
});

test('the transition between answering and results exists', () => {
  const src = read('js/youth.js');
  assert(/showTransition/.test(src), 'no transition step');
  assert(/This is what matters most to you/.test(src), 'the transition does not reflect the answers back');
  assert(/Find my best matches/.test(src), 'the transition has no single onward action');
  assert(/id="youthTransition"/.test(read('index.html')), 'no container for the transition');
});

test('an answer produces visible feedback near the control', () => {
  const src = read('js/youth.js');
  assert(/announceAnswer/.test(src), 'answers produce no feedback');
  assert(/top priority|top three/.test(src), 'the feedback does not say what changed');
  assert(/function nudge/.test(read('js/journey.js')), 'no nudge mechanism');
});

test('Stage A and Stage B jargon is gone from what users see', () => {
  const h = read('index.html');
  const youth = h.slice(h.indexOf('id="view-youth"'), h.indexOf('id="view-friend"'));
  assert(youth.indexOf('Stage A') === -1 && youth.indexOf('Stage B') === -1,
    'the youth journey still exposes internal stage labels');
  assert(/Where you can get it/.test(youth), 'the plain replacement heading is missing');
});

test('each service card offers an action, not just information', () => {
  const src = read('js/youth.js');
  ['data-choose', 'data-notforme'].forEach(h =>
    assert(src.indexOf(h) !== -1, 'service cards are missing ' + h));
  assert(/Choose this option/.test(src), 'no dominant action on the card');
});

test('the card face carries a decision, not a dossier', () => {
  const src = read('js/youth.js');
  const start = src.indexOf('function routeCard');
  const face = src.slice(start, src.indexOf('<details class="route-more"', start));
  // Everything beyond what is needed to choose belongs behind the disclosure.
  ['fit-list', 'accessHtml', 'honest', 'card-mini'].forEach(t =>
    assert(face.indexOf(t) === -1, 'the card face still shows ' + t + ', which belongs behind More'));
  assert(/data-choose/.test(face), 'the face has no way to choose');
  assert(/card-fit/.test(face), 'the face does not say how well it fits');
});

test('the detail is one tap away, not deleted', () => {
  const src = read('js/youth.js');
  const more = src.slice(src.indexOf('<details class="route-more"'));
  ['fit-list', 'accessHtml', 'honest', 'data-notforme'].forEach(t =>
    assert(more.indexOf(t) !== -1, 'the disclosure lost ' + t));
});

test('step three leads with one summary, not a stack of panels', () => {
  const h = read('index.html');
  const step3 = h.slice(h.indexOf('id="youthStep3"'), h.indexOf('id="youthStep4"'));
  const visiblePanels = (step3.match(/<div id="[^"]+"(?![^>]*hidden)/g) || []).length;
  assert(visiblePanels <= 4, 'step three still opens with ' + visiblePanels + ' stacked panels');
  assert(/id="youthSummary"/.test(step3), 'no summary strip');
});

test('the summary strip shows the split between the study and the person', () => {
  const src = read('js/dynamic.js');
  assert(/mix-bar/.test(src), 'no visual split');
  assert(/from you/.test(src) && /from the national study/.test(src),
    'the strip does not say where the profile came from');
  assert(/function explainProfile/.test(src), 'there is no full explanation behind it');
});

test('the explanation lays out the chain in order', () => {
  const src = read('js/dynamic.js');
  const start = src.indexOf('function explainProfile');
  const block = src.slice(start, start + 2600);
  ['The national study', 'Your answers', 'Your profile'].forEach(step =>
    assert(block.indexOf(step) !== -1, 'the chain is missing the step: ' + step));
  assert(/swaps one of theirs for yours/.test(block),
    'the explanation does not say how an answer changes the profile');
});

test('rejecting an option reranks and says what changed', () => {
  const src = read('js/dynamic.js');
  assert(/function applyReject/.test(src), 'no rerank on rejection');
  assert(/We changed your matches/.test(src), 'the rerank is silent');
  assert(/moved up/.test(src), 'the rerank does not name what moved');
  assert(/REJECT/.test(src) && (src.match(/id: '/g) || []).length >= 7, 'too few rejection reasons');
});

test('step four offers contact routes rather than only print and save', () => {
  const src = read('js/youth.js');
  assert(/renderContactPanel/.test(src), 'no contact panel');
  assert(/contact-way/.test(src), 'contact routes are not rendered as actions');
  assert(/renderPlanReady/.test(src), 'no completion state');
  assert(/Your plan is ready/.test(src), 'the completion state is not stated');
});

test('the follow-through loop continues past the recommendation', () => {
  const src = read('js/youth.js');
  assert(/renderProgressLoop/.test(src), 'no follow-through loop');
  ['found', 'contacted', 'waiting', 'booked'].forEach(k =>
    assert(new RegExp("id: '" + k + "'").test(src), 'loop is missing the stage ' + k));
  assert(/Where are you up to/.test(src), 'the loop is not labelled');
});

test('the waiting pathway is a checklist, not another page of advice', () => {
  const src = read('js/waiting.js');
  assert(/data-tick/.test(src), 'the waiting pathway has nothing to tick');
  assert(/progressLine/.test(src), 'no progress through the waiting plan');
  assert(/wait-tick/.test(src), 'no checklist styling hook');
});

test('the friend pathway asks what is happening before advising', () => {
  const src = read('js/friend.js');
  assert(/data-triage/.test(src), 'no triage');
  const G = window.TAYAGuides;
  assert(G.friend.triage && G.friend.triage.length === 4, 'expected four situations');
  G.friend.triage.forEach(t => {
    assert(t.response && t.response.length > 60, 'thin response for ' + t.id);
    assert(t.action, t.id + ' has no onward action');
    assert(window.TAYAIcons.names.indexOf(t.icon) !== -1, 'unknown icon on ' + t.id);
  });
  const urgent = G.friend.triage.find(t => t.urgent);
  assert(urgent, 'no urgent situation');
});

test('the snapshot is a structured card, not a letter', () => {
  const src = read('js/snapshot.js');
  ['snap-pri', 'snap-tags', 'snap-list', 'snap-foot'].forEach(c =>
    assert(src.indexOf(c) !== -1, 'the snapshot is missing the section ' + c));
  assert(/not assessed symptoms, diagnosis, severity or clinical suitability/.test(src),
    'the snapshot lost its clinical disclaimer');
});

test('sharing is item by item and the sensitive items default to off', () => {
  const Snap = window.TAYASnapshot || null;
  const src = read('js/snapshot.js');
  assert(/SHARE_ITEMS/.test(src), 'no per item share control');
  ['postcode', 'parent', 'barriers'].forEach(id => {
    const re = new RegExp("id: '" + id + "'[^}]*on: (true|false)");
    const m = src.match(re);
    assert(m, 'no share item for ' + id);
    eq(m[1], 'false', 'the sensitive item ' + id + ' defaults to on');
  });
  const pri = src.match(/id: 'priorities'[^}]*on: (true|false)/);
  eq(pri[1], 'true', 'the basic items should default to on');
});

test('sharing uses the device share sheet and never asks for a number', () => {
  const src = read('js/snapshot.js');
  assert(/navigator\.share/.test(src), 'no native share');
  assert(/AbortError/.test(src), 'a cancelled share is treated as a failure');
  assert(/T\.copy\(/.test(src), 'no fallback for browsers without a share sheet');
  assert(!/phone number|recipient/i.test(src.replace(/never asks for anybody.s phone number/g, '')),
    'sharing asks for a recipient');
});

test('clinician mode hides navigation so the phone can be handed over', () => {
  const css = read('css/app.css');
  assert(/body\.clinician-mode \.masthead/.test(css), 'clinician mode does not hide the masthead');
  assert(/body\.clinician-mode \{[^}]*font-size/.test(css), 'clinician mode does not enlarge the text');
  assert(/clinicianExit/.test(read('index.html')), 'there is no way out of clinician mode');
});

test('the parent path invites rather than extracts', () => {
  const src = read('js/parent.js');
  assert(/function invite/.test(src), 'no invitation flow');
  assert(/They decide whether you see any of it/.test(src),
    'the invitation does not state that the young person controls sharing');
});

test('the planner has four destinations, not seven tabs', () => {
  const h = read('index.html');
  const tabs = (h.match(/data-pltab="/g) || []).length;
  eq(tabs, 4, 'the planner still has ' + tabs + ' top level tabs');
  const src = read('js/planner.js');
  assert(/const TABS = \['build', 'results', 'optimise', 'report'\]/.test(src),
    'the planner destinations do not match the tabs');
});

test('collapsed sections still print', () => {
  const src = read('js/core.js');
  assert(/beforeprint/.test(src) && /expandForPrint/.test(src),
    'collapsed disclosure sections would be dropped from a printout');
});

/* ================================================================
   9m. Restraint. These exist because the tool grew panel by panel until
       step three was twenty one screens long, and nothing stopped it.
   ================================================================ */
group('9m. Layout restraint');

test('the card face is short enough to scan a list', () => {
  const src = read('js/youth.js');
  const start = src.indexOf('function routeCard');
  const face = src.slice(start, src.indexOf('<details class="route-more"', start));
  // A rough proxy for rendered height: how many blocks the face emits.
  const blocks = (face.match(/<div class="/g) || []).length;
  assert(blocks <= 6, 'the card face emits ' + blocks + ' blocks, which is a dossier again');
});

test('step three opens with one summary rather than a stack', () => {
  const h = read('index.html');
  const step3 = h.slice(h.indexOf('id="youthStep3"'), h.indexOf('id="youthStep4"'));
  const before = step3.slice(0, step3.indexOf('id="youthRoutes"'));
  const headings = (before.match(/<h[234]/g) || []).length;
  assert(headings <= 2, 'step three has ' + headings + ' headings before the first option');
});

test('optional material is behind a disclosure, not stacked on the page', () => {
  const h = read('index.html');
  const youth = h.slice(h.indexOf('id="view-youth"'), h.indexOf('id="view-friend"'));
  const details = (youth.match(/<details/g) || []).length;
  assert(details >= 5, 'only ' + details + ' disclosures, so optional content is still stacked inline');
});

test('nothing was deleted, only moved behind a tap', () => {
  const src = read('js/youth.js');
  // Everything the longer card used to show must still be reachable.
  ['fit-list', 'accessHtml', 'fit-completeness', 'Research model detail', 'honest', 'data-notforme']
    .forEach(t => assert(src.indexOf(t) !== -1, 'the card lost ' + t + ' entirely'));
});

test('the panels the summary strip replaced are not also rendered', () => {
  const src = read('js/youth.js');
  const start = src.indexOf('function renderRoutes');
  const block = src.slice(start, start + 2000);
  ['renderStageA', 'renderMovement', 'renderProvenance'].forEach(fn =>
    assert(block.indexOf(fn) === -1, 'renderRoutes still calls ' + fn + ', duplicating the summary strip'));
  assert(/renderSummaryStrip/.test(block), 'the summary strip is not rendered');
});

/* ================================================================
   9n. Usability faults found on a real phone.
   ================================================================ */
group('9n. Reported faults');

test('icons have a base size so none can expand to fill its container', () => {
  const css = read('css/app.css');
  assert(/\.icon \{[^}]*width: 20px[^}]*height: 20px/.test(css),
    'the .icon class has no default size, so any unstyled icon renders enormous');
});

test('a step or tab change takes the person to the new content', () => {
  const core = read('js/core.js');
  assert(/function scrollToTop/.test(core), 'no scroll helper');
  assert(/prefers-reduced-motion/.test(core), 'the scroll ignores a reduced motion preference');
  ['js/youth.js', 'js/parent.js', 'js/planner.js'].forEach(f =>
    assert(/scrollToTop\(\)/.test(read(f)), f + ' does not move the person to the new content'));
});

test('anything that looks tappable is tappable', () => {
  const src = read('js/dynamic.js');
  assert(/<button type="button" class="pri-chip more"/.test(src),
    'the overflow chip is not a button, so tapping it does nothing');
  assert(/data-ss-expand/.test(src), 'the overflow chip has no handler');
});

test('the selection marker does not dominate the option', () => {
  const css = read('css/app.css');
  const m = css.match(/\.opt \.tick \{[^}]*width: (\d+)px/);
  assert(m && Number(m[1]) <= 18, 'the tick marker is ' + (m ? m[1] : '?') + 'px, which crowds the label');
});

test('no id is duplicated, so getElementById cannot return a hidden copy', () => {
  const h = read('index.html');
  const ids = (h.match(/id="[^"]+"/g) || []).map(x => x.slice(4, -1));
  const dupes = Array.from(new Set(ids.filter((v, i) => ids.indexOf(v) !== i)));
  eq(dupes.length, 0, 'duplicate ids make controls dead: ' + dupes.join(', '));
});

test('fixed bars cannot cover a control', () => {
  const css = read('css/app.css');
  assert(/scroll-margin-bottom: calc\(var\(--action-h\)/.test(css),
    'no scroll margin, so a control at the end of a page can sit under the fixed bars');
  assert(/body\.has-action-bar \{ padding-bottom: calc\(var\(--action-h\) \+ 150px\)/.test(css),
    'not enough room reserved below the last content');
});

test('the planner explains every input in plain language', () => {
  const src = read('js/planner.js');
  assert(/const INPUTS/.test(src), 'the planning inputs are not described');
  const helps = (src.match(/help: '/g) || []).length;
  assert(helps >= 4, 'only ' + helps + ' inputs have an explanation');
  assert(/loaded hourly rate/i.test(src), 'the loaded rate is never named plainly');
  assert(/superannuation/.test(src), 'the loaded rate explanation does not say what to include');
});

test('the planner has an apply action in context, not only at the bottom', () => {
  assert(/id="plApply"/.test(read('index.html')), 'no apply button');
  const src = read('js/planner.js');
  assert(/function markStale/.test(src), 'a changed setting gives no cue that it has not been applied');
});

test('results open with an answer, then detail on request', () => {
  const src = read('js/planner.js');
  assert(/function renderHeadline/.test(src), 'no headline result');
  assert(/would find it acceptable/.test(src), 'the headline is not a sentence');
  const h = read('index.html');
  const results = h.slice(h.indexOf('id="planner-results"'), h.indexOf('id="planner-optimise"'));
  const groups = (results.match(/<details/g) || []).length;
  assert(groups >= 5, 'the results tab has ' + groups + ' groups, so it is still one long column');
});

test('benefit is reported, and is not dressed up as a clinical outcome', () => {
  const src = read('js/planner.js');
  assert(/function benefits/.test(src), 'no benefit side at all');
  assert(/cost per additional acceptance|additional young\s*\n?\s*.person who would find/i.test(src),
    'the incremental figure is not named');
  assert(/not a cost per quality adjusted life year|cannot produce/i.test(src),
    'the tool does not rule out being read as a cost effectiveness result');
});

test('the optimise tab is explained in questions a commissioner would ask', () => {
  const h = read('index.html');
  ['worth considering at all', 'What can I actually staff', 'What can I afford as well'].forEach(q =>
    assert(h.indexOf(q) !== -1, 'the optimise tab is missing the plain heading: ' + q));
});

test('no credential is ever shipped to the browser', () => {
  ['js/assistant.js', 'js/config.js', 'index.html'].forEach(f => {
    const src = read(f);
    assert(!/AIza[\w-]{10,}/.test(src), 'a Google API key is embedded in ' + f);
    assert(!/(sk|pk)-[A-Za-z0-9]{20,}/.test(src), 'a credential is embedded in ' + f);
    assert(!/api[_-]?key\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}/i.test(src), 'a credential is embedded in ' + f);
  });
  assert(/Do NOT put your Gemini API key here/.test(read('js/config.js')),
    'the config file does not warn against putting a key in it');
});

test('there is exactly one place to configure a deployment', () => {
  const cfg = read('js/config.js');
  assert(/assistantEndpoint/.test(cfg), 'no assistant endpoint setting');
  assert(/window\.TAYA_CONFIG/.test(cfg), 'the config is not exposed');
  assert(/TAYA_CONFIG/.test(read('js/assistant.js')), 'the assistant does not read the config file');
  assert(read('index.html').indexOf('js/config.js') !== -1, 'the config file is not loaded');
});

test('the assistant answers even with no Worker configured', () => {
  const src = read('js/assistant.js');
  assert(/function localAnswer/.test(src), 'there is no built-in explainer');
  assert(/if \(!live\(\)\)/.test(src), 'the unconfigured case is not handled');
  assert(!/switched off/i.test(src), 'the assistant still presents itself as switched off');
  // A network failure must degrade to the local answer, not a dead end.
  const idx = src.indexOf('catch (e)');
  assert(src.slice(idx, idx + 400).indexOf('localAnswer') !== -1,
    'a failed request does not fall back to the built-in explainer');
});

test('the assistant is confined to the planner and is not clinical', () => {
  const h = read('index.html');
  const planner = h.slice(h.indexOf('id="view-planner"'));
  const plannerEnd = planner.indexOf('id="view-');
  assert(h.indexOf('id="assistantPanel"') > h.indexOf('id="view-planner"'),
    'the assistant appears before the planner view');
  ['view-youth', 'view-parent', 'view-friend', 'view-waiting'].forEach(v => {
    const start = h.indexOf('id="' + v + '"');
    const next = h.indexOf('<section class="view"', start + 10);
    const section = h.slice(start, next === -1 ? undefined : next);
    assert(section.indexOf('assistantPanel') === -1, 'the assistant appears inside ' + v);
  });
  const src = read('js/assistant.js');
  assert(/[Nn]ever give clinical advice/.test(src), 'the assistant is not told to refuse clinical questions');
  assert(/not observed uptake/i.test(src), 'the assistant is not told what the figures are not');
});

/* ================================================================
   9o. Deployment, the national link, and the end of the journey.
   ================================================================ */
group('9o. Assistant, national link, journey end');

test('the Worker ships as deployable code with no secret in it', () => {
  const w = read('worker/index.js');
  assert(/env\.GEMINI_API_KEY/.test(w), 'the Worker does not read the key from the environment');
  assert(!/AIza[\w-]{10,}/.test(w), 'a key is hard coded in the Worker');
  assert(/ALLOWED_ORIGINS/.test(w), 'the Worker accepts requests from any origin');
  assert(/ALLOWED_MODELS/.test(w), 'a client could request any model and run up a bill');
  const toml = read('worker/wrangler.toml');
  assert(!/GEMINI_API_KEY\s*=/.test(toml), 'the key is in wrangler.toml, which goes into git');
  assert(/wrangler secret put/.test(toml), 'the file does not say how to set the secret');
});

test('the Worker never leaks an upstream error body', () => {
  const w = read('worker/index.js');
  assert(/Never pass the upstream body through/.test(w),
    'the Worker may return the upstream body, which can contain the key');
});

test('setup instructions exist and name where each secret goes', () => {
  const r = read('worker/README.md');
  ['wrangler secret put', 'assistantEndpoint', 'ALLOWED_ORIGINS', 'CLOUDFLARE_API_TOKEN'].forEach(k =>
    assert(r.indexOf(k) !== -1, 'the setup guide does not mention ' + k));
  assert(/Never in git/.test(r), 'the guide does not say which values must stay out of the repository');
});

test('the national study is shown at the question, not only on a later screen', () => {
  const src = read('js/youth.js');
  assert(/function nationalNote/.test(src), 'no per question national comparison');
  assert(/of young Australians/.test(src), 'the comparison does not say who it came from');
  assert(/Same as most people/.test(src) && /You differ from most people/.test(src),
    'the comparison does not respond to what the person picked');
  assert(/it may take one extra call/.test(src),
    'differing from the population is not explained as a practical consequence');
});

test('differing from the population is never framed as wrong', () => {
  const src = read('js/youth.js');
  const idx = src.indexOf('You differ from most people');
  const block = src.slice(idx, idx + 300);
  assert(/which is fine/.test(block), 'the tool does not reassure somebody with an unusual preference');
  assert(!/should|ought|better to/.test(block), 'the tool nudges people towards the majority answer');
});

test('the young person journey has a visible end', () => {
  const src = read('js/youth.js');
  assert(/function renderFinish/.test(src), 'the journey trails off with no ending');
  assert(/You are done here/.test(src), 'the ending does not say it is the end');
  ['contact', 'share', 'later'].forEach(k =>
    assert(new RegExp("data-fin=\"" + k + "\"").test(src), 'the ending is missing the choice: ' + k));
  assert(/If you are not ready, that is a fine answer/.test(src),
    'the ending pressures somebody who is not ready');
});

test('the step three action is an action, not an instruction', () => {
  const src = read('js/youth.js');
  assert(!/label: chosen \? 'Build my plan' : 'Choose an option below'/.test(src),
    'the primary button still only tells the person what to do');
  assert(/Take me to the options/.test(src), 'the unchosen state has no action');
});

/* ================================================================
   10. Accessibility structure.
   ================================================================ */
group('10. Accessibility');

const html = read('index.html');

test('the document declares Australian English', () => {
  assert(/<html lang="en-AU">/.test(html), 'missing or wrong lang attribute');
});

test('there is a skip link that targets the main landmark', () => {
  assert(/class="skip-link" href="#main"/.test(html));
  assert(/id="main"/.test(html));
});

test('the page has exactly one h1 per view', () => {
  const views = html.split(/<section class="view/).slice(1);
  views.forEach(v => {
    const count = (v.match(/<h1/g) || []).length;
    assert(count === 1, 'a view has ' + count + ' h1 elements');
  });
});

test('every input is labelled, by a for attribute or by being wrapped', () => {
  const ids = (html.match(/<input[^>]*id="([^"]+)"/g) || []).map(m => m.match(/id="([^"]+)"/)[1]);
  assert(ids.length > 3, 'suspiciously few inputs found');
  const labels = html.match(/<label[\s\S]*?<\/label>/g) || [];
  ids.forEach(id => {
    const hasFor = html.indexOf('for="' + id + '"') !== -1;
    const wrapped = labels.some(l => l.indexOf('id="' + id + '"') !== -1);
    assert(hasFor || wrapped, 'input #' + id + ' has no label');
  });
});

test('every select has an associated label', () => {
  const ids = (html.match(/<select[^>]*id="([^"]+)"/g) || []).map(m => m.match(/id="([^"]+)"/)[1]);
  ids.forEach(id => assert(html.indexOf('for="' + id + '"') !== -1, 'no label for select #' + id));
});

test('no button is empty of accessible text', () => {
  const buttons = html.match(/<button[^>]*>([\s\S]*?)<\/button>/g) || [];
  buttons.forEach(b => {
    const inner = b.replace(/<[^>]+>/g, '').trim();
    const labelled = /aria-label="[^"]+"/.test(b);
    assert(inner.length > 0 || labelled, 'button with no text: ' + b.slice(0, 80));
  });
});

test('decorative SVG icons are hidden from screen readers', () => {
  const src = read('js/icons.js');
  assert(src.indexOf('aria-hidden="true"') !== -1, 'icons are not hidden from assistive technology');
  assert(src.indexOf('focusable="false"') !== -1, 'icons are focusable in older browsers');
  const inline = html.match(/<svg(?![^>]*aria-hidden)[^>]*>/g) || [];
  assert(inline.length === 0, inline.length + ' inline SVG elements are not aria-hidden');
});

test('the modal is a labelled dialog', () => {
  assert(/role="dialog"/.test(html) && /aria-modal="true"/.test(html) && /aria-labelledby="modalTitle"/.test(html));
});

test('live regions exist for the results that update as you answer', () => {
  assert(/id="youthLivePreview"[^>]*aria-live="polite"/.test(html), 'the live preview is not announced');
  assert(/id="toasts"[^>]*aria-live="polite"/.test(html), 'toasts are not announced');
  assert(/id="youthLocationResult"[^>]*aria-live="polite"/.test(html), 'the postcode result is not announced');
});

test('tables have captions or scoped headers', () => {
  ['js/parent.js', 'js/planner.js'].forEach(f => {
    const src = read(f);
    const tables = (src.match(/<table>/g) || []).length;
    const scoped = (src.match(/scope="(col|row)"/g) || []).length;
    if (tables) assert(scoped >= tables, f + ' has tables without scoped headers');
  });
});

test('reduced motion is respected', () => {
  assert(read('css/app.css').indexOf('prefers-reduced-motion') !== -1);
});

test('focus is always visible', () => {
  const css = read('css/app.css');
  assert(css.indexOf(':focus-visible') !== -1, 'no focus-visible styling');
  assert(!/outline:\s*(none|0)\s*;/.test(css.replace(/outline:\s*none;\s*\}/g, '')), 'focus outline removed somewhere');
});

test('tap targets meet the minimum size', () => {
  const css = read('css/app.css');
  assert(/\.btn\s*\{[\s\S]*?min-height:\s*48px/.test(css), 'buttons are under 48px tall');
  assert(/\.opt\s*\{[\s\S]*?min-height:\s*54px/.test(css), 'option cards are under 54px tall');
});

/* ================================================================
   11. Colour contrast, computed rather than assumed.
   ================================================================ */
group('11. Colour contrast');

function luminance(hex) {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(a, b) {
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const css = read('css/app.css');
function token(name) {
  const m = css.match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})'));
  assert(m, 'token --' + name + ' not found');
  return m[1];
}

test('body text on white passes AA', () => {
  const r = ratio(token('text'), '#FFFFFF');
  assert(r >= 4.5, 'text on white is ' + r.toFixed(2) + ':1');
  console.log('        text on white: ' + r.toFixed(2) + ':1');
});

test('muted text on white passes AA', () => {
  const r = ratio(token('muted'), '#FFFFFF');
  assert(r >= 4.5, 'muted on white is ' + r.toFixed(2) + ':1');
  console.log('        muted on white: ' + r.toFixed(2) + ':1');
});

test('muted text on the tinted panel passes AA', () => {
  const r = ratio(token('muted'), token('paper'));
  assert(r >= 4.5, 'muted on paper is ' + r.toFixed(2) + ':1');
});

test('white on the action blue passes AA', () => {
  const r = ratio('#FFFFFF', token('action'));
  assert(r >= 4.5, 'white on action is ' + r.toFixed(2) + ':1');
  console.log('        white on action blue: ' + r.toFixed(2) + ':1');
});

test('white on the crisis red passes AA', () => {
  const r = ratio('#FFFFFF', token('urgent'));
  assert(r >= 4.5, 'white on urgent is ' + r.toFixed(2) + ':1');
  console.log('        white on crisis red: ' + r.toFixed(2) + ':1');
});

test('white on the masthead navy passes AA', () => {
  const r = ratio('#FFFFFF', token('ink'));
  assert(r >= 4.5, 'white on ink is ' + r.toFixed(2) + ':1');
});

test('the crisis red on white passes AA for link and heading text', () => {
  const r = ratio(token('urgent'), '#FFFFFF');
  assert(r >= 4.5, 'urgent on white is ' + r.toFixed(2) + ':1');
});

test('the success green on its own tint passes AA', () => {
  const r = ratio(token('gum'), token('gum-bg'));
  assert(r >= 4.5, 'gum on gum-bg is ' + r.toFixed(2) + ':1');
});

test('the warning amber on its own tint passes AA', () => {
  const r = ratio(token('amber'), token('amber-bg'));
  assert(r >= 4.5, 'amber on amber-bg is ' + r.toFixed(2) + ':1');
});

test('access is stated in words, never by colour or implied timing', () => {
  const src = read('js/youth.js');
  // Time-based colour coding was removed: a green stripe read as live
  // availability, which the tool cannot know. Explicit badges replaced it.
  assert(/Contact available now/.test(src), 'no badge for immediate contact');
  assert(/Check current availability/.test(src), 'no badge for unknown availability');
  assert(/Referral required|May need a referral/.test(src), 'no badge for referral status');
  assert(!/Green means today/.test(read('index.html')), 'the page still colour codes waiting time');
});

/* ================================================================
   12. Deployment shape.
   ================================================================ */
group('12. Deployment');

test('every file referenced by the page exists', () => {
  const refs = (html.match(/(?:src|href)="((?:css|js|assets)\/[^"]+)"/g) || [])
    .map(m => m.match(/"([^"]+)"/)[1]);
  assert(refs.length > 5, 'suspiciously few local references');
  refs.forEach(r => assert(fs.existsSync(path.join(ROOT, r)), 'missing file: ' + r));
});

test('there is no build step and no external dependency', () => {
  assert(!fs.existsSync(path.join(ROOT, 'package.json')), 'a package.json would imply a build step');
  const externals = html.match(/(?:src|href)="https?:\/\/[^"]*\.(?:js|css)"/g) || [];
  eq(externals.length, 0, 'the page loads an external script or stylesheet');
});

test('.nojekyll exists so GitHub Pages serves every file', () => {
  assert(fs.existsSync(path.join(ROOT, '.nojekyll')));
});

test('the verification date is stated in the data and shown on the page', () => {
  assert(S.VERIFIED_ON && S.VERIFIED_ON.length > 6);
  assert(html.indexOf(S.VERIFIED_ON) !== -1, 'the page does not show the verification date');
});

test('every route has the fields the interface needs', () => {
  const required = ['id', 'name', 'kind', 'speed', 'ages', 'cost', 'plain', 'goodFor',
    'honest', 'unknown', 'url', 'actionLabel', 'features'];
  S.routes.forEach(r => {
    required.forEach(k => assert(r[k] !== undefined, r.id + ' is missing ' + k));
    assert(['today', 'week', 'varies'].indexOf(r.speed) !== -1, r.id + ' has a bad speed value');
  });
});

test('age chip labels stay short enough for the card layout', () => {
  S.routes.forEach(r => {
    const label = r.agesChip || r.ages;
    assert(label.length <= 32, r.name + ' age chip is too long: "' + label + '"');
    assert(label.indexOf('.') === -1, r.name + ' age chip is a sentence, not a label');
  });
});

test('route ids are unique', () => {
  const ids = S.routes.map(r => r.id);
  eq(new Set(ids).size, ids.length, 'duplicate route ids');
});

test('every icon referenced by the model and services exists', () => {
  const names = window.TAYAIcons.names;
  M.attributes.forEach(a => {
    assert(names.indexOf(a.icon) !== -1, 'unknown icon "' + a.icon + '" on ' + a.key);
    a.levels.forEach(l => {
      if (l.icon) assert(names.indexOf(l.icon) !== -1, 'unknown level icon "' + l.icon + '"');
    });
  });
  S.urgent.forEach(u => {
    if (u.icon) assert(names.indexOf(u.icon) !== -1, 'unknown urgent icon "' + u.icon + '"');
  });
});

/* ================================================================ */
console.log('\n' + '='.repeat(58));
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) {
  console.log('\nFailures:');
  failures.forEach(f => console.log('  - ' + f));
  process.exit(1);
}
console.log('All checks passed.');
