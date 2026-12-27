---
name: integration-tests
description: Use when you write, change, review or debug a Playwright browser spec (`tests/**/*.spec.ts`), including a spec that is red in only one browser or only now and then, or that ends with "No answer for …" or "Unused answer for …". Not for the Vitest unit tests in `__tests__/`.
---

# Browser specs

A spec runs the real app in a real browser and replaces only the backend. Write one for what only the two together can show; what one component or function can show belongs in a unit test.

1. **Look in `tests/fixtures/` first.** Most pages, entries and live events already have an answer there. Extend it rather than write a second one.
2. **Answer a request by its document.** `next.onFetch(answer(SomeDocument, (variables) => ({ data })))` from `graphql-mock.ts` lets the compiler check the answer. For a backend that fails, return a `Response` instead of `{ data }`. A spec never reads a GraphQL request's body or address itself: nothing would check that. `answerGraphQL` is only for the old operations that have no document.
3. **Every typed request counts.** A test fails at its end if one had no answer, or if an answer threw or was never used. Only the header's `CurrentUser` has a default answer. The newest answer for an operation wins, so an older one can be left unused. `{ optional: true }` is for a request that may rightly not happen, not for one that sometimes comes too late.
4. **End on the result of the last request.** What comes after the end is not checked, and a request that was sent is not yet a result. Ask: what can the page show only once the answer has arrived? Wait for that. If it shows nothing, wait for the response itself.
5. **Know what `next.onFetch` does not see.** It gets what the app's server fetches and what the browser fetches from another origin. Images, and requests from the browser to the app itself, go through `page.route`. Live events come over a WebSocket: use `serveLiveEvents` (`live-events.ts`).
6. **Unclear why it is red?** Open the page with the `playwright` plugin's browser tools and look at the snapshot, the console and the network, rather than running it again with other assertions.

## Where the browsers differ

- **Tab after the mouse:** WebKit starts the next Tab from the last mouse press, and `click({ trial: true })` presses too; Firefox does so after a real click. Test the keyboard before the mouse, or focus another element in between.
- **Wheel:** `mouse.wheel` returns before the box has scrolled. Wait for what the scroll changes.
- **End of a scroll box:** Firefox can rest at a fractional `scrollTop`. "At the end" means less than 1px away, not exactly 0.
- **Broken image:** each browser gives it a size of its own. Serve a file before you check that an image is visible or how large it is.
