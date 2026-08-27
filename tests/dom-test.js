/* Optional browser-environment test. Needs jsdom:
     npm install jsdom
     node tests/dom-test.js
   The main suite, tests/test.js, has no dependencies and is the one that
   must pass before deployment. */

const fs = require('fs');
const path = require('path');
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; }
catch (e) {
  console.log('jsdom is not installed. Run: npm install jsdom');
  console.log('The main suite (node tests/test.js) does not need it.');
  process.exit(0);
}
const ROOT = path.join(__dirname, '..');

const errors = [];
const dom = new JSDOM(fs.readFileSync(path.join(ROOT,'index.html'),'utf8'), {
  runScripts: 'dangerously',
  resources: 'usable',
  url: 'file://' + ROOT + '/index.html?selftest=1',
  pretendToBeVisual: true,
  beforeParse(w) {
    w.scrollTo = () => {};
    w.print = () => {};
    w.Element.prototype.scrollIntoView = () => {};
    w.addEventListener('error', e => errors.push('window error: ' + e.message));
  }
});
const vc = dom.virtualConsole || null;

setTimeout(() => {
  const d = dom.window.document;
  const out = [];
  const check = (n, cond, extra) => out.push([n, !!cond, extra]);

  check('self test flag', d.body.dataset.selftest === 'PASS', d.body.dataset.selftest);
  const st = d.getElementById('selftest');
  if (st) console.log('\n--- in-browser self test ---\n' + st.textContent + '\n');

  check('youth questions rendered', d.querySelectorAll('#youthQuestions .question').length === 6,
        d.querySelectorAll('#youthQuestions .question').length + ' questions');
  check('extra questions rendered', d.querySelectorAll('#youthExtraQuestions .question').length === 3);
  check('option buttons rendered', d.querySelectorAll('#youthQuestions .opt').length >= 20,
        d.querySelectorAll('#youthQuestions .opt').length + ' options');
  check('routes rendered', d.querySelectorAll('#youthRoutes .route').length === 8,
        d.querySelectorAll('#youthRoutes .route').length + ' routes');
  check('parent questions rendered', d.querySelectorAll('#parentQuestions .question').length === 9);
  check('parent routes rendered', d.querySelectorAll('#parentRoutes .route').length === 8);
  check('planner config rendered', d.querySelectorAll('#plannerConfig select').length === 9);
  check('planner stats rendered', d.querySelectorAll('#plannerStats .stat').length === 8);
  check('evidence rendered', d.querySelectorAll('#homeEvidence .card').length === 6);
  check('references rendered', d.querySelectorAll('#referenceList li').length === 20);
  check('lookup rendered', d.querySelectorAll('#youthLookup .lookup-item').length === 5,
        d.querySelectorAll('#youthLookup .lookup-item').length + ' lookups');
  check('build stamp filled', (d.getElementById('buildStamp').textContent||'').length > 5);

  // Interaction: tap an option and confirm the live preview updates and list reorders
  const before = Array.from(d.querySelectorAll('#youthRoutes .route h3')).map(h=>h.textContent);
  const chatOpt = Array.from(d.querySelectorAll('#youthQuestions .opt'))
    .find(b => b.dataset.value === 'Chat or messaging');
  check('chat option exists', !!chatOpt);
  if (chatOpt) {
    chatOpt.dispatchEvent(new dom.window.MouseEvent('click', {bubbles:true}));
    check('option became pressed', chatOpt.getAttribute('aria-pressed') === 'true');
    check('live preview updated', /Best fit so far/.test(d.getElementById('youthLivePreview').textContent));
  }

  // Postcode entry
  const pc = d.getElementById('youthPostcode');
  pc.value = '2300';
  pc.dispatchEvent(new dom.window.Event('input', {bubbles:true}));
  check('postcode resolved to NSW', /New South Wales/.test(d.getElementById('youthLocationResult').textContent),
        d.getElementById('youthLocationResult').textContent.slice(0,60));
  check('state line shown', /1800 011 511/.test(d.getElementById('youthLocationResult').textContent));

  // Go to options, list should now be personalised
  dom.window.TAYAYouth.setStep(3);
  check('options list personalised', /Best fit for you/.test(d.getElementById('youthRoutes').textContent));
  const top = d.querySelector('#youthRoutes .route h3').textContent;
  check('chat-capable service ranks first', ['Kids Helpline','eheadspace','BRAVE Self-Help','ReachOut'].includes(top), top);

  // Choose a route and build the plan
  const choose = d.querySelector('#youthRoutes [data-choose]');
  choose.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true}));
  const plan = d.getElementById('youthPlan').textContent;
  check('plan built', plan.length > 400, plan.length + ' chars');
  check('plan tells one person', /Tell one person/.test(plan));
  check('plan has a script', /If you do not know what to say/.test(plan));
  check('plan has crisis fallback', /1800 55 1800/.test(plan));

  // Help modal
  d.querySelector('[data-help]').dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true}));
  const modal = d.getElementById('modalBody').textContent;
  check('help modal opens', d.getElementById('modalBackdrop').hidden === false);
  check('help modal has 000', /000/.test(modal));
  check('help modal has state line after postcode', /1800 011 511/.test(modal));
  check('help modal has Kids Helpline', /1800 55 1800/.test(modal));

  // Planner
  dom.window.TAYA.go('planner');
  check('planner report generated', (d.getElementById('plannerReport').textContent||'').length > 300);
  check('planner keeps youth and parent separate', /reported on its own/.test(d.getElementById('plannerStats').textContent));

  const failed = out.filter(o => !o[1]);
  console.log('--- DOM checks ---');
  out.forEach(o => console.log((o[1]?'  pass  ':'  FAIL  ') + o[0] + (o[2]?'  ['+o[2]+']':'')));
  if (errors.length) { console.log('\nJS ERRORS:'); errors.forEach(e=>console.log('  '+e)); }
  console.log('\n' + (out.length-failed.length) + ' passed, ' + failed.length + ' failed');
  process.exit(failed.length || errors.length ? 1 : 0);
}, 1200);
