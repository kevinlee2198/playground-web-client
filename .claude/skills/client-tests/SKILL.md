---
name: client-tests
description: Use when you write, change, review or debug a test of the web client, either a Vitest unit test in `__tests__/` or a Playwright browser spec in `tests/`. Also when a test is red only now and then, a spec is red in only one browser, or one ends with "No answer for …" or "Unused answer for …".
---

# Tests of the web client

Test a behaviour once, at the lowest level that can see it. Ask what it takes to see it. A value, a text, a call or a state needs no browser: write a unit test. Layout, styles, where Tab goes, or the server and the page together need one: write a browser spec. Who may see or do something may be tested in both.

Before you write a mock or a stub, look for one in `__tests__/helpers/` or `tests/fixtures/`. Extend it rather than write a second one.

## Unit tests

They run in Vitest with jsdom and `@testing-library/react`.

1. **Use the packages that are there.** A new one would be a second way to do the same thing. Events come from `fireEvent`; `@testing-library/user-event` is not installed.
2. **`fireEvent` sends one event, and nothing a browser would do because of it.** Tab moves no focus and Enter presses no button. An option of a `Select` ignores a `click` without a `pointerDown` before it. Ask who does the work: if it is the browser and not the code, write a browser spec.
3. **The device is in New York.** A `Date` has that time zone in every unit test, on every machine. What next-intl prints follows the zone of its provider instead.

## Browser specs

A spec runs the real app in a real browser and replaces only the backend.

1. **Answer a request by its document.** `next.onFetch(answer(SomeDocument, (variables) => ({ data })))` from `graphql-mock.ts` lets the compiler check the answer. For a backend that fails, return a `Response` instead of `{ data }`. A spec never reads a GraphQL request's body or address itself: nothing would check that. `answerGraphQL` is only for the old operations that have no document.
2. **Every typed request counts.** A test fails at its end if one had no answer, or if an answer threw or was never used. Only the header's `CurrentUser` has a default answer. The newest answer for an operation wins, so an older one can be left unused. `{ optional: true }` is for a request that may rightly not happen, not for one that sometimes comes too late.
3. **End on the result of the last request.** What comes after the end is not checked, and a request that was sent is not yet a result. Ask: what can the page show only once the answer has arrived? Wait for that. If it shows nothing, wait for the response itself.
4. **Know what `next.onFetch` does not see.** It gets what the app's server fetches and what the browser fetches from another origin. Images, and requests from the browser to the app itself, go through `page.route`. Live events come over a WebSocket: use `serveLiveEvents` (`live-events.ts`).
5. **Unclear why it is red?** Open the page with the `playwright` plugin's browser tools and look at the snapshot, the console and the network, rather than running it again with other assertions.

## Where the browsers differ

- **Tab after the mouse:** WebKit starts the next Tab from the last mouse press, and `click({ trial: true })` presses too; Firefox does so after a real click. Test the keyboard before the mouse, or focus another element in between.
- **Wheel:** `mouse.wheel` returns before the box has scrolled. Wait for what the scroll changes.
- **End of a scroll box:** Firefox can rest at a fractional `scrollTop`. "At the end" means less than 1px away, not exactly 0.
- **Text without keys:** in WebKit `fill()` sends no key events, and an answer that arrives with it can undo the text of a controlled box. Type with `pressSequentially` where the page is still reading.
- **Broken image:** each browser gives it a size of its own. Serve a file before you check that an image is visible or how large it is.
