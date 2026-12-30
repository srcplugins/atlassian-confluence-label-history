// Inputs for the shared needs-consent contract (tests/consent.test.mjs): what reaches each host
// request. History reads the page as the viewer, then whether they may edit it; a page the list
// read leaves out is read once more to tell a draft from a refusal. Restore reads the page, its
// labels, then adds the removed label.
const pageId = '1001';
const page = { results: [{ id: pageId, title: 'Runbook', status: 'current' }], _links: {} };
const absent = { results: [], _links: {} };
const removed = {
  entityName: 'label-change',
  key: `${pageId}:7:removed:2026-11-01T00:00:00.000Z`,
  value: {
    pageId,
    labelId: '7',
    labelName: 'runbook',
    action: 'removed',
    at: '2026-11-01T00:00:00.000Z',
    actor: 'account-1',
  },
};

export const context = { accountId: 'consent-user' };
export const resolvers = {
  history: [
    { payload: { pageId }, answers: [{ body: page }] },
    { payload: { pageId }, answers: [{ body: absent }] },
  ],
  restore: {
    payload: { pageId, label: 'runbook' },
    storage: [removed],
    answers: [{ body: page }, { body: { results: [], _links: {} } }],
  },
};
const rovoContext = { principal: { accountId: 'consent-user' } };
export const functions = {
  rovoChanges: [
    { args: [{ pageId }, rovoContext], answers: [{ body: page }] },
    { args: [{ pageId }, rovoContext], answers: [{ body: absent }] },
  ],
};
export const exempt = {
  labelEvent: 'label event trigger: records the change in app storage only',
  pageDeleted: 'page deleted trigger: removes the history from app storage only',
  privacyReport: 'scheduled personal data report: app storage and the privacy API, as the app',
};
