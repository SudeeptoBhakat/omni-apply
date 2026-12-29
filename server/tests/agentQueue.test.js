
const test = require('node:test');
const assert = require('node:assert/strict');
const { Application } = require('../models/Application');
const router = require('../routes/agent');

test('agent queue selects oldest tailored applications with deterministic ordering', async (t) => {
  const calls = {};

  const expectedQueue = [
    { _id: 'application-1' },
    { _id: 'application-2' },
  ];

  const query = {
    sort(value) {
      calls.sort = value;
      return this;
    },

    select(value) {
      calls.select = value;
      return this;
    },

    limit(value) {
      calls.limit = value;
      return Promise.resolve(expectedQueue);
    },
  };

  t.mock.method(Application, 'find', (filter) => {
    calls.filter = filter;
    return query;
  });

  const route = router.stack.find(
    (layer) =>
      layer.route?.path === '/queue' &&
      layer.route.methods.get
  );

  assert.ok(route, 'Queue route must exist');

  const handler = route.route.stack[0].handle;

  let response;

  await handler(
    {},
    {
      json(data) {
        response = data;
      },
    },
    (error) => {
      throw error;
    }
  );

  assert.deepEqual(calls.filter, {
    status: 'TAILORED',
  });

  assert.deepEqual(calls.sort, {
    createdAt: 1,
    _id: 1,
  });

  assert.equal(calls.select, '_id');
  assert.equal(calls.limit, 10);
  assert.deepEqual(response, expectedQueue);
});
