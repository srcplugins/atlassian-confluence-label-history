// Prepares, once, the page Publish's production smoke opens (tests/hosted/production-smoke.mjs):
// a marked page in the fixture space on the production-smoke site (the owned site the forge-test
// configuration marks `productionSmoke`), created by the API account through a journaled page run
// that is kept rather than cleaned up, since the smoke only reads it. A space homepage shows no
// byline, so the smoke needs a page of its own. Does nothing when the page already exists.
//   LH_SMOKE_PAGE=1 node tests/hosted/prepare-smoke-page.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { FixtureRun, config, markers } from '@srcplugins/atlassian-forge-test-framework/core';
import {
  confluenceCall,
  findSpace,
  journalFile,
  pageAdapter,
  tokenRequest,
} from '@srcplugins/atlassian-forge-test-framework/confluence';
import { app, smokePageName, smokePages } from './production-smoke.mjs';

assert.equal(process.env.LH_SMOKE_PAGE, '1', 'Explicit smoke page preparation required');
const sites = config().sites.filter((site) => site.productionSmoke === true);
assert.equal(sites.length, 1, 'Exactly one production-smoke site must be configured.');
const [{ host }] = sites;
const request = await tokenRequest(host);
try {
  const call = confluenceCall(request, host);
  const space = await findSpace(call, app);
  assert.ok(space, 'Fixture space missing: run forge-test prepare on the production-smoke site.');
  const existing = await smokePages((path) => call(path), space);
  if (existing.length) {
    console.log(`Smoke page already there: ${existing[0].id}.`);
  } else {
    const runId = randomUUID();
    const run = FixtureRun.create({
      app,
      site: host,
      projectId: space.id,
      save: journalFile(runId, host).save,
      adapters: { page: pageAdapter(call, space, runId) },
      runId,
    });
    const marker = markers.runMarker(runId, 1);
    const page = await run.create('page', { marker, title: `${marker} ${smokePageName}` });
    // Kept: the journal stays open with the page, so a later cleanup of this run can remove it.
    run.state.kept = 'production smoke page';
    run.persist();
    console.log(`Smoke page ${page.id} created by run ${runId}.`);
  }
} finally {
  await request.dispose();
}
