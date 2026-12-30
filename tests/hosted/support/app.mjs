// Label History's surfaces in Confluence, driven as a person would, and the app's resolver answers
// observed on the wire. A resolver answer is what the app shows; the journeys still prove every
// Confluence fact with their own independent reads.
import {
  expect,
  confluenceTarget,
  installation,
  pagePath,
} from '@srcplugins/atlassian-forge-test-framework/confluence';

const app = 'label-history';

// The Forge invocation request for one resolver function of this installation, or null.
function invocation(request) {
  try {
    const input = request.postDataJSON()?.variables?.input;
    const t = installation(app);
    if (
      typeof input?.payload?.call?.functionKey !== 'string' ||
      input.payload.context?.environmentId !== t.environmentId ||
      !String(input.extensionId ?? '').includes(t.appId)
    )
      return null;
    return input;
  } catch {
    return null;
  }
}

/**
 * Runs `exercise` and returns the envelope (`{ ok, value }` or `{ ok, error }`) of the first
 * `action` resolver answer it causes, successful or not.
 */
async function answer(page, action, exercise, { timeout = 45_000 } = {}) {
  /** @type {any} The envelope, set by the response predicate. */
  let result;
  const response = page.waitForResponse(
    async (candidate) => {
      if (invocation(candidate.request())?.payload.call.functionKey !== action) return false;
      try {
        const body = (await candidate.json())?.data?.invokeExtension?.response?.body;
        if (typeof body?.ok !== 'boolean') return false;
        result = body;
        return true;
      } catch {
        return false;
      }
    },
    { timeout },
  );
  await Promise.all([response, exercise()]);
  return result;
}

/**
 * Sends the page's next `history` request for `pageId` instead of the page it asked for: the same
 * signed-in call a direct request for that page's history would make. Returns a function that
 * stops rewriting.
 */
export async function redirectHistory(page, pageId) {
  const handler = async (route) => {
    const request = route.request();
    if (invocation(request)?.payload.call.functionKey !== 'history') return route.fallback();
    const data = request.postDataJSON();
    data.variables.input.payload.call.payload = {
      ...data.variables.input.payload.call.payload,
      pageId,
    };
    await route.continue({ postData: JSON.stringify(data) });
  };
  await page.route('**/gateway/api/graphql**', handler);
  return () => page.unroute('**/gateway/api/graphql**', handler);
}

/**
 * The page in Confluence, then its Label History byline item. Resolves with the answer. `editor`
 * opens the page's editor instead, the only place a never-published page shows its byline.
 */
export async function bylineHistory(page, spaceKey, pageId, { editor = false } = {}) {
  const path = editor
    ? `/wiki/spaces/${spaceKey}/pages/edit-v2/${pageId}`
    : pagePath(spaceKey, pageId);
  await page.goto(`${confluenceTarget().site}${path}`, { waitUntil: 'domcontentloaded' });
  // This installation's item only: Confluence shows one per installed environment, and names every
  // one but production's with its environment ("Label History (Development)").
  const name =
    installation(app).environment === 'production'
      ? 'Label History'
      : 'Label History (Development)';
  const item = page.getByRole('button', { name, exact: true });
  return answer(page, 'history', () => item.click({ timeout: 45_000 }));
}

/**
 * In an open byline history, chooses Restore on `label`'s row, then confirms. Resolves with the
 * restore answer.
 */
export async function restoreLabel(page, label) {
  await changeRows(page)
    .filter({ hasText: label })
    .first()
    .getByRole('button', { name: 'Restore' })
    .click();
  const confirm = page.getByRole('button', { name: 'Restore label' });
  return answer(page, 'restore', () => confirm.click());
}

/** The label changes table's body rows. */
export const changeRows = (page) =>
  page.getByRole('table', { name: 'Label changes' }).locator('tbody tr');

/**
 * The open history's widths: the table's, the scroll width and client width of the nearest box
 * around it that scrolls sideways (Confluence's byline popup: 500 px content, overflow-x auto),
 * every body cell whose content is cut, and every label that couldn't break mid-word. A table
 * that fits leaves scrollWidth equal to clientWidth; with fixed column widths that alone holds
 * whatever the cells hold, so `clipped` lists each cell whose content is wider than the cell (a
 * label cut mid-character, a date on one line wider than its column), each element inside a Label
 * or Action cell whose content is wider than its box (a Restore whose text ends in "…" inside a
 * button that shrank to its cell), and each button ending past its cell. Elements 1 px wide or
 * less (visually hidden text) and inline ones (no box) are left out. Inside the other cells
 * Atlaskit ends a long name in "…" on purpose, so only the cell itself is measured there.
 * `unbreakable` lists each label whose text keeps a word whole however long (`overflow-wrap`
 * neither `anywhere` nor `break-word`, and `word-break` neither `break-all` nor `break-word`): the
 * run labels have hyphens to wrap at, but a label can be 255 characters with none.
 */
export async function popupWidths(page) {
  return page.getByRole('table', { name: 'Label changes' }).evaluate((table) => {
    let box = table.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowX)) box = box.parentElement;
    const columns = [...table.querySelectorAll('th')].map((th) => th.textContent);
    const rows = [...table.querySelectorAll('tbody tr')];
    const where = (r, c, cell) => `row ${r + 1} ${columns[c]} "${cell.textContent}"`;
    const whole = new Set(['Label', 'Action']);
    const clipped = rows.flatMap((row, r) =>
      [...row.querySelectorAll('td')].flatMap((cell, c) => {
        const cut = [];
        const inside = whole.has(columns[c]) ? [...cell.querySelectorAll('*')] : [];
        for (const element of [cell, ...inside])
          if (element.clientWidth > 1 && element.scrollWidth > element.clientWidth)
            cut.push(
              `${where(r, c, cell)}: ${element.tagName.toLowerCase()} content ${element.scrollWidth} px in ${element.clientWidth} px`,
            );
        const right = cell.getBoundingClientRect().right;
        for (const button of cell.querySelectorAll('button')) {
          const past = Math.round(button.getBoundingClientRect().right - right);
          if (past > 0) cut.push(`${where(r, c, cell)}: button ends ${past} px past the cell`);
        }
        return cut;
      }),
    );
    const label = columns.indexOf('Label');
    const unbreakable = rows.flatMap((row, r) => {
      const cell = row.querySelectorAll('td')[label];
      if (!cell) return [];
      // The innermost element holding the label's whole text (overflow-wrap is inherited).
      const text =
        [...cell.querySelectorAll('*')]
          .reverse()
          .find((element) => element.textContent === cell.textContent) ?? cell;
      const style = getComputedStyle(text);
      return /anywhere|break-word/.test(style.overflowWrap) ||
        /break-all|break-word/.test(style.wordBreak)
        ? []
        : [
            `${where(r, label, cell)}: overflow-wrap ${style.overflowWrap}, word-break ${style.wordBreak}`,
          ];
    });
    return {
      table: Math.round(table.getBoundingClientRect().width),
      columns: [...table.querySelectorAll('th')].map(
        (th) => `${th.textContent}:${Math.round(th.getBoundingClientRect().width)}`,
      ),
      scrollWidth: box?.scrollWidth ?? 0,
      clientWidth: box?.clientWidth ?? 0,
      clipped,
      unbreakable,
    };
  });
}

/**
 * Waits until the page's byline history passes `check(value)`, reopening it between attempts:
 * Confluence delivers label events a few seconds after the change. Resolves with that history.
 */
export async function historyWhen(page, spaceKey, pageId, check, { timeout = 120_000 } = {}) {
  /** @type {any} The last observed history, set inside the retried check. */
  let history;
  await expect(async () => {
    const result = await bylineHistory(page, spaceKey, pageId);
    if (!result?.ok) throw Error(`Resolver history failed: ${result?.error ?? 'no answer'}`);
    history = result.value;
    check(history);
  }).toPass({ timeout, intervals: [3000, 5000, 10_000] });
  return history;
}
