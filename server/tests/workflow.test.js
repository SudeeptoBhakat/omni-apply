const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('n8n workflow JSON is valid and contains required nodes', () => {
  const raw = fs.readFileSync(
    path.join(__dirname, '..', '..', 'n8n', 'omniapply-agent.json'),
    'utf8'
  );
  const wf = JSON.parse(raw);
  assert.strictEqual(wf.name, 'OmniApply Agent');
  const names = wf.nodes.map((n) => n.name);
  assert.ok(names.includes('Every 6 Hours'));
  assert.ok(names.includes('Get Active Targets'));
  assert.ok(names.includes('Scan Target Page'));
  assert.ok(names.includes('Tailor And Check Facts'));
  assert.ok(names.includes('Wait 30 Seconds'));
  assert.ok(names.includes('Get Autonomous Queue'));
  assert.ok(names.includes('Submit Application'));

  const scanNode = wf.nodes.find((n) => n.name === 'Scan Target Page');
  assert.strictEqual(scanNode.continueOnFail, true);
  const processNode = wf.nodes.find((n) => n.name === 'Tailor And Check Facts');
  assert.strictEqual(processNode.continueOnFail, true);
  const applyNode = wf.nodes.find((n) => n.name === 'Submit Application');
  assert.strictEqual(applyNode.continueOnFail, true);
});
