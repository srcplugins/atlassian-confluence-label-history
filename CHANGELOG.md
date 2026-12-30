# Changelog

User-facing changes in each released version of Label History for Confluence.

## 1.0.1 (unreleased)

- The history table fits the page's **Label History** popup, with every **Restore** button whole and no sideways scrolling: a label too long for its column wraps onto more lines, so it always shows whole.
- Documentation: the README links the Atlassian Marketplace listing and the demo video.
- On a page that hasn't been published yet, **Label History** shows a warning that label history works on published pages only, instead of an error.
- When Confluence is busy, Label History no longer promises a retry within a minute: it says to try again later, or names the wait Confluence gives.
- If Confluence is busy or fails while checking a page it doesn't list for you, Label History shows that failure instead of saying the page isn't available.
- Documentation: the README says a page's history is removed on deletion only while the app is licensed, how long recorded account IDs are kept (an account with thousands of changes can take more than one weekly run to erase), why the space scope is needed, and that the app's logs hold no identifiers.

## 1.0.0

- Review a page's latest 100 label changes, with who made each change and when.
- Restore a removed label from the history, on pages you can edit.
- Ask the read-only **Label History for Confluence** Rovo agent about the latest label changes on a page.
