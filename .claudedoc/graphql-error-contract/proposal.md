# One error framework for the GraphQL API and the web client

**Status: approved on 2026-12-22**, with every recommended choice (D1 to D15) and the order in two tracks, the grid first.

**What has been checked, and what has not.** The proposal was reviewed twice against the code of both repositories. All experiments (S1 to S8) have run as prototype tests on throwaway branches: 99 for the backend, 81 for the client, all green. **This is evidence about prototypes, not about the finished thing.** The identity server and the sockets on the client's side were fakes, and a connection that breaks during a commit was simulated. No real mutation is converted yet, and nothing ran in a browser or against a running web server. Section 6.8 has the results, section 13 what is still not verified.

---

## 1. Summary for the owner

### (a) The order, and when statistics can be entered again

**Today nobody can enter statistics.** The old dialogs are gone and the grid is still read-only. The grid goes first. One piece of this framework stands before the grid's saving: piece 1, which brings the sign-in prompt that saving relies on. It has the time of several grid pieces to land.

| Track | Order |
|---|---|
| **Grid** | B7c, B7d (three small fixes, section 12), B5, **B6**, C3a, B7b with C3b, C4a (after framework piece 1), **C4b: people can enter statistics again**, then C4c, C4d, C5. C3c and B8 fit in beside them |
| **Framework** | Pieces 1 to 15, in whatever time the grid leaves free; **piece 1 before C4a** |

The grid also needed an answer to D11, D12 and D14. It has it. B6 writes the statistics answers once, in their final form. Section 10 has the details.

### (b) What was decided on 2026-12-22

| # | Decision |
|---|---|
| **D1** | Two messages: "Saved. Reload to see it." when we know, "We don't know whether this was saved. Reload to check." when we do not |
| **D2** | After a block, everything that creates distance works; nothing that creates contact does |
| **D3** | A block also stops league and group invitations and direct adding, older invitations, and new group chats. This changes how the app behaves |
| **D4** | The address of a private group or league is its name plus a random ending: `sunday-soccer-k7f3` |
| **D5** | The log says why something was refused, without who or what |
| **D6** | Unexpected errors show a small reference with a copy button |
| **D7** | Inviting by e-mail address is removed completely until e-mail exists. Invite links remain |
| **D8** | The framework goes beside the grid; the two open typed-query pieces wait for piece 5 |
| **D9** | Fixed length and number limits are written once, in the API's schema |
| **D10** | The server's code reports a refusal with a checked exception |
| **D11 to D15** | Typed errors; "not allowed" is typed; a read that finds nothing is empty; shared types; what may be empty as in 3.6 |

Section 11 has the reasons and what was turned down.

### (c) What your standing rules already settle

| Your rule | What follows |
|---|---|
| Someone who may not see a thing cannot tell that it exists | A hidden thing and a missing thing get the same answer, everywhere, addresses included. Deleting something that is gone, or hidden, says "not found", never "done". A blocked person is not told |
| No number, name or address of a person or thing in the log | The user's number leaves every log line, also in scrambled form. Nobody can follow a person through the log any more; help needs a reference or a time |
| People never see text from the server | The server sends types and codes. The app chooses the words |
| Most correct for the long term; no compatibility | No action ever offers two styles. No old field is kept for an older client |
| The grid goes first | The two tracks above |

### (d) What the experiments showed

- **The design holds.** A refusal reaches the answer once, and one setting makes the database undo a half-finished change. No fallback is needed.
- **The server can tell whether something was saved.** When the connection breaks during a save it says "unknown", as it should. This costs one extra step per save, whose price is not measured yet.
- **The compiler's promise has one hole**: some library interfaces hide a refusal from it. A test closes it. The two tests that compare code and schema work and take about a second.
- **The app can renew a refused sign-in by itself**, and repeats the request once. An outage of the sign-in service never signs anyone out.
- **Two renewals at the same moment can sign a person out wrongly**, today too, if the sign-in service lets each renewal key be used only once. Piece 1 fixes this inside one server process, not across several (7.6).
- **Live updates:** a refused sign-in now closes the connection, and one new token brings everything back. "We could not check your sign-in" is kept apart from it.
- **Found on the way:** in chat and notifications, one slow browser tab makes the same person's other tabs lose messages; and a server that accepts and drops a connection at once is called again every second for ever. Piece 3 fixes both.

### Needs the owner again

Nothing. No result contradicts D1 to D15.

### What is wrong today

- **People read text written for programmers**, sometimes with internal numbers in it. This can happen in 44 places.
- **The app misreads "signed out".** An expired sign-in shows "Failed to save".
- **A save that worked can be shown as failed**, so the person saves again.
- **Ordinary mistakes look like crashes**, for example a game that ends before it starts.
- **Forms often cannot mark the wrong field.**
- **For 55 actions, a hidden thing and a missing thing are answered differently.**
- **Live pages can stop being live, or lose events, without a sign.**
- **Nothing keeps the list of errors true.** There are 109 kinds. Some never come; some that come are not listed.

### The framework in ten lines

1. A failure a person can cause with an up-to-date app is part of the action's answer, with a type the compiler knows.
2. A failure nobody can fix in the form (signed out, server trouble, a bug) is a general error from a list of five.
3. A request refused before the API could read it is a plain web error in one standard format.
4. "Not allowed", "not found", "invalid input", "read-only", "changed by someone else" and "too many tries" each have one shape.
5. Hidden equals missing, tested for every action. The leaks that stay open are listed (3.7).
6. Invalid input lists the problems that can be found together, each with its field, a code and the limit.
7. The app says "not saved" only when the server is certain.
8. An unexpected failure says nothing about its cause and carries a reference that finds it in the log.
9. A live page reconnects by itself, reloads what it missed, gives up after ten errors in a row, and says so when it is not live.
10. The Java compiler checks that every refusal is announced; tests close its gaps and compare the result with the schema; the client's compiler refuses a code without a text. Section 8.6 names what only a reviewer can check.

**Cost:** 109 error types become 24. 144 actions change, each one once. 15 pieces, each correct on its own in both repositories.

---

## 2. The rules

### 2.1 Which channel

Ask in this order and stop at the first yes.

| Step | Question | Channel |
|---|---|---|
| 1 | Did it fail before a GraphQL result could exist (token check, wrong content type, server down)? | **HTTP** (problem details) |
| 2 | Is it a **mutation**, and can an up-to-date client, with a valid session, sending a well-formed request to a healthy server, still get it? | **Typed** member of the mutation's union |
| 3 | Is it a **read** of something absent or hidden? | **null**, no error |
| 4 | Anything else, including invalid input to a read | **Top-level** GraphQL error |

"Up-to-date client" means the schema version, not the presence of a check in the form. "Healthy server" excludes lock timeouts, deadlocks and services that are down: the person can only try again, so they are top-level.

Check for reviewers: write the sentence the person should read. If it says more than "sign in again", "try again" or "something went wrong", the failure is typed.

### 2.2 The numbered rules

"Test" is a schema or integration test, "arch" a test on the compiled code, "lint" ESLint, "compiler" Java or TypeScript, "review" means only a person can check it.

| Rule | Text | Enforced by |
|---|---|---|
| **R1** | Every failure uses the channel that 2.1 gives it. | Review for the choice; tests for its effects |
| **R2** | Every mutation returns `<Mutation>Result!`, a union of one success type `<Mutation>Response` and error types. More than one success type only when the outcomes differ in kind, with a reason in the test's list. | Test |
| **R3** | A mutation returns only declared members, and every declared member has code that returns it. | Compiler, test and arch (8.3) |
| **R4** | Every error type implements `Error`, ends in `Error`, and appears only in result unions. | Test |
| **R5** | A new error type is allowed only if it needs a field the others lack, or the client must react differently. Otherwise it is a new enum value. | Test holds the list; the reason is review |
| **R6** | Codes and reasons are enums, never `String`. Every value has a description, except in the two subject enums. | Test |
| **R7** | `message` is one fixed English text per type. It never contains a value. No client selects it. | Compiler (6.2), lint |
| **R8** | Order of checks: signed in; rules on the input alone; may see; may act; rate limit; rules that read data; state. "May see" runs before any lock on the target, and again after it. | Hidden-equals-absent test (8.4) for "may see"; the rest is review |
| **R9** | A read answers null, with no error, for "absent or not visible to you". An error at the requested field means "could not be loaded", or "sign in" when the error is `UNAUTHORIZED`, **whatever stands beside it**. | Test per root field |
| **R10** | Hidden equals absent: the complete answers are equal, apart from the id the caller sent. | Generated test per mutation, read and subscription (8.4) |
| **R11** | Violations that can be found together are returned together, each with a path that exists in the input type. | Test resolves each path against the schema |
| **R12** | Top-level errors carry only `message`, `path`, `locations`, and the extensions `classification`, `reference` and `saved` (4.1). | Masking step; test |
| **R13** | Exception text never leaves the server, in any channel. | Arch, masking test |
| **R14** | No log line, message or extension holds an id read from data, a token, a name or an address. | Marked test data (6.9) for every line a test runs; the rest is review |
| **R15** | Everything outside GraphQL answers with `application/problem+json` and the types in 4.4. | Test |
| **R16** | A limit or a wait is data (`max`, `retryAfterSeconds`), never only text. | Test on the shared types |
| **R17** | A batch is one of two kinds: **independent items**, each in its own transaction with its own outcome; or **one save**, one transaction that is applied or refused as a whole. Never outcomes per item inside one transaction. | Arch (6.6); the choice of kind is review |
| **R18** | A subscription ends with an error, with `complete`, or with a closed connection. It never drops an event and goes on. | Test per publisher |
| **R19** | The client handles every member of a union and every code, and has a branch for one it does not know. | Compiler, lint, unit test |
| **R20** | The client treats a person as signed out only when there is no session, or the sign-in service refused to renew it. An outage, a timeout or a failed read never counts. | Unit test, lint |
| **R21** | Once something has been saved, no failure is shown as "not saved". This holds for a mutation and for each item of a batch. The server says "not saved" only when it knows. | Schema test, integration test, compiler (6.5, 6.6) |
| **R22** | A fixed limit on an input field or argument is written once, as `@limit` in the schema. Limits that cannot be written there stand in the list in 3.3. | Test: every text and list field of a converted operation has a `@limit` or stands on a list with a reason; no constraint annotation beside it. A second limit hidden in a service is review |

### 2.3 Every category, classified

`UNAVAILABLE` below always means: top-level, worth trying again, never repeated automatically for a mutation. Statistics are the exception, because their request id makes repeating safe (6.7).

| Failure | Channel | Answer | What the person sees |
|---|---|---|---|
| **Sign-in** | | | |
| Not signed in, field needs sign-in | Top-level | `UNAUTHORIZED` | Sign-in prompt; the form keeps its content |
| Expired or invalid token | HTTP | 401, `invalid-token` | One silent renewal and retry, then the sign-in prompt |
| The server cannot check the token (sign-in service down) | HTTP | 503, never 401 | "Try again in a moment." Still signed in |
| Sign-in service down or slow while renewing | Client | `unavailable` | The same |
| **Permission and existence** | | | |
| May see it, may not do it | Typed | `NotAllowedError { reason }` | "You can't change this game." |
| Absent or hidden target of a mutation | Typed | `NotFoundError`, the same for both | "This game no longer exists, or you can't see it." |
| Delete by id, already gone or hidden | Typed | `NotFoundError` | The same |
| Unblock, unfollow, remove a follower, when there is none | Typed | Success: the caller owns the relation and has what they asked for | Nothing special |
| Absent or hidden, in a read | Data | null | "Not found" page, with a sign-in link when signed out |
| Blocked people | | Section 2.4 | |
| **Input** | | | |
| Too long, too many, blank, out of range, in a mutation | Typed | `InputViolationsError` | The field is marked, with the limit |
| A rule that needs data: end before start, name taken | Typed | `InputViolationsError` | The field is marked |
| Not a number, unknown enum value, malformed id, `@oneOf` with none or two | Top-level | `BAD_REQUEST` | "Not saved. Something in this was not accepted."; it is a client bug |
| Any invalid input to a **read**, including filters and page size | Top-level | `BAD_REQUEST`. Our client reads the published limits (piece 2) and prevents it | "Something went wrong"; other parts of the page stay |
| Invalid or outdated cursor | Top-level | `BAD_REQUEST` | Loaded pages stay; "Could not load more", which reloads the list from the start |
| A later page fails for another reason | Top-level | As the cause | Loaded pages stay; "Could not load more. Try again." |
| **State and conflict** | | | |
| Caller sent a version and it is old | Typed | `StaleWriteError` | "Someone changed this. Reload to continue." |
| Optimistic lock lost without a version from the caller | Top-level | `UNAVAILABLE` | "Not saved. Try again." |
| Wrong state | Typed | That thing's state type | "This game has already ended." |
| Archived | Typed | `ReadOnlyError { subject }` | "This league is archived." |
| Rate limit in a mutation, or in `resolveUrl` | Typed | `RateLimitedError { retryAfterSeconds }` | Countdown |
| **Infrastructure** | | | |
| Lock timeout, deadlock, database connection lost before the commit | Top-level | `UNAVAILABLE` | "Not saved. Try again." |
| Authorisation service down or slow | Top-level | `UNAVAILABLE` | "Try again in a moment." |
| Storage: timeout, connection failure, 5xx, throttled | Top-level | `UNAVAILABLE` | "Try again in a moment." |
| Storage refuses us (4xx other than "no such file") | Top-level | `INTERNAL_ERROR`: our configuration is wrong, and trying again does not help | "Something went wrong", with the reference |
| The connection breaks during the commit, or something fails after it | Top-level | `INTERNAL_ERROR` or `UNAVAILABLE`, **without** `saved: false` | "We don't know whether this was saved. Reload to check." |
| Saved, but part of the answer failed | Data and error | Success member with null in place of the part | "Saved. Reload to see it." |
| Unexpected bug | Top-level | `INTERNAL_ERROR` with reference | "Something went wrong", with the reference |
| **Files and links** | | | |
| Upload refused before sending | Typed | `InputViolationsError` (type, size) or a state type | The reason, with the limit |
| Browser's upload to storage fails: network or expired address | Client | Ask for a new address and send once more | Then "Upload failed. Try again." |
| Upload checked after sending: missing or wrong content | Typed | `UploadRejectedError { reason }` | The reason |
| Fetching a pasted address fails | Typed | `UrlResolutionError { reason }`: the person can paste another | The reason |
| **Batches of independent items** | | | |
| One item refused | Typed, per item | The item's result union | Listed beside the item; the others are saved |
| One item saved, its details could not be loaded | Typed, per item | The item's success type with its id; the object is null | "Sent." |
| One item certainly not saved, for a temporary cause | Typed, per item | `ItemFailedError(NOT_SAVED_TEMPORARY)` | "Not sent. Try again.", with a button for these items only |
| One item certainly not saved, other cause | Typed, per item | `ItemFailedError(NOT_SAVED)` | "Not sent. Something went wrong.", with the reference |
| One item, outcome unknown | Typed, per item | `ItemFailedError(UNKNOWN)` | "We don't know whether this was sent. Reload to check." No button to repeat it |
| **One save with many rows**: one row refused | Typed | `InputViolationsError`; nothing saved | The rows are marked |
| **Live** | | | |
| Subscriber fell behind | Subscription `error`, or the connection drops | `UNAVAILABLE`, or none | Nothing if it recovers at once; otherwise "not live" |
| Refused, needs sign-in (chat, notifications) | Subscription `error` | `UNAUTHORIZED` | "Sign in to see live updates." |
| Refused, hidden or absent game, signed in or not | Subscription `error` | `FORBIDDEN`, the same for all | "Live updates have stopped.", with a sign-in link when signed out |
| Bad token when the socket opens | Close 4401 | none | One reconnect with a new token, then as above |
| Token could not be checked when the socket opens | Close 1013 | none | Reconnects by itself; "not live" meanwhile. Never a sign-in prompt |
| Token expires on an open socket | Close 4403 | none | Nothing: reconnects with a new token |
| **Background work** | | | |
| Scheduled job, after-save listener, e-mail | Log and counter | Each run has its own reference; one failing item does not stop the run | Nothing |

**A deadlock and a lock timeout are not repeated by the server.** The person presses Save again. Repeating inside the server would hide a locking mistake, and nobody has measured a need.

### 2.4 Between people when one has blocked the other

The rule: **what creates distance always works; what creates contact never does; a person who was blocked is never told.**

**"Today"** says whether the code checks a block now. **"None"** means the row changes how the app behaves (decided, D3). "Differs" means a block is checked, but the answer tells the two sides apart or tells the blocked person.

| Action | I blocked them | They blocked me | Both | Today |
|---|---|---|---|---|
| Block | Success (already so) | **Works** | Success | Differs |
| Unblock | Works | Success: nothing to undo | Works, my block only | As here |
| Unfollow, remove follower | Success: a block already removed the follows | The same | The same | Differs |
| Follow | `NotAllowedError(YOU_BLOCKED_USER)` | `NotFoundError(USER)` | `YOU_BLOCKED_USER` | Differs |
| Invite to a game | `YOU_BLOCKED_USER` | `NotFoundError(USER)` | `YOU_BLOCKED_USER` | Differs |
| **Accept a game, league or group invitation sent before the block** | `InvitationStateError(WITHDRAWN)` | The same | The same | **None** |
| **Invite to a league or group; add someone to one directly; add an organization admin** | `YOU_BLOCKED_USER` | `NotFoundError(USER)` | `YOU_BLOCKED_USER` | **None** |
| Open a conversation | `YOU_BLOCKED_USER` | `MUTUAL_FOLLOW_REQUIRED` | `YOU_BLOCKED_USER` | Differs |
| Write in an existing conversation, add to a group chat | `MUTUAL_FOLLOW_REQUIRED` | The same | The same | As here |
| **Create a group chat with them** | `NOT_ALLOWED` at that person's position; no chat is created | The same | The same | **None**: they are left out without a word, and mutual follows are not asked for |
| Add to a game, log a game with them | `PlayerNotAddableError` | The same | The same | Differs |
| Join a game one of whose organisers is in a block with me | `NotAllowedError(ROLE_REQUIRED)`, as for any game I may not join | The same | The same | Checked |
| Save a statistic for them | `NOT_PART_OF_TARGET` at the row | The same | The same | As here |

How the three new rows work:

- **Older invitations.** Blocking withdraws every open invitation between the two, in the same transaction, as it already deletes open follow requests. Accepting checks once more, for a block that arrives at the same moment. The answer is the one any withdrawn invitation gives, so it reveals nothing. Unblocking does not bring the invitation back.
- **League and group invitations, and direct adding.** The check is between the two people, not between a person and the league: another admin who is in no block with them can still invite them. Invite links are not affected; nobody is invited by name there.
- **Group chats.** Creating one follows the rule that adding to one follows today: everybody must be in a mutual follow with the creator. The position says who, never why.

For the "they blocked me" column to tell nothing, an account that does not exist must get the same answers:

| Action | A missing account answers |
|---|---|
| Follow, invite to a game, league or group, add directly | `NotFoundError(USER)`, as for a hidden block |
| Block | `NotFoundError(USER)`. This does not reveal a block |
| Open a conversation | `MUTUAL_FOLLOW_REQUIRED`. Today a block is checked first, whoever set it, and gets its own answer |
| Create a group chat | `NOT_ALLOWED` at the position. Today a missing account is **not** left out, while a blocked one is, so the two can be told apart |
| Add to a game, log a game | `PlayerNotAddableError`; `NotFoundError(USER)` leaves those unions. Today `logGame` answers "user not found" for a missing account and `PlayerNotAddableError` for a blocked one |
| Save a statistic | `NOT_PART_OF_TARGET`, already so |

An organiser can meet `NOT_PART_OF_TARGET` for a person who is on the roster, because of a block. That is confusing and accepted: the alternative tells them about the block.

---

## 3. The schema

### 3.1 Shape decisions

- **`Error` has one field, `message`.** GraphQL needs at least one, and a developer in a query tool reads it.
- **`AuthorizationError` is removed.** One type, `NotAllowedError`, needs no interface.
- **The new validation type has a new name, `InputViolationsError`.** Today's `InvalidInputError` keeps its shape until the last union that uses it is converted. So no action changes twice.
- **`NotFoundError.ids` repeats only ids the caller sent.** It is empty when the caller named the thing by a token or did not name it, for example the target of an upload being confirmed.
- **One `NotFoundError` has one subject.** If two kinds are missing, the first is reported. Several missing ids of one kind are reported together.
- **`ReadOnlyError.subject` names what the caller asked to change, or an archived parent the caller can see or was told about.** Never a hidden parent: for a game in a hidden archived league the subject is `GAME`.
- **A state type carries the current state or a reason when there is more than one possible.**
- **Error types hold only plain values that are already in memory.** They can never fail to load.
- **The enums grow with the pieces.** Each piece adds the codes and subjects its answers use; a union changes only once.

### 3.2 When a specific type is justified

| It is... | Then |
|---|---|
| wrong input that one field can show | a violation |
| about a thing named by its own id that is absent or hidden | `NotFoundError` |
| about membership inside something the caller sees (player in this game, member of this chat) | a `NOT_PART_OF_TARGET` violation, the same whether the id exists elsewhere or not |
| about who is asking | `NotAllowedError` |
| about the current state, and the client can explain or offer a way out | that thing's state type |
| a relation the caller owns that is already as wanted | success |

### 3.3 Validation

- `path` is a list of strings from the mutation's `input`: `["displayName"]`, `["recipients", "3", "userId"]`. List positions are decimal strings, because GraphQL has no mixed list. An empty path means the input as a whole.
- A rule over two fields has one violation, at the field the person should change. End before start is at `endDate`.
- `min` and `max` hold numeric, length and count limits; `earliest` and `latest` hold calendar dates. Rules about moments (`DateTime`) carry no limit: the person already sees the other value in the form.
- The rejected value is never returned.
- Lengths count Unicode code points on both sides. A JavaScript `length` counts differently for emoji, so the client uses one helper.
- Limits run first and need no data; rules that read data run in a second round. A request can therefore fail twice.

**Fixed limits have one source.**

```graphql
"""A limit checked by the server. Clients read it from this file for their forms."""
directive @limit(
  """Refuse an explicit null. An omitted field stays allowed."""
  notNull: Boolean
  """Refuse a text of only white space."""
  notBlank: Boolean
  minLength: Int, maxLength: Int
  minItems: Int, maxItems: Int
  min: Float, max: Float
) on INPUT_FIELD_DEFINITION | ARGUMENT_DEFINITION

input UpdateUserInput {
  """Null clears it."""
  biography: String @limit(maxLength: 6000)
  displayName: String @limit(notNull: true, notBlank: true, maxLength: 50)
}
```

| The caller sends | What is checked |
|---|---|
| Nothing (field omitted) | Nothing. In a change request it means "leave as it is". A field that must always be there is `!` in the schema |
| `null` | `REQUIRED` if `notNull`, else accepted, and no other limit applies |
| A list | `minItems` and `maxItems` on the list. The other limits on each entry, with its position in the path |
| A nested input, alone or in a list | Its own fields, with their path |

**Who checks it.** A custom directive does nothing by itself, and the backend has none today. One component takes a field's definition and its arguments, which keep the difference between null and omitted (proven, S1), and returns the violations. It is called in two places:

| Where | Answer | Built in |
|---|---|---|
| A wrapper around the fields of `Query` | It **throws**; one resolver turns that into `BAD_REQUEST` | Piece 2, with the limits of today's read inputs and page sizes |
| The wrapper around the fields of `Mutation` (6.3) | `InputViolationsError` | Piece 5, with the first mutations |

The read wrapper must throw and not return an error. For a list with pages, Spring fills a returned error's missing data with an **empty list**, so "refused" would look like "none". This already happens today: every error that an advice class returns for such a list has an empty list beside it. The client therefore looks at the errors first (7.1).

There is no annotation beside the directive that could differ. The path is the schema's own, so no Java name is translated. The client's generator collects the arguments from the same schema copy and writes `limits.generated.ts`, from piece 2 on.

**What this does not cover, and what catches the rest:**

| Limit | Why it is outside | What catches a mistake |
|---|---|---|
| Upload size per kind of file | One field, several limits | The answer carries `max`, so the person sees the true limit, after trying. That the client's own number agrees is review |
| Team size, uses left, anything read from data | Depends on the target | The answer carries `max` |
| Dates relative to today or to a season | Changes every day | The answer carries `earliest` and `latest` |
| Fixed limits that are constants in services today: 200 invitations, 200 statistics rows, 1,000 characters in a logged game, 100 attendance answers, 2,048 characters of an address | They can be expressed, and move to `@limit` with their family; the constant is deleted then | The test of R22 demands a `@limit` or an entry on the list for each text and list field. A constant left beside it is review |
| A Zod schema in the client that types a number instead of importing it | A lint rule can refuse number literals in `.max()` and `.min()` in form schemas; it cannot tell the wrong import | Lint, and review |

So drift is prevented for fixed limits on input fields and arguments, and for nothing else. The client's schema copy can be old; the existing schema check finds that.

The constraints in use today are size, not null, not blank, not empty, positive, decimal minimum and maximum, and one pattern (the request id of `logGame`). All but the pattern fit. The request id becomes an `ID!` that the converter parses; a malformed one is `BAD_REQUEST`.

### 3.4 Target `errors.graphqls`

Enums that belong to a feature stay in that feature's file: `GameStatus`, `UploadRejectionReason`, `UrlResolutionErrorCode`.

```graphql
"""
An expected failure of a mutation. Members of a result union other than the success type implement this.
`message` is a fixed English text for developers. Do not show it to people: choose your own text from
`__typename` and the codes. A result union may gain members, so keep a branch for an unknown type.
"""
interface Error {
  message: String!
}

# Shared

"""The input breaks one or more rules. Nothing was saved."""
type InputViolationsError implements Error {
  message: String!
  """At least one. Every violation that could be found together."""
  violations: [InputViolation!]!
}

type InputViolation {
  """
  Path from the mutation's `input`, for example ["recipients", "3", "userId"]. List positions are zero-based
  decimal strings. Empty when the rule is about the input as a whole.
  """
  path: [String!]!
  code: ViolationCode!
  """Smallest allowed number, length or count."""
  min: Float
  """Largest allowed number, length or count."""
  max: Float
  """First allowed calendar date."""
  earliest: Date
  """Last allowed calendar date."""
  latest: Date
}

enum ViolationCode {
  """Missing, null, blank or empty where a value is needed."""
  REQUIRED
  """Fewer characters than `min`."""
  TOO_SHORT
  """More characters than `max`."""
  TOO_LONG
  """Fewer entries than `min`."""
  TOO_FEW
  """More entries than `max`."""
  TOO_MANY
  """A number outside `min` and `max`."""
  OUT_OF_RANGE
  """A date or time before the first allowed one, or before another value it must follow."""
  TOO_EARLY
  """A date or time after the last allowed one, or in the future where that is not allowed."""
  TOO_LATE
  """A local time that does not exist on that date in that time zone."""
  TIME_NOT_ON_DATE
  """A date on which the series has no occurrence."""
  NOT_AN_OCCURRENCE
  """Not in the expected form, for example an unknown time zone."""
  INVALID_FORMAT
  """A valid value that the target does not accept in its present form."""
  NOT_ALLOWED
  """A kind the app does not support here, for example a file type or a participant type."""
  NOT_SUPPORTED
  """Belongs to another sport than the target."""
  WRONG_SPORT
  """The same entry appears more than once."""
  DUPLICATE
  """Already taken."""
  UNAVAILABLE
  """Names something that is not part of the target. Says nothing about whether it exists elsewhere."""
  NOT_PART_OF_TARGET
  """The caller's own account, where another person is needed."""
  CANNOT_BE_SELF
  """Fixed once set."""
  CANNOT_CHANGE
  """A real account, where a placeholder player is needed."""
  NOT_A_PLACEHOLDER
  """Two changes in this request contradict each other."""
  CONFLICTING_CHANGE
  """An expected value was sent for a field that is not being set."""
  EXPECT_WITHOUT_SET
  """The request id was already used by someone else or for something else."""
  REQUEST_ID_REUSED

  # Statistics

  """More made than attempted."""
  MADE_EXCEEDS_ATTEMPTED
  """More kills and attack errors than attack attempts."""
  ATTACKS_EXCEED_ATTEMPTS
  """More hits than at-bats."""
  HITS_EXCEED_AT_BATS
  """More doubles, triples and home runs than hits."""
  EXTRA_BASE_HITS_EXCEED_HITS
  """More earned runs than runs allowed."""
  EARNED_RUNS_EXCEED_RUNS
  """More than one of win, loss and save for one pitcher."""
  MORE_THAN_ONE_DECISION
  """More fumbles lost than fumbles."""
  FUMBLES_LOST_EXCEED_FUMBLES
  """More receptions than targets."""
  RECEPTIONS_EXCEED_TARGETS
}

"""
The thing does not exist or is not visible to the caller. The two are never distinguished.
"""
type NotFoundError implements Error {
  message: String!
  subject: NotFoundSubject!
  """The ids from the request that were not found. Empty when the caller did not name the thing by an id."""
  ids: [ID!]!
}

"""The kind of thing that was not found."""
enum NotFoundSubject {
  USER
  GAME
  GAME_SERIES
  GAME_MEDIA
  PARTICIPANT
  TEAM_INSTANCE
  INVITATION
  INVITE_LINK
  RSVP
  LEAGUE
  SEASON
  LEAGUE_TEAM
  LEAGUE_PLAYER
  GROUP
  GROUP_PLAYER
  ORGANIZATION
  CHAT_ROOM
  CHAT_MESSAGE
  FOLLOW_REQUEST
  FILE
  UPLOAD_TARGET
}

"""The caller can see the target but may not do this to it."""
type NotAllowedError implements Error {
  message: String!
  reason: NotAllowedReason!
}

enum NotAllowedReason {
  """
  The caller's role on the target does not permit it, or not in the target's present state where one permission
  rule decides both, or the target is not open to the caller.
  """
  ROLE_REQUIRED
  """
  Both people must follow each other. Also the answer when the other person does not exist or has blocked the
  caller, so it does not show either.
  """
  MUTUAL_FOLLOW_REQUIRED
  """The caller has blocked this person. Never used when only the other person did the blocking."""
  YOU_BLOCKED_USER
  """The caller reported this result, so another person must confirm it."""
  OWN_RESULT
  """The invitation is for another account."""
  OTHER_RECIPIENT
}

"""The target cannot be changed because it, or something it belongs to, is archived or closed."""
type ReadOnlyError implements Error {
  message: String!
  """What the caller tried to change, or an archived parent the caller may know about."""
  subject: ReadOnlySubject!
}

"""The kind of thing that is read-only."""
enum ReadOnlySubject {
  GAME
  CHAT_ROOM
  LEAGUE
  LEAGUE_TEAM
  GROUP
  ORGANIZATION
}

"""Someone else changed the target after the caller read it. Read it again before saving."""
type StaleWriteError implements Error {
  message: String!
}

"""The caller did this too often."""
type RateLimitedError implements Error {
  message: String!
  """Seconds until the same request can succeed. At least 1."""
  retryAfterSeconds: Int!
}

"""
One item of a batch failed for a reason that is not the caller's. Only in result unions of single items. The other
items are not affected.
"""
type ItemFailedError implements Error {
  message: String!
  """Finds the failure in the server log."""
  reference: ID!
  outcome: ItemFailureOutcome!
}

enum ItemFailureOutcome {
  """Certainly not saved, for a temporary cause. Sending this item again can help."""
  NOT_SAVED_TEMPORARY
  """Certainly not saved. Sending it again does not help."""
  NOT_SAVED
  """It may have been saved. Read again before you repeat it."""
  UNKNOWN
}

# Games

"""The game's status does not permit this."""
type GameStateError implements Error {
  message: String!
  currentStatus: GameStatus!
}

"""The game's reported result does not permit this."""
type GameResultStateError implements Error {
  message: String!
  reason: GameResultStateReason!
}

enum GameResultStateReason {
  """No score has been entered."""
  SCORE_MISSING
  """No result has been reported."""
  NOT_REPORTED
  """The result is not confirmed yet."""
  NOT_CONFIRMED
  """The result is already confirmed."""
  ALREADY_CONFIRMED
}

"""
The caller may not add these accounts to this game. Deliberately gives no reason. Includes accounts that do not
exist. Nothing was saved.
"""
type PlayerNotAddableError implements Error {
  message: String!
  userIds: [ID!]!
}

"""These people removed themselves from this game and cannot be added back. Nothing was saved."""
type PlayerLeftGameError implements Error {
  message: String!
  userIds: [ID!]!
}

"""This person already has a part in the game."""
type AlreadyInGameError implements Error {
  message: String!
  involvement: GameInvolvement!
}

enum GameInvolvement {
  """Plays in the game."""
  PARTICIPANT
  """Has an open invitation. Only for callers who may list the game's invitations."""
  INVITED
  """Owner or editor."""
  MEMBER
}

"""The game already has this link, or already has a running livestream."""
type DuplicateMediaError implements Error {
  message: String!
  existingGameMediaId: ID!
}

# Files and links

"""The uploaded file was refused."""
type UploadRejectedError implements Error {
  message: String!
  reason: UploadRejectionReason!
}

"""The address could not be used."""
type UrlResolutionError implements Error {
  message: String!
  reason: UrlResolutionErrorCode!
}

# Chat

"""This kind of chat room does not have this action."""
type ChatRoomKindError implements Error {
  message: String!
  reason: ChatRoomKindReason!
}

enum ChatRoomKindReason {
  """A conversation between two people."""
  DIRECT_MESSAGE
  """Members and name follow a league or group."""
  MANAGED
}

"""Only text messages that have not been deleted can be edited."""
type MessageNotEditableError implements Error {
  message: String!
}

# Leagues, groups and organizations

"""This person is the only owner or admin. Someone else must take over first."""
type HandoverRequiredError implements Error {
  message: String!
}

"""The invitation was already answered or withdrawn, or has expired."""
type InvitationStateError implements Error {
  message: String!
  reason: InvitationStateReason!
}

enum InvitationStateReason {
  """Already accepted."""
  ACCEPTED
  """Already declined."""
  DECLINED
  """No longer open. Gives no reason."""
  WITHDRAWN
  """Too old."""
  EXPIRED
}

"""The invite link exists but no longer works."""
type InviteLinkUnusableError implements Error {
  message: String!
  reason: InviteLinkUnusableReason!
}

enum InviteLinkUnusableReason {
  """Past its end date."""
  EXPIRED
  """Withdrawn by an admin."""
  REVOKED
  """Used the maximum number of times."""
  EXHAUSTED
}

"""The occurrence's state does not permit this."""
type OccurrenceStateError implements Error {
  message: String!
  reason: OccurrenceStateReason!
}

enum OccurrenceStateReason {
  """The date is skipped."""
  SKIPPED
  """The start time has passed."""
  ALREADY_STARTED
  """A game exists for it, so changes belong on that game."""
  GAME_EXISTS
  """No game has been created for it yet."""
  NO_GAME_YET
}

"""The series has ended."""
type GameSeriesEndedError implements Error {
  message: String!
}

"""The placeholder player is still on a roster."""
type PlaceholderHasReferencesError implements Error {
  message: String!
  referenceCount: Int!
}

"""The season's end date has passed. Extend it before reopening the season."""
type SeasonEndDatePassedError implements Error {
  message: String!
  endDate: Date!
}
```

That is 24 types: 7 shared, 17 specific.

**The statistics answer, in its final form** (built by grid piece B6):

```graphql
union SaveBasketballStatsResult = SaveBasketballStatsResponse | NotFoundError | NotAllowedError
  | InputViolationsError | ReadOnlyError

type SaveBasketballStatsResponse {
  stats: [BasketballStats!]!
  """Fields whose expected value no longer held. The rest of the save was applied."""
  refused: [RefusedStatChange!]!
}

"""One field that was left as it is, because its value was no longer the expected one."""
type RefusedStatChange {
  userId: ID!
  """Input field name."""
  field: String!
}
```

| The grid's design today | Becomes |
|---|---|
| `GameNotFoundError` | `NotFoundError(GAME)` |
| `InvalidSportTypeError` | `WRONG_SPORT` at `gameId` |
| `GameReadOnlyError` | `ReadOnlyError(GAME)` |
| `StatsEntryNotAllowedError` | `NotAllowedError(ROLE_REQUIRED)`. One permission rule decides role and game status together, and the grid already works out the reason from what it knows |
| `StatsInvalidError` with `index`, `field`, `code` | `InputViolationsError` with a path |
| `StatChangedError` | `RefusedStatChange`, a plain row: it is not a failure of the mutation |
| `INNINGS_NOTATION`, `DUPLICATE_PLAYER`, `PLAYER_NOT_IN_GAME`, `TOO_MANY_ROWS`, `NO_ROWS` | `INVALID_FORMAT`, `DUPLICATE`, `NOT_PART_OF_TARGET`, `TOO_MANY`, `TOO_FEW` |
| The eight rule codes, `CONFLICTING_CHANGE`, `EXPECT_WITHOUT_SET`, `REQUEST_ID_REUSED`, `OUT_OF_RANGE` | The same names |

Paths point at what the caller sent: `["stats", "3", "set", "hits"]` for a value, `["stats", "3", "increments", "1"]` for a step, `["stats", "3"]` for a whole row, `["requestId"]`. The client keeps the request it sent, so it finds the cell from the position. When a rule fails over two fields and only one was sent, the path is at that one.

### 3.5 What a mutation's union contains

The compiler and a test decide the members from the code (8.3). This table is a second check from the other side:

| The mutation... | Must include, or stand in a list with a reason |
|---|---|
| names an existing thing by id or token | `NotFoundError` |
| has a rule about who may act | `NotAllowedError` |
| has an input with a limit or a rule | `InputViolationsError` |
| changes something that can be archived | `ReadOnlyError` |
| takes a version | `StaleWriteError` |
| has a rate limit | `RateLimitedError` |

15 mutations answer every denial with "not found" today, for example `leaveLeague`. R8 decides each again: if the caller may see the target, the answer is `NotAllowedError`. "Not found" alone stays only where everyone who can see the target may also act on it, as with a follow request sent to the caller.

### 3.6 Nullability

| Case | Rule |
|---|---|
| One thing by id | Nullable. Null means absent or hidden (R9) |
| `me` | Nullable. Null without an error means signed out |
| Lists at the root | Nullable. Empty **without an error** means none; an error means could not be loaded. One failing list then leaves the rest of the page |
| Facts of one record (`Game.startDate`) | Non-null when always present |
| Fields loaded separately (`Game.participants`, `ChatRoom.members`, `ImageResource.downloadUrl`) | Nullable, so a failure stays local |
| Hidden by a privacy rule (`User.followers`) | Nullable, null means "not shown to you" |
| Mutations | `...Result!` |
| **Object fields of a `...Response`** (`CreateGameResponse.game`), **and of the success type of one batch item** (the invitation in `sendGameInvitations`) | **Nullable**, because they are put together after the save. Null always comes with an error |
| Ids and plain values of a `...Response` or of an item's success type | Non-null, already in memory. A mutation or item that creates something also returns its id (`gameId: ID!`), so the page can open it |
| A read whose failure the person must act on | A result union. Only `resolveUrl` qualifies today |

So from a mutation's root down to the first nullable field, nothing is loaded. That is what makes "saved" survive a failed answer (6.5). The statistics rows in a save's response are non-null: they are complete values in memory. Their `user` field is loaded, and if it fails the whole answer is lost; the request id makes repeating the save harmless.

`@semanticNonNull` and the `onError` proposal are not adopted: they are drafts. If `onError` becomes standard, more fields could become non-null.

### 3.7 Hidden equals absent: every leak we know

| Leak | Answer |
|---|---|
| Different error for hidden and absent (55 mutations, `game`, `chatRoom`, `user`) | **Closed.** One helper answers both; one generated test per mutation and read |
| Same for `gameEvents` | **Closed.** Already equal; now tested |
| The target's lock is taken before "may see", so a busy hidden game times out after 10 seconds and a missing one never does (`rescheduleGame`, `forfeitGame`, the result mutations, game invitations, statistics) | **Closed.** "May see" runs before the lock and again after it. Costs one extra read. The test repeats each case with the hidden target locked by another connection |
| Invalid input gives a different answer for a hidden target | **Closed.** Rules without data run before "may see"; rules with data after it. The test repeats each case with invalid input |
| Rate limits run after "may see", so only visible targets answer `RateLimitedError` | **Not a leak once the first row is closed**: that caller may see the target anyway. Limits stay after "may act", so a stranger cannot use up the limit of an invitation's admin. Trying many ids is not slowed down, and shows nothing, because all answers are equal |
| Guessing invitation and link tokens | **Closed.** Mutations that take a token get a limit per caller **before** the lookup, as `resolveUrl` has today |
| Names: a short name already used by a hidden group or league shows as a `-2` suffix, or as a refusal | **Closed.** Their addresses always hold a random part (D4). Organizations are public, so a readable suffix and `UNAVAILABLE` at `name` stay |
| "Already invited" shown to someone who may not know it | **Closed.** Read in the policies: the roles that may invite to a game (owner, editor) are the roles that may read its invitations |
| `NOT_PART_OF_TARGET` | **Closed.** The same whether the id exists elsewhere or not |
| Response time: a hidden target takes longer than a missing one | **Accepted.** Equal timing cannot be kept in a program that reads a database. The planned security review looks at it |
| Counts and lists that include people the viewer cannot see | **Not covered.** Not an error channel and not traced here. It goes on the security review's list |
| A block found out by comparing two accounts, or from a save that used to work | **Accepted.** No wording prevents it |

### 3.8 Batches and events

| Kind | Transaction | Result | Users |
|---|---|---|---|
| **Independent items** | None around the batch; one per item | `results: [<Item>Outcome!]!`, each with the item's position and an `<Item>Result` union that includes `ItemFailedError` | `createScheduledGames` (already so), `sendGameInvitations` (changes) |
| **One save** | One | The mutation's own union; one refused row refuses all | Rosters, `sendInvitations`, `copyTeamsFromPreviousSeason`, `updateGameParticipants`, `logGame`, statistics |

- `sendGameInvitations` collects results per person inside one transaction today. A failure for one person leaves that transaction broken, and the loop carries on in it (seen in a stress run: deadlocks between two senders). The answer can list people as sent although everything rolled back. An unexpected item also throws after the commit. All of this ends with one transaction per person.
- The whole mutation fails only when nothing could be tried: target not found, not allowed, too many items. So the outer answer of a batch is a result union with error members, as R2 demands.
- **Repeating an item.** `NOT_SAVED_TEMPORARY` is safe to repeat by definition. `UNKNOWN` is never offered for repeating; the list is loaded again first. If someone repeats it anyway:

  | Batch | A repeat of an item that was saved |
  |---|---|
  | `sendGameInvitations` | Harmless: an open invitation answers `AlreadyInGameError(INVITED)` and nobody is told twice |
  | `createScheduledGames` | **Creates a second game.** That is why the client reloads the schedule first |

- A statistics save is "one save". A cell whose expected value has changed is skipped by the caller's own instruction, so it is a plain row in the success type (`RefusedStatChange`), not an `Error`. Use `StaleWriteError` when the whole save is refused, a plain row when the caller asked for a condition per field.
- Event types never carry errors. Losing access is an event followed by `complete`.

### 3.9 Before and after

```graphql
# updateGame, before; and top-level FORBIDDEN, and BAD_REQUEST with extensions.code NULL_NOT_ALLOWED
union UpdateGameResult = UpdateGameResponse | GameNotFoundError | InvalidSportConfigError | InvalidDateRangeError
  | GameReadOnlyError | InvalidInputError
# after
union UpdateGameResult = UpdateGameResponse | NotFoundError | NotAllowedError | InputViolationsError | ReadOnlyError

# followUser, before
union FollowUserResult = FollowUserResponse | FollowRequestSentResponse | FollowRequestAlreadyExistsError
  | UserNotFoundError | SelfActionError | UserBlockedError
# after
union FollowUserResult = FollowUserResponse | FollowRequestSentResponse | NotFoundError | NotAllowedError
  | InputViolationsError
```

End before start: `{ path: ["endDate"], code: TOO_EARLY }`. Clearing a required field: `{ path: ["startDate"], code: REQUIRED }`. An existing follow request is `FollowRequestSentResponse`: the state is what the caller wanted.

### 3.10 The fate of all 109 types

**Checked** says what the row rests on:

- **code**: the place that raises it was read, and the new answer fits what it checks.
- **schema**: the type's fields and description decide it; the lookups behind it were not read one by one.
- **part**: a controller turns *any* argument failure into this type, so the list of causes may be incomplete. The piece that converts the family must finish it. The compiler then holds it complete.

| Today | Becomes | Checked |
|---|---|---|
| **Not found (25)** | | |
| `BlockNotFoundError` | Success | code |
| `NotificationNotFoundError` | Removed: never returned; unknown ids are skipped | code |
| `UserNotFoundError` | A named account: `NotFoundError(USER)`. Adding players: `PlayerNotAddableError`. Removing or changing someone who is not an editor, member or player: `NOT_PART_OF_TARGET` at `userId`. `leaveChatRoom` as a non-member: `NotFoundError(CHAT_ROOM)` | code |
| `HiddenUserNotFoundError` | `NotFoundError(PARTICIPANT)`, `ids` empty | schema |
| `InvitationOwnerNotFoundError` | `NotFoundError(LEAGUE)` or `(GROUP)` | code |
| `OccurrenceRsvpNotFoundError` | `NotFoundError(RSVP)`, `ids` empty | code |
| `InviteLinkNotFoundError` | `NotFoundError(INVITE_LINK)`; `ids` empty for a token | code |
| `InvitationNotFoundError` | `NotFoundError(INVITATION)`; `ids` empty for a token | code |
| `ResourceNotFoundError`, `UploadTargetNotFoundError` | `NotFoundError(FILE)`, `NotFoundError(UPLOAD_TARGET)`; the second with empty `ids` at confirm | code |
| `ChatMessageNotFoundError`, `ChatRoomNotFoundError`, `FollowRequestNotFoundError`, `GameMediaNotFoundError`, `GameNotFoundError`, `GameSeriesNotFoundError`, `GroupNotFoundError`, `GroupPlayerNotFoundError`, `LeagueNotFoundError`, `LeaguePlayerNotFoundError`, `LeagueTeamNotFoundError`, `OrganizationNotFoundError`, `ParticipantNotFoundError`, `SeasonNotFoundError`, `TeamInstanceNotFoundError` | `NotFoundError` with the subject of the same name. In `refreshTeamInstanceFromTeam`, a team instance without a source team is `NOT_ALLOWED` at the team instance, not "not found" | schema |
| **Not allowed (7)** | | |
| `InsufficientGameRoleError`, `InsufficientGroupRoleError`, `InsufficientLeagueRoleError`, `InsufficientOrganizationRoleError`, `InsufficientRoleError` | `NotAllowedError(ROLE_REQUIRED)` | schema |
| `UploadNotPermittedError` | `NotAllowedError(ROLE_REQUIRED)` | code |
| `InvitationRecipientMismatchError` | `NotAllowedError(OTHER_RECIPIENT)`. It is raised only after the caller proved they may read the invitation, or sent its token | code |
| **Relationship (5)** | | |
| `MutualFollowRequiredError` | `NotAllowedError(MUTUAL_FOLLOW_REQUIRED)` | code |
| `UserBlockedError` | By the table in 2.4 | code |
| `NotFollowRequestRequesterError`, `NotFollowRequestTargetError` | Removed: never returned; `NotFoundError` covers them | code |
| `PlayerNotAddableError` | Stays; now includes accounts that do not exist | code |
| **Invalid input (23)** | | |
| `InvalidInputError` | `InputViolationsError`; codes below | code |
| `BatchCapExceededError`, `InvitationBatchCapExceededError` | `TOO_MANY` with `max`; zero rows is `TOO_FEW` | code |
| `CaptainNotRosteredError` | `NOT_PART_OF_TARGET` at `captainUserId` | code |
| `CrossLeaguePlayerError` | Add and swap: `NotFoundError(LEAGUE_PLAYER)`; a player of another league must not be confirmed. Copying teams: `NotFoundError(SEASON)`, because there it is about the seasons, not a player | code |
| `EmptyChatRoomError` | `TOO_FEW` at `userIds` | code |
| `GameDefaultsRequiredError` | `NOT_SUPPORTED` at `sportType`: the sport has no defaults at all. A missing format, a plain exception today, is `REQUIRED` at the format | code |
| `GameDefaultsSportMismatchError` | `WRONG_SPORT` at `gameDefaults` | code |
| `InvalidSportTypeError` | `WRONG_SPORT` at `gameId` | code |
| `InvalidDateRangeError` | `TOO_EARLY` at `endDate` | code |
| `InvalidParticipantTypeError` | `NOT_SUPPORTED` at the participant; its other causes (blank guest name, full team) are `REQUIRED` and `TOO_MANY` | part |
| `InvalidSportConfigError` | `WRONG_SPORT`, `NOT_SUPPORTED` or `REQUIRED` inside `metadata` | part |
| `InvalidScheduleInputError` | Same team twice: `DUPLICATE` at the away team. Season or team of another league: `NOT_PART_OF_TARGET` at that id. League without a team format: `NOT_SUPPORTED` with an empty path, because it concerns the league's settings. Rescheduling a game that is not scheduled: `GameStateError`. Winner not in the game: `NOT_PART_OF_TARGET` | code |
| `InvalidTimezoneError` | `REQUIRED` when blank, else `INVALID_FORMAT`, at `timezone` | code |
| `InvalidOccurrenceDateError` | `NOT_AN_OCCURRENCE` at the date | code |
| `OccurrenceOutsideMaterializationWindowError` | `TOO_EARLY` or `TOO_LATE` with `earliest` and `latest` | code |
| `RecurrenceInvalidError` | Same path as its field. `REQUIRED` and `OUT_OF_RANGE` stay; `TOO_FAR` is `TOO_LATE`; `BEFORE_DTSTART` is `TOO_EARLY` | code |
| `ScoreValidationError` | `WRONG_SPORT` at `scores`; `TOO_FEW` or `TOO_MANY` with 2 and 2 | code |
| `TeamScoreError` | `OUT_OF_RANGE`, `DUPLICATE` or `NOT_PART_OF_TARGET` at the entry | code |
| `SelfActionError` | `CANNOT_BE_SELF` at `userId` | code |
| `SportTypeImmutableError` | Removed: in no union | schema |
| `UploadRejectedError` | Stays | code |
| `UrlResolutionError` | Stays; `errorCode` becomes `reason` | code |
| **Conflict or state (46)** | | |
| `AlreadyInvitedError`, `AlreadyParticipantError` | `AlreadyInGameError(INVITED)`, `(PARTICIPANT)` | code |
| `ArchivedLeagueTeamError`, `ChatRoomReadOnlyError`, `GameReadOnlyError`, `GroupArchivedError`, `LeagueArchivedError`, `OrganizationArchivedError` | `ReadOnlyError` with that subject | code |
| `InvitationOwnerArchivedError` | `ReadOnlyError(LEAGUE)` or `(GROUP)`. The caller may not be able to read the owner, but the invitation already told them its kind | code |
| `CannotRemoveOwnerError`, `OwnerCannotLeaveError`, `LastAdminError` | `HandoverRequiredError` | code |
| `DirectMessageNotAllowedError`, `ManagedChatRoomError` | `ChatRoomKindError` | code |
| `DuplicateMediaError` | Stays. The check runs while the game's row is locked, so the race that leaves its id empty today cannot happen | code |
| `MessageNotEditableError`, `PlayerLeftGameError`, `GameSeriesEndedError`, `PlaceholderHasReferencesError`, `SeasonEndDatePassedError`, `StaleWriteError` | Stay, with the fields in 3.4 | code |
| `FollowRequestAlreadyExistsError` | Success: `FollowRequestSentResponse` | code |
| `GameCompleteError`, `GameNotInProgressError`, `GameNotReportableError`, `GameNotScheduledError`, `InvalidGameStatusTransitionError` | `GameStateError` with the status | code |
| `GameResultAlreadyConfirmedError`, `GameResultNotConfirmedError`, `GameResultNotReportedError`, `ScoreNotEnteredError` | `GameResultStateError` | code |
| `InvalidInvitationStatusError` | `InvitationStateError`; a cancelled game invitation is `WITHDRAWN` | code |
| `InvitationAlreadyRespondedError`, `InvitationExpiredError` | `InvitationStateError`; `REVOKED` is `WITHDRAWN` | code |
| `InvalidRoleTransitionError` | Already has the role: success. Transfer to yourself: `CANNOT_BE_SELF`. Any other step that does not exist: `NOT_ALLOWED` at the role | code |
| `InviteLinkExhaustedError`, `InviteLinkExpiredError`, `InviteLinkRevokedError` | `InviteLinkUnusableError` | code |
| `OccurrenceAlreadyMaterializedError`, `OccurrenceAlreadyStartedError`, `OccurrenceNotMaterializedError`, `OccurrenceSkippedError` | `OccurrenceStateError` | code |
| `SeasonHasReferencedGamesError`, `SeasonNotMutableError` | Removed: no code behind them | code |
| `SelfConfirmBlockedError` | `NotAllowedError(OWN_RESULT)` | code |
| `SlugUnavailableError` | `UNAVAILABLE` at `name`, for organizations only. No input has a `slug` field; it is made from the name | code |
| **Rate limit (2)**: `RateLimitError`, `RateLimitedError` | `RateLimitedError` | code |
| **Other (1)**: `EmailInvitationsUnavailableError` | Removed with everything behind it (D7) | code |

**Data that disappears, accepted:** the list of supported sports, expected and actual sport, the refused short name, the start time of a started occurrence, the submitted count, which role would be enough. The client already has them or cannot use them.

**Codes of today's `InvalidInputError`:**

| Today | Becomes |
|---|---|
| `NULL_NOT_ALLOWED`, `NAME_BLANK`, `SIDE_EMPTY`, `SCORE_INCOMPLETE` | `REQUIRED` |
| `MUST_BE_POSITIVE`, `INVALID_SCORE` | `OUT_OF_RANGE` |
| `MUST_BE_FUTURE`, `DATE_TOO_OLD` | `TOO_EARLY` |
| `DATE_IN_FUTURE`, `TIME_IN_FUTURE` | `TOO_LATE` |
| `TIME_NOT_ON_DATE` | The same |
| `INVALID_TIME_ZONE` | `INVALID_FORMAT` |
| `UNSUPPORTED_FILE_TYPE`, `NOT_A_LIVESTREAM` | `NOT_SUPPORTED` |
| `FILE_TOO_LARGE` | `OUT_OF_RANGE` with `max` |
| `DESCRIPTION_TOO_LONG` | `TOO_LONG` |
| `NO_ROWS`, `TOO_MANY_ROWS`, `SIDE_SIZE` | `TOO_FEW`, `TOO_MANY` |
| `DUPLICATE_PLAYER` | `DUPLICATE` |
| `PLAYER_NOT_IN_GAME`, `GUEST_NOT_FOUND` | `NOT_PART_OF_TARGET` |
| `NAME_NOT_ALLOWED`, `VISIBILITY_NOT_ALLOWED` | `NOT_ALLOWED` |
| `START_NOT_EDITABLE`, `STAT_ENTRY_MODE_FIXED` | `CANNOT_CHANGE` |
| `TARGET_NOT_ACCEPTING_MEDIA` | `GameStateError` |
| `TARGET_READ_ONLY`, `TARGET_ARCHIVED` | `ReadOnlyError` |

**New typed cases that are internal errors or bare bad requests today:**

| Case | Becomes |
|---|---|
| Create, update or end a game before its start | `TOO_EARLY` |
| Editor added twice | `AlreadyInGameError(MEMBER)` |
| Removing the game's owner | `HandoverRequiredError` |
| Second livestream | `DuplicateMediaError` |
| Removed league player, or no active roster entry | `NOT_PART_OF_TARGET` at the player |
| Same player on both sides of a swap | `DUPLICATE` |
| Placeholder action on a real account | `NOT_A_PLACEHOLDER` |
| Full team | `TOO_MANY` with `max` |
| Guest name, attendance answer, duration rules | `TOO_LONG`, `NOT_ALLOWED`, `OUT_OF_RANGE` |
| A score or statistic that only managers may change | `NotAllowedError(ROLE_REQUIRED)` |

---

## 4. Top-level errors and HTTP

### 4.1 Classifications: a closed list

| `extensions.classification` | Means | The client |
|---|---|---|
| `BAD_REQUEST` | The request is malformed, or invalid input to a read | "Something in this was not accepted", with the reference |
| `UNAUTHORIZED` | Needs a signed-in person | Sign-in prompt |
| `FORBIDDEN` | A subscription was refused | "Live updates have stopped"; no retry |
| `UNAVAILABLE` | Healthy request, temporary failure | "Try again"; subscriptions retry by themselves |
| `INTERNAL_ERROR` | Anything unexpected | Generic failure with reference |

**How an anonymous caller gets `UNAUTHORIZED`** (proven, S5). The advice class answers `UNAUTHORIZED` when **both** hold: the exception is the one that `@PreAuthorize` raises (`AuthorizationDeniedException`), and the caller is anonymous. Looking only at "is the caller anonymous" is wrong: the first prototype did, and it also turned "this game is hidden or absent" into "sign in", for `gameEvents` and for the read of a private game. That would break 5.1.

**Only the GraphQL classification changes.** The HTTP handler for a missing sign-in keeps its status 403 (4.4).

This is the end state. **While old mutations exist, two more meanings are legal for them**, with fixed text, and the client has an outcome and words for each (7.1):

| Old producer | Meaning for the client | Who stops producing it |
|---|---|---|
| `FORBIDDEN` from a mutation | Refused: not allowed | The family's own piece, 5 to 14 |
| `NOT_FOUND` from a mutation | Refused: gone, or not visible | The family's own piece, 5 to 14 |
| `NOT_FOUND`, `FORBIDDEN` from a read | As today | Piece 2 |
| `BAD_REQUEST` for a person's mistake. Today any `IllegalArgumentException` and any broken database constraint becomes one, also one raised after the save | Refused: not accepted, **if** `saved: false` is there; otherwise unknown | The family's own piece, 5 to 14 |
| `FORBIDDEN` for an anonymous caller | | Piece 1 |
| Statistics | None: B6 answers them all with types | B6 |

Piece 15 removes the two meanings from the server and the client when the lists of old mutations are empty. `extensions.code` and `field` go in piece 1: no client code reads them.

**Which failures become `UNAVAILABLE`.** One list in one class, with a test for each entry. None of it exists yet; today they arrive as `INTERNAL_ERROR`.

| Failure | Where it appears |
|---|---|
| Lock timeout, deadlock, serialization failure | Any statement, and in the step that raises a game's revision just before the commit |
| Optimistic lock lost, when the caller sent no version | At a flush or at the commit; for example two people saving the same statistics row |
| No database connection | Anywhere |
| Authorisation service: unreachable, or too slow | Every permission check. Today its client's exception passes through as an internal error |
| Storage: timeout, no connection, 5xx, throttled | Confirming an upload |
| Subscriber fell behind | Named by a small resolver for subscription errors, once for all publishers (5.1) |

**`extensions.saved`** appears only on an error of a mutation, and only with the value `false`: the server knows that nothing was kept. If it is missing, the outcome is unknown. **Piece 1 adds it for every mutation, old and new**, from the tracker in 6.5. The client treats an error as "nothing ran" without this mark in two cases only: the whole request was refused before execution (HTTP 400 or 401), or the classification is `UNAUTHORIZED`, which is raised before the controller is called.

**Translation of the frameworks' own classifications:**

| Source | From | To |
|---|---|---|
| graphql-java | `InvalidSyntax`, `ValidationError`, `OperationNotSupported` | `BAD_REQUEST` |
| graphql-java | `DataFetchingException`, `NullValueInNonNullableField` | `INTERNAL_ERROR` |
| graphql-java | `ExecutionAborted` | `BAD_REQUEST` when a request limit stopped it, else `INTERNAL_ERROR` |
| Spring | `BAD_REQUEST`, `UNAUTHORIZED`, `INTERNAL_ERROR` | The same |
| Spring | `FORBIDDEN` | The same for subscriptions and old mutations, else `INTERNAL_ERROR`: a denial nobody converted is our bug |
| Spring | `NOT_FOUND` | The same for old mutations, else `INTERNAL_ERROR` |
| Anything unknown | | `INTERNAL_ERROR` |

A malformed value takes one of two ways, and both end as `BAD_REQUEST`: a wrong enum or missing field is refused by graphql-java, an id that is not a number by Spring.

```json
{
  "data": null,
  "errors": [{
    "message": "Temporarily unavailable",
    "path": ["updateGame"],
    "extensions": { "classification": "UNAVAILABLE", "reference": "7b0c...e1", "saved": false }
  }]
}
```

### 4.2 Masking

One interceptor with the highest precedence sees every error of every GraphQL answer, over HTTP and on the socket: request errors, executed errors, the errors of one event, and the failure that ends a stream (proven, S2). It keeps an error only if our own code marked it as safe; any other becomes the fixed text of its translated classification. New kinds of error are therefore hidden by default.

- For a subscription it maps each event **and** the failure of the event stream.
- It must keep "no `data`" when it rebuilds an answer, or a refused request can turn from status 400 into 200.
- It is the only place that sees a refusal missing from its union: that one passes no exception resolver.
- HTTP problems go another way and need a second place: an advice that writes the reference into each problem.

### 4.3 The reference

| Where a failure happens | Its reference |
|---|---|
| Any HTTP request, including a refused token and a body that is not JSON | A random id made in a servlet filter **before** the security filters (proven). A 500 on a plain route is meant to work the same way and was not tried |
| Inside GraphQL | The same id, copied into the GraphQL context. Masking reads it there and not from the logging context, which is cleared when the operation ends |
| Each operation on a socket | Its own id, made when the operation starts |
| **A socket refused for its token** | **None.** Code and reason of that close are fixed by the framework. The log line has the socket's session id |
| Each item of a batch that fails unexpectedly | The request's id |
| Each run of a scheduled job, and each after-save listener | Its own id; a listener also logs the id of the request that caused it |
| Before our server runs (proxy, network) | None. The client shows no reference |

It replaces graphql-java's execution id. The log entry holds the reference, the operation name, the path, the classification and the exception's class and stack frames, never its message.

### 4.4 HTTP

The client sends `Accept: application/graphql-response+json, application/problem+json`.

| Case | Status | Body |
|---|---|---|
| Any executed request, with or without errors | 200 | GraphQL |
| Syntax, validation, bad variables, **more than one mutation field** | 400 | GraphQL, `BAD_REQUEST` |
| Invalid or expired token | 401, `WWW-Authenticate: Bearer error="invalid_token"` | Problem `invalid-token` |
| **The token could not be checked** (the sign-in service's keys cannot be fetched) | 503 | Problem, `about:blank` |
| No token on a protected route outside `/graphql` | **403**, as today | Problem `sign-in-required` |
| Signed in, not permitted, outside `/graphql` | 404 if hidden, else 403 | Problem, `about:blank` |
| Unknown route, wrong method, wrong content type | 404, 405, 415 | Problem, `about:blank` |
| Temporary failure outside `/graphql` | 503 | Problem, `about:blank` |
| Unexpected | 500 | Problem, `about:blank` |

- **401 has exactly one meaning: this token is bad.** The client signs a person out on it. When the keys cannot be fetched, the failure reaches the handler for a missing sign-in today. If that handler answered 401, an outage of the sign-in service would sign everybody out. So it stays 403, and piece 1 gives the outage its own answer, 503, with a test. That answer was not part of the experiments.
- `type` is `about:blank` when the status says it all. Our own meanings are absolute addresses: `https://<api host>/problems/invalid-token` and `/problems/sign-in-required`.
- `title` is fixed per type, `detail` is omitted, `reference` is the only extension and is always present.
- The server refuses a request with more than one mutation field. `saved` and "one outcome" depend on it, so a lint rule in one client is not enough.
- A missing token on `/graphql` is not an HTTP error, because public reads are allowed there.
- Calendar feeds keep answering 200 with an empty calendar for a refusal. It hides which feed tokens exist.
- 429 and a `RATE_LIMITED` classification wait until there is protection against abuse in front of the API.

The client looks at the content type first, then the status. Anything that is neither GraphQL nor a problem is a failure without a reference.

---

## 5. Subscriptions

### 5.1 The server

| Moment | Rule |
|---|---|
| Connect without a token | Accepted as anonymous: a public game can be followed without an account |
| Connect with an invalid or expired token | Refused: the framework closes with 4401 **before** `connection_ack`. A subscription sent right behind it never runs |
| **Connect with a token that could not be checked** | Closed with its own code, **1013** ("try again later"), through the existing session registry. The two cases are different exceptions in the decoder; today's helper treats them alike and must be split |
| Connected | `connection_ack` with an **empty** payload. Today it sends the access token back (section 12) |
| `chatEvents`, `notificationEvents` without sign-in | One `error` with `UNAUTHORIZED` |
| `gameEvents`, target absent or hidden | One `error` with `FORBIDDEN`. The same for both, signed in or not |
| One field of an event fails | The event is sent, the field null, the error masked as in 4.2. The stream goes on |
| The stream fails | One `error` with `INTERNAL_ERROR` and reference |
| The subscriber falls behind | One `error` with `UNAVAILABLE`, behind everything that was already buffered. The same socket and id can subscribe again |
| The subscriber does not read at all for 20 seconds | The server gives up and **the connection drops, without an error and without a close code**. The browser reports 1006 |
| The person loses access | A domain event (removed from the room), then `complete` |
| The token expires | The server closes with 4403, which ends all its subscriptions. Already built |

- **No `complete` follows an `error`.** `complete` alone means the stream ended as intended.
- **4401 has a second meaning in the framework**: too many subscriptions on one socket, closed **after** `connection_ack`, with the same reason text. No such limit is set today. Whoever sets one must know this.
- **Chat and notifications lose events today, without a sign.** In the experiment a slow reader received 511 and 703 of 2,000 events and the stream went on. Worse, all tabs of one person share one buffer that moves at the speed of the slowest: a healthy tab beside a slow one received 447 of 2,000. Piece 3 gives both publishers what the game publisher has, one buffer per subscriber, counted as they join and leave. That also ends the buffers that stay behind for people who are not connected.

### 5.2 The client

One wrapper around `subscribe`, used by all three hooks, with one state: `connecting`, `live`, `retrying`, `stopped(reason)`.

| What arrives | Action |
|---|---|
| `error` with `UNAVAILABLE`, `INTERNAL_ERROR`, or anything unknown | Resubscribe with growing waits, **at most 10 times in a row**, then stop |
| `error` with `UNAUTHORIZED` | Stop; sign-in prompt |
| `error` with `FORBIDDEN`, `BAD_REQUEST` | Stop |
| An event with errors and no usable data | The stream goes on. Reload the data, because this event is lost |
| Close 4401 **before** `connection_ack` | Subscribe again on the same client, with a **forced** new token. One token and one connection bring all subscriptions back. A second 4401 stops all with the sign-in prompt |
| Close 4401 **after** `connection_ack` | Too many subscriptions: stop, and log it. A new token does not help, and a sign-in prompt would be false |
| Close 4403 | The library reconnects; the next token is a **forced** one |
| Close 1013, 1006, 4408, network loss | The library reconnects, with an ordinary call for the token |
| No `connection_ack` within 10 seconds | The client closes the socket itself (4504) and reconnects. Without this setting a silent server leaves it waiting for ever |
| Other fatal closes (4400, 4406, 4409, 4429, 4500) | Stop, and log it: a bug on one side |
| `complete` | Finished; no retry |

**Tokens** (proven, S3):

- **Forced, not fetched.** The ordinary call returns the stored token until five seconds before its expiry. The client closes the socket itself 30 seconds before, so it would come back with the old one; after an early 4401 it would present the refused one. Once a new token is needed, every further call is forced until one succeeds.
- **The token callback does not throw when a token cannot be fetched.** It terminates the socket and returns, as `main` does since 2026-12-22, and the library reconnects. If it threw, a refused socket that closes later than the wait would end the subscription on the *new* connection for good. So the client also never connects anonymously by accident.
- **When the sign-in service refuses the renewal**, all subscriptions stop with the sign-in prompt. This is the one case in which the callback throws: an error of its own kind, which is never retried.
- **Which 4401 it was** is decided once per close, in the client's `closed` listener. The close event does not say, and the library gives up at both, whatever the app's settings.
- **The ended subscription is released before a new one starts.** Otherwise the library keeps the socket open after the page is left.

**So that it cannot loop:**

- Waits are 1, 2, 4, 8, 16, then 30 seconds, each with up to 50 % random time added, so that many browsers do not come back together.
- **The client counts for itself, for lost connections as for errors.** The library sets its own count to zero at each `connection_ack`, so "acknowledge, then close" would reconnect every second for ever, as it does today.
- Ten `error` messages in a row, three to five minutes, end the subscription. A subscriber that fell behind need not be told from another temporary failure: a browser that cannot keep up reaches the same limit. A lost connection is retried while the page is open, at most every 30 to 45 seconds, because an outage ends.
- Wait and count go back to the start only after 60 seconds of `live`. The first event does not reset them: the game stream always sends one at once.
- The hook reloads its data after **every** re-attach, after an `error` as after a dropped connection, never on an attempt that failed. Games reload on the first event, which proves that the server holds the subscription. Chat has no such event, and `connection_ack` comes a moment too early to prove it; piece 3 gives chat and notifications the same first event.
- The numbers are constants in one file, tested with a fake clock.

**The grid builds this wrapper.** C3a must resubscribe on an error anyway. It writes the wrapper with the table's `error` rows, the waits and the counter, in one shared file, and uses it for games. That needs nothing new from the server: today's `FORBIDDEN` stops, everything else is retried. Piece 3 adds the rows about closes and tokens, moves chat and notifications onto it, and shows the state.

### 5.3 What the person sees

| State | Shown |
|---|---|
| `live` | Nothing |
| `retrying` for more than a few seconds, also while the sign-in service is down | "Not live. Reconnecting...", in a polite live region |
| `stopped`, needs sign-in | "Sign in to see live updates", with a link |
| `stopped`, other | "Live updates have stopped", with a reload button; plus a sign-in link when signed out |

**Live or not live comes from the client's `connected` and `closed` events.** The subscription itself hears nothing of a lost connection that the library repairs; it hears only an `error` message and a final close. A subscription that joins an open socket gets no `connected` event, so the wrapper asks the client whether it is connected.

The same component serves games, chat and notifications.

---

## 6. Backend implementation

### 6.1 How a service reports a refusal

**The facts the choice had to fit.** Services are Spring beans with `@Transactional`; permission helpers are nested several calls deep (90 uses of the framework's denial exception in 28 files); 94 exception classes exist; a step just before the commit runs SQL; some checks run after a write. An example of the last: `reportGameResultWithScore` writes the first team's score, then can find the second one invalid.

| | **(a) Sealed results** | **(b) Unchecked exceptions, one converter** | **(c) Checked exceptions, one converter: decided** |
|---|---|---|---|
| **Idea** | A service returns `Success` or one of the listed refusals. The controller maps them with an exhaustive `switch` | A service throws; a wrapper around each mutation builds the union member | As (b), but refusals are **checked** exceptions, so each method must announce them in `throws` |
| **Refusal found after partial writes** | A returned value commits, so an aspect must mark the transaction for rollback | A throw rolls back by default | A throw rolls back with the setting below |
| **What the compiler promises** | Every listed outcome is handled. It does not notice a listed outcome that nobody builds | Nothing | Every refusal that can be thrown is announced, up to the controller. One hole, closed by a rule (8.2) |
| **What closes the rest** | A test comparing result types with the unions, and one that each outcome is built somewhere | Only tests that provoke each refusal with real services, several hundred | Two tests that read the compiled code (8.3) |
| **Effect on the existing mutations** | All signatures and helpers change what they return; each nested denial is passed on by hand | Controllers lose their `try/catch` | The same, plus `throws` clauses. Refusals thrown inside `forEach`, `map` or `ifPresent` become loops; the compiler finds them |

**The setting that makes a checked refusal roll back** (proven, S1, with a counter-test: without it the caller is told "no" and the row stays):

```java
@Configuration(proxyBeanMethods = false)
@EnableTransactionManagement(proxyTargetClass = true, rollbackOn = RollbackOn.ALL_EXCEPTIONS)
class TransactionConfiguration {}
```

- Spring Boot's own transaction configuration steps back as soon as this exists, so `proxyTargetClass = true` must be written out to keep Boot's default.
- It applies to **every** checked exception in the application, not only to refusals.
- Slice tests do not load it. The guard for it must be a full integration test.

**What it costs.**

- Checked exceptions are out of fashion. People will be tempted to wrap them in unchecked ones, which hides them. A test forbids that (8.2).
- `throws` lists grow long on busy services, and one new check deep down changes several signatures. That is the point of it, and also the annoyance.
- **All refusals live in one shared package**, because a sealed class and its children must. The enums they carry, from games, files and leagues, move there too, so the general module knows every feature.
- If the setting were lost, refusals after partial writes would **commit**. That is worse than any fault of (b). The integration test above is therefore the most important one of the framework.

*Not needed:* a rollback rule on each annotation, and going back to unchecked exceptions, were the two fallbacks.

### 6.2 The refusal classes

```java
public abstract sealed class RejectionException extends Exception
        permits NotFoundException, NotAllowedException, InputViolationsException, GameStateException /* ... */ {
    protected RejectionException() { super(null, null, false, false); }
    @Override public final String getMessage() { return null; }
}
```

- One class per error type, 23 in all; `ItemFailedError` is not a refusal. The 94 classes of today go, apart from those that are not refusals.
- **Names match**: `NotFoundException` belongs to `NotFoundError`. The comparison in 8.3 relies on it.
- Constructors take typed values (`new GameStateException(status)`), never a text. `getMessage` is final and there is no cause, so data cannot get in. A test also walks the types of all constructor values and refuses a `String` inside a record or list; the paths of violations are the one exception.
- No stack trace is collected: a refusal is an answer, not a fault.
- Services keep sealed results for several **success** outcomes, as `DeleteLeagueTeamResult` does.

### 6.3 From refusal to union member

One wrapper around the fields of `Mutation`. In this order:

1. Not signed in: `UNAUTHORIZED`.
2. Check the `@limit` directives of the input (3.3).
3. Call the controller.
4. A `RejectionException` becomes its record, through one exhaustive `switch` over the sealed class. The compiler refuses a missing case.
5. Everything else passes on, also a value that is already a member of the union.

**How it is built** (proven, S1). It is a data fetcher, installed by a type visitor that is registered through Spring Boot's customizer for the GraphQL source. A visitor sees the controllers' fetchers; a wiring configurer runs before they exist.

```java
ContextSnapshot context = contexts.captureAll();
Object result = controller.get(environment);
if (!(result instanceof Mono<?> mono)) {
    return result;
}
return mono.map(Object.class::cast)
        .onErrorResume(
                RejectionException.class,
                refusal -> Mono.fromCallable(context.wrap(() -> memberFor(refusal))));
```

- **`onErrorResume`, not `try/catch`.** Controllers run on their own virtual thread, so a failure leaves them as a failed `Mono` and never as a thrown exception. A `try/catch` around the call sees nothing.
- **The advice classes act first**, and what they do not handle reaches the wrapper. So no advice may have a handler that matches a `RejectionException`.
- **The wrapper captures the security and logging context itself.** Today the context reaches it only because a library for module monitoring, present at run time only, decorates the thread pool. Without that library the wrapper would have no user and no reference.
- **The wrapper is outside the transaction**, so the rollback is finished before the answer is built.
- **The record finds its union member by its class name**, equal to the type's name, with or without the ending `GraphQLDto`. A refusal that is missing from the union becomes a masked internal error; the test in 8.3 finds it first.

**It acts only on converted mutations.** A mutation is converted when three things hold: it returns a **union**; the union has **at least one** member that implements `Error`; and **every** such member is one of the 24 new types. A mutation that is not converted keeps today's advice and today's answers. This is decided from the schema at start-up, not from a list kept by hand.

| Case | Result |
|---|---|
| "Contains none of the old types", the earlier wording | Too wide: it is also true for a plain return type and for a union without any error |
| A batch | Its outer answer is a union with errors (3.8), so the wrapper covers it, limits included. The items are the runner's business (6.6) |
| The calendar token, `RotateIcalTokenResult` | Its only error keeps its name, so it counts as converted at once. It is converted in piece 5, where the wrapper arrives |
| **Statistics** | Converted from the first day: B6 gives them the final union while their controllers still build the members by hand. Step 5 lets those through. For the test in 8.3 the ten stand on a list, which piece 6 empties |

- **Nested fields and batch loaders are outside the wrapper.** They must not raise a refusal (8.2).
- **`resolveUrl` is a read with a result union.** Its field gets the same steps 3 to 5; it is the only one.
- **Controllers of converted mutations do not catch.** The only places that do are the batch runners (6.6) and the replay methods (6.7).
- **Helpers shared by a converted and an unconverted family** change once, with the first family that needs them. The controllers of unconverted mutations then catch the new refusal in the `try/catch` they already have, and return today's answer. The compiler names each such place. The catch goes away with the family's own piece. The most shared helpers, the lookups, avoid even this (6.4).

### 6.4 Looking something up: who calls what

Reads, listeners and mutations share one lookup today, `getGameStrict`, `getChatRoomStrict`, `getUserStrict` and others, and it throws. A checked refusal may not pass through a read or a listener. So the lookup is split. The base returns an `Optional`; the throwing one stands on top of it.

| Helper | Answers | For | Built in |
|---|---|---|---|
| `findVisible(id, principal)` | The thing, or empty for absent **and** hidden. Logs which one it was (6.9) | Reads, nested fields, fields of an event: empty is null | Piece 2 |
| `findForSystem(id)` | The thing, or empty when it is gone. No caller, no permission | Listeners and jobs: empty means there is nothing left to do | Piece 2 |
| `requireVisible(id, principal)` | The thing, or `NotFoundException` | Mutations | Piece 5, on `findVisible` |
| `requireAllowed(target, action)` | Nothing, or `NotAllowedException`. Calls `requireVisible` first | Mutations | Piece 5 |
| `lockVisible(id, principal)` | `requireVisible`, the lock, then the check again on **freshly read** data. A second read in the same transaction can return the copy from before the lock, and the code already warns about that, so the helper forces a new read | Mutations | Piece 5 |

| Caller today | Calls after piece 2 | Calls after its own piece |
|---|---|---|
| Reads `game`, `chatRoom`, `user`, `me` | `findVisible` | The same |
| Fields of a live event (`GameSubscriptionController`) | `findVisible` | The same |
| `GameNotificationListener` | `findForSystem` | The same |
| Mutations of an unconverted family | `getGameStrict` and the like, which are now `findVisible` plus today's unchecked exception | `requireVisible` |

So the old throwing lookup and the new one stand side by side, on one base, until the last family has moved. No read or listener ever sees a checked refusal, and a converted family does not force a change on an unconverted one.

`requireAllowed` replaces the direct uses of the framework's denial exception. The `@PreAuthorize` on each mutation stays. Its denial of an anonymous caller is `UNAUTHORIZED` by the rule in 4.1; a denial raised by our own permission check never is, whoever the caller is.

### 6.5 Saved, but could not be shown

| Step | What holds | Proof |
|---|---|---|
| **1. The schema** | Between the mutation and the first nullable field nothing is loaded (3.6) | Schema test: every non-null field of a `...Response` is a plain value, and no resolver is registered for it |
| **2. A nested field fails** | `data` still holds the success type and the id; the object is null, with an error | Integration test per family: a loader fails after the save. The row exists, the type name arrives, the object is null |
| **3. No success type arrives** | The tracker below says whether anything was committed | Shown in S8, case by case |
| **4. The client** | Separate outcomes instead of one (7.1) | Unit test for each; one browser test each |

**The tracker.** An object in the GraphQL context, handed to the controller's thread together with the logging context, because the controller does not run on the thread that builds the answer. A transaction listener reports to it. This applies to every mutation from piece 1 on, converted or not.

| What the listener sees | The tracker says | The error carries |
|---|---|---|
| No writing transaction reached its commit. This covers a refusal, a lock timeout in a statement, in the step before the commit, or in the flush of the commit, and a read-only transaction before a failing write | Nothing committed | `saved: false` |
| A writing transaction committed, and then the controller or a step after the commit failed | Committed | No `saved` |
| **A commit began and a rollback was reported.** A connection that breaks during the commit arrives like this, not as a failed commit. The row may be there | Unclear | No `saved` |
| A failure inside was swallowed and the outer commit was then refused | Unclear, although nothing was saved. Cautious, not wrong | No `saved` |

- A mutation with several transactions keeps the most careful answer: unclear before committed before nothing.
- "Committed" is not turned into "saved": a mutation may commit one step and fail in the next.
- **The early flush.** Without it, a change that fails while it is written out at the commit would look like a broken commit. So the listener writes pending changes out itself, before it notes that the commit begins. This adds a flush to every writing commit of a GraphQL request. **Its cost is not measured; measuring it is a task of piece 1**, on a game change, a roster of 20 and a statistics save of 200 rows. If it is too high, the flush goes, and those failures say "we don't know".
- **What it cannot see:** a write outside any transaction, and a change in another system, such as file storage. A mutation that does either is listed in the piece that converts it, and its errors after that point carry no `saved`.

### 6.6 Batches

- **Independent items:** the outer method has no transaction. Each item calls a method with its own new one, as `createScheduledGames` does.
- The runner opens a tracker of its own for each item, inside the request's. A refusal becomes the item's member through the same `switch` as in 6.3. Any other exception becomes `ItemFailedError` and is logged with the reference:

  | The item's tracker says | The exception | Outcome |
  |---|---|---|
  | Nothing committed | On the `UNAVAILABLE` list | `NOT_SAVED_TEMPORARY` |
  | Nothing committed | Any other | `NOT_SAVED` |
  | Committed, or unclear | Any | `UNKNOWN` |

- When the item's method returned normally, the item is a success with its id, whatever happens while its details are loaded.
- An optimistic lock lost in one item is `NOT_SAVED_TEMPORARY`. The other items are not affected. Shown with a batch of six mixed items.
- **There is no shared runner that takes "the code for one item".** Handed over as a lambda, that code would hide its refusals from the compiler and from the tests (8.2). Each batch has its own small runner class whose `try` contains the call to the item's method. What is shared is what stands around it: the tracker's scope, and one method that turns an exception and a tracker into the item's member.
- The runner catches `RejectionException`, then `RuntimeException`. Never `Exception` or `Throwable`.
- **One save:** one transaction. Rows are refused by exception, so any refusal undoes everything. No catch per row.
- A test allows catching a refusal only in classes marked as batch runners, and refuses a transaction on their outer method.

### 6.7 Repeating a request safely

`logGame` already does this: the caller sends a request id; a unique index refuses the second insert; after the rollback the controller reads the first game and returns **success**. The statistics save (B6) needs the same.

- It gets a named place: a method of the service layer **without** a transaction. It calls the saving method, catches the failure of that one named index, and returns the earlier result in a new transaction.
- It is the only place where a broken database constraint is caught. Everywhere else a constraint a person can hit is checked before writing, under a lock; one that breaks anyway is `INTERNAL_ERROR`.
- An id used by someone else, or for another game, is `REQUEST_ID_REUSED`.
- Request ids for all mutations are left out. These two are the ones where doing it twice hurts most and cannot be seen at once.

### 6.8 The experiments: results

| Spike | Result | What it changed here |
|---|---|---|
| **S1** The wrapper and the rollback | Proven | How the wrapper is built, when a mutation is converted (6.3); the setting (6.1); limits on reads throw (3.3) |
| **S2** Masking and the reference | Proven, except that a refused socket cannot carry a reference | 4.2, 4.3 |
| **S3** Sockets with a bad token, server half | Proven | An unchecked token gets its own close code (5.1) |
| **S3**, client half | Proven, with four changes | Forced tokens, a callback that does not throw, the client's own count, a time limit for the acknowledgement (5.2); the state comes from the client (5.3) |
| **S4** Falling behind | Proven for a reader that starts reading again; otherwise the connection drops | 5.1, 5.2; chat and notifications lose events today |
| **S5** Anonymous is `UNAUTHORIZED` | Proven, after one wrong attempt | The rule in 4.1 |
| **S6** The two tests on compiled code | Proven | A rule against lambdas, a stricter rule on catching (8.2) |
| **S7** Forcing a new token after a 401 | Proven. Two at once fail when a refresh token works once, unless the renewal is shared | The three rules on renewing (7.6) |
| **S8** Was anything saved | Proven; the broken connection was simulated | The tracker and its table (6.5) |

The versions tested are Spring Boot 4.2.0, Spring for GraphQL 2.1.0, graphql-java 26.1, Next.js 16.5.3, Better Auth 1.7.30 and `graphql-ws` 6.5.0; the kept tests (10.3) repeat the proof after an upgrade.

### 6.9 Logs

**The size.** 178 log statements in 77 files; 109 are debug or trace. By text search, roughly 125 of them print something that looks like an id: about 50 at levels production shows, about 76 below. The search has false hits. Every line also carries the user's number through the log pattern. The rate limiter warns with its whole key (caller's and target's number), and the short-name service prints group and league names.

| Question | Today | After |
|---|---|---|
| What happened in this one request? | Search the request id, inside GraphQL only | Search the reference, everywhere |
| What did this person do today? | Search their number | **Not possible.** They must give a reference or a time |
| Why does it say "not found"? | Not in the production log | An info line with the real reason (D5) |
| Which game was it? | Often printed | **Not possible from the log.** Reproduce it, or ask the person |
| Is something going wrong more often? | Nobody can see | Counters |

- **A refusal is logged at info**: error type, reason, operation, reference, and for "not found" whether it was hidden or missing. No id.
- **Counters** by operation and by classification or error type, with no other label.
- The user's number leaves the pattern. The rate limiter logs its kind only.
- **The check:** in integration tests the database numbers start in a reserved high range, and names and addresses carry a mark. A log listener fails any test whose log output contains either. It covers every line the tests run, with all levels switched on; a line no test runs is review only.

### 6.10 The three advice classes, at the end

| Today | After |
|---|---|
| `GraphQLExceptionAdvice` | Sign-in by the rule in 4.1, the `UNAVAILABLE` list, and `BAD_REQUEST` for reads. No method reads an exception's text |
| `SpringSecurityExceptionHandlerAdvice` | Kept for 4.4: fixed types and titles, `WWW-Authenticate`; a missing token stays 403; its own answer when a token cannot be checked |
| `DefaultExceptionHandlerAdvice` | Kept as the last resort: 500 problem with a reference |

---

## 7. Client implementation

### 7.1 One result

```ts
type NotCompleted =
  | { kind: "signedOut" }
  | { kind: "unavailable" }
  | { kind: "failed"; reference: string | null };

export type ReadResult<TData> = { kind: "data"; data: TData; complete: boolean } | NotCompleted;

export type MutationOutcome<TSuccess, TError> =
  | { kind: "ok"; value: TSuccess; complete: boolean }
  | { kind: "rejected"; error: TError }
  | { kind: "refused"; reason: "notAccepted" | "notAllowed" | "notFound"; reference: string | null }
  | { kind: "unknown"; reference: string | null }
  | NotCompleted;
```

`rejected` is a typed refusal. `refused` is one that came as a general error. Its reasons `notAllowed` and `notFound` exist only for mutations that are not converted; piece 15 removes them. `notAccepted` stays.

**A read looks at the errors before the data.** An error at the path of the requested field means that field was not loaded, also when an empty list stands beside it (3.3). Looking only for null would show "no games" for "you are signed out".

How a mutation's answer is read, first match wins:

| Answer | Outcome |
|---|---|
| The success type is there | `ok`; `complete` is false when there are errors beside it |
| An error type is there | `rejected` |
| HTTP 401; nothing ran | Renew the token and send again, once (7.6). The renewal is refused, or a second 401: `signedOut`. The renewal fails through an outage: `unavailable` |
| No data, `UNAUTHORIZED` | `signedOut` |
| HTTP 400 with a GraphQL body: refused before anything ran | `refused(notAccepted)` |
| HTTP 503 with a problem body: refused before anything ran | `unavailable` |
| No data, `BAD_REQUEST` with `saved: false` | `refused(notAccepted)` |
| No data, `FORBIDDEN` with `saved: false` (old mutations) | `refused(notAllowed)` |
| No data, `NOT_FOUND` with `saved: false` (old mutations) | `refused(notFound)` |
| No data, `INTERNAL_ERROR` with `saved: false` | `failed` |
| No data, `UNAVAILABLE` with `saved: false` | `unavailable` |
| **Everything else**: no `saved`, no answer, timeout, an HTML page from a proxy | `unknown` |

| Outcome | The person sees | The form |
|---|---|---|
| `ok`, complete | The new state | Closes |
| `ok`, not complete | "Saved. Reload to see it." | Closes. Save is **not** offered again |
| `refused(notAccepted)` | "Not saved. Something in this was not accepted." | Stays open; Save is on |
| `refused(notAllowed)` | "Not saved. You can't do this." | Stays open; Save is off |
| `refused(notFound)` | "Not saved. This no longer exists, or you can't see it." | Stays open; Save is off |
| `unknown` | "We don't know whether this was saved. Reload to check." | Keeps its content; Save stays off until the reload. No automatic repeat |
| `failed`, `unavailable` | "Not saved.", then "Something went wrong" or "Try again in a moment" | Stays open; Save is on |

**There is no moment in which the client says something false.** Both halves of piece 1 land together: from then on the server marks `saved: false` for old and new mutations, and the client has a row for every classification it can still meet (4.1). Before piece 1 the client is as it is today.

Statistics and `logGame` are the exception for `unknown`: they carry a request id, so the same request is safe to repeat, and the grid does so.

An item of a batch is read the same way: its success type, a typed refusal, or `ItemFailedError` with one of three outcomes. A `switch` over `outcome` ends in `satisfies never`, so "unknown" cannot be forgotten.

A server action passes the outcome to the browser as it is. `error` holds a type name, codes, limits and the caller's own ids.

### 7.2 Selecting errors

```graphql
fragment ErrorFields on Error { __typename }

fragment InputViolationsFields on InputViolationsError {
  violations { path code min max earliest latest }
}
```

Each operation selects `...ErrorFields` plus the specific fields it uses. A lint rule refuses `message` on `Error` and on every type that implements it. The lint setup already loads the schema, so an unrelated field of the same name is not affected.

### 7.3 Exhaustive, with a default

- The generator gives each union's exact members, so a `switch` over `error.__typename` ends in `satisfies never`. A new member breaks the build after a schema sync.
- At run time the same branch returns the generic text: an older open tab must survive a newer server.
- The seven shared types have one shared handler. A screen writes only the cases it wants to phrase itself.

### 7.4 From type and code to text

```ts
const violationKeys = {
  REQUIRED: "errors.violation.required",
  TOO_LONG: "errors.violation.tooLong",
  // ...
} satisfies Record<ViolationCode, MessageKey>;

const keyFor = (code: string): MessageKey =>
  Object.hasOwn(violationKeys, code) ? violationKeys[code as ViolationCode] : "errors.violation.other";
```

- `Record<ViolationCode, ...>` makes the compiler refuse a code without a text. `keyFor` covers a code this build does not know. All lookups go through one helper; a unit test gives it an unknown code.
- The same pattern covers `NotAllowedReason`, `NotFoundSubject`, `ReadOnlySubject`, `ItemFailureOutcome` and the list of error types.
- `MessageKey` comes from the types next-intl derives from the message file, so a missing sentence fails the build too.
- Texts live in one `errors` group. A screen may override a sentence with its own key. `upload-errors.ts` already works this way and becomes part of it.

### 7.5 Forms

- One helper takes the violations and marks TanStack Form fields by path. Paths equal the form's field names where the form mirrors the input; otherwise the form passes a small map.
- A violation whose path matches no field goes to the form's summary, so nothing is lost.
- Focus moves to the first marked field; the summary is announced.
- Fixed limits come from `limits.generated.ts` (3.3). The server stays the authority.

### 7.6 Sign-in and retries

**The token helper says which case it was.** Today it throws for an outage, but returns null both for "no session" and for "renewal refused", and signs the person out when the token is empty. It becomes:

```ts
type TokenResult = { kind: "token"; token: string } | { kind: "noSession" } | { kind: "unavailable" } | { kind: "refused" };
```

| Situation | Client |
|---|---|
| No session, and the action needs one | `signedOut`, without sending the request |
| No session, public read | Sent without a token |
| Session, but the token cannot be fetched or the sign-in service times out | `unavailable`. **Never sent anonymously, never signed out** |
| Session, but the sign-in service refuses to renew it | `signedOut` |
| `me` is null, no errors | Signed out |
| `me` is null with `UNAUTHORIZED` | Signed out. Until piece 2 this is how "signed out" arrives, because `me` cannot be null without an error before that |
| `me` is null with any other error | Keep the session; show "could not load" |
| HTTP 401 in a server action or route handler | Force a new token, repeat once. The request is sent at most twice. Safe for a mutation: it was refused before anything ran |
| HTTP 401 while rendering a page | One redirect through a route handler that renews the token and comes back, marked so that it happens once. Still 401: `signedOut`. This should be rare, because the proxy step renews tokens before each page |
| HTTP 403 or 503 with a problem body | Never signed out |
| `signedOut` on an action | Keep the form's content; open the sign-in prompt; return to the same page |
| `unavailable` on a read | A retry button; no automatic loop |

The prompt opens sign-in in a separate window, started by the person's click, so that a page with unsaved input keeps it.

**Forcing a new token** (proven, S7). The ordinary call has no way to force one. `auth.api.refreshToken` with the account cookie always renews, and stays closed to the browser. The plugin that tells a refusal from an outage must cover it too, or a refusal would look like an outage.

1. **One renewal at a time per refresh token.** Everyone who holds the same refresh token gets the same result, also for 30 seconds afterwards, because late requests still carry the old cookies. Failures are not kept. The five-second limit is inside the shared call, so nobody joins one that hangs. This covers the ordinary renewal at expiry as well.
2. **After a renewal the cookies are read through `cookies()`, never `headers()`.** The request's headers keep the old ones for the rest of the action and the render behind it.
3. **A page render never renews.** It cannot write cookies, so the new tokens would be lost and the old refresh token used up. The helper finds out by trying to write a cookie, **before** it renews. A flag passed by the caller could be forgotten; the price of the attempt is one more render after an action that met a 401. The experiment guarded the forced renewal; piece 1 also covers the ordinary one, which a render can set off when the proxy step could not renew.

**The limit of rule 1: one server process.** The proxy step and the app may be separate bundles with separate memory, and several processes certainly are. Nothing here covers them. The consequence depends on the identity server:

| A refresh token there | Without sharing, across processes |
|---|---|
| May be used again | Harmless: two renewals, both succeed |
| Works once | One of two simultaneous requests is wrongly told to sign in. A renewal that takes longer than five seconds but succeeds there also costs the session |

So with one-time refresh tokens, more than one process would need a store that all of them share. That is not built. How the real identity server is set is in no repository and must be looked up ("Revoke Refresh Token" in the realm).

Two places called `signOut` by themselves. The loader of the current user now does so only when the answer says "not signed in" (on `main` since 2026-12-22). It still accepts `FORBIDDEN` for that, because the backend sends it today; piece 1 removes that together with the backend half. The token helper's sign-out on an empty token goes in piece 1.

### 7.7 Pages and parts of pages

| What failed | Shown |
|---|---|
| The thing the page is about is null, no error | "Not found" page |
| The same with an error | Error page with "Try again" and the reference |
| One part | The page, with "Could not load" in that part |
| A client-side transition | The old page stays; a toast |

### 7.8 What disappears

The hand-written classification enum becomes a parser for the five values, plus `NOT_FOUND` until piece 15. A value it does not know is read as `INTERNAL_ERROR`. `hasUnauthorizedError`, `isAuthorizationError`, `MutationError.message`, the English literals in server actions and the never-matching `UserBlockedYouError` branch are removed.

### 7.9 Tests

- `answer(SomeDocument, ...)` stays the only way to mock. Data is typed, so an impossible error does not compile.
- Factories: `notFound("GAME")`, `violations([{ path, code }])`, and for the other channels `signedOut()`, `unavailable()`, `internalError()`, `unknownOutcome()`, `expiredToken()`, and `oldRefusal("FORBIDDEN")` until piece 15. A refused list comes with its empty list beside the error.
- Each factory builds the exact wire format of section 4. The backend's format tests use the same example files; a copy comes over with the schema sync.
- One browser test per row of the outcome table in 7.1, per row of 7.6 and per state of 5.3.

---

## 8. Enforcement

### 8.1 Backend, from the schema

| Check | Rule |
|---|---|
| Every mutation returns `<Mutation>Result!` with a success type of the right name; extra success types are listed with a reason | R2 |
| Every other member implements `Error`; no `Error` type is used as a field type; `ItemFailedError` only in item unions | R4 |
| `Error` has only `message`; error types carry no other `String` | R6, R7 |
| The set of error types and of `ViolationCode` values equals the list in the test | R5 |
| Members expected by 3.5 are present, or the mutation is listed with a reason | R1, R8 |
| Every enum value and every specific error type has a description, except the two subject enums | R6 |
| Every root query field is nullable, or is listed with a reason | R9 |
| Non-null fields of a `...Response` and of an item's success type are plain values without a resolver; statistics rows are listed with their reason (3.6) | R21 |
| Every text and list field of a converted operation's input has a `@limit`, or is listed with a reason. A union whose mutation has a `@limit` contains `InputViolationsError` | R22 |

### 8.2 Backend, from the code

| Test on the compiled code | Rule |
|---|---|
| Only the error package builds `GraphQLError` and `ProblemDetail` | R12, R15 |
| No `getMessage()` on an exception in controllers, advice or converters | R13 |
| The framework's denial exception is created only in the permission helpers | R8, R10 |
| Refusals are caught by name only in batch runners, replay methods and controllers not yet converted | R3, R17 |
| **No `catch (Exception)` or `catch (Throwable)` around a call that announces a refusal, also not in those places.** It would swallow refusals without naming them | R3 |
| A caught refusal is never thrown on as something else | R3 |
| **No call to a method that announces a refusal inside a lambda or as a method reference**, unless the lambda itself catches it | R3 |
| **No method announces `RejectionException` itself, `Exception` or `Throwable`** | R3 |
| No refusal in the `throws` of a read, nested resolver, batch loader, listener or job; they call only `findVisible` or `findForSystem`. `resolveUrl` is the one read on the list | R3, R9 |
| Constructor values of refusals contain no `String`, checked through records and lists | R7, R14 |
| No setting that keeps a transaction after a refusal (`noRollbackFor`), and no transactions built by hand outside a listed place | R3 |
| No constraint annotation on the input class of a converted operation | R22 |

**Why the lambda rule.** The compiler refuses a refusal inside `forEach`, `map`, `ifPresent` and `runAsync`. But Spring's `ThrowingFunction` and its relatives, and Java's `Callable`, accept one: the method around it need not announce it, and the refusal arrives wrapped in another exception. *Creating* a refusal in a lambda, as in `orElseThrow(() -> new NotFoundException(...))`, stays allowed.

During the change these cover what is converted; the rest stands on lists that may only shrink.

### 8.3 Declared equals returned

| Direction | Checked by |
|---|---|
| **Everything thrown is announced**, from the deepest helper to the controller | The Java compiler, with the lambda rule of 8.2 |
| **The union says the same as the controller's `throws`** | A test reads each controller method's real `throws` clause and compares it with the error members in the schema, both ways. `InputViolationsError` is also expected when the input has a `@limit`. An item's union is compared with what is announced by the calls inside the runner's `try` |
| **Everything announced has code behind it** | A test starts from the places that **create** a refusal and follows the calls upward, stopping at a `catch`. Two methods that announce it only because they call each other therefore fail. An interface announces exactly what its implementations do together |

- **Both work on compiled code, and cost about a second** (S6): reading 1,906 classes takes two seconds, which an existing test already does and can share; the comparison of 154 mutations takes 0.1 seconds, following the calls about half a second.
- They have met one prototype mutation and made-up failure cases, no real one. Piece 5 is the first real test of them.
- **Mocks cannot satisfy them.** The tests read the compiled classes, not a run. A mock also cannot throw a checked exception that the method does not announce.
- **What they do not find:** code that is there but can never be reached because its condition is never true; a call through reflection; a refusal stored in a field. Behaviour tests of each family cover the important cases.
- **They do not check which enum value a mutation can return**, only which type. That is the price of shared types (D14).

### 8.4 Behaviour tests

- **Hidden equals absent, per operation.** The cases are generated from the schema: every mutation, every root read and every subscription whose input holds an id. Each runs with an absent and a hidden target, and the full answers are compared after replacing the id. Each runs again with invalid input, and again with the hidden target locked by another connection and a short lock timeout. An operation without a case fails the build, or stands in a list with a reason (organizations and accounts are public).
- **Blocking:** the table in 2.4 as a table-driven test, with a missing account as a fourth column.
- **Rollback:** a refusal after a write leaves no row. A full integration test.
- **Masking:** an exception whose text holds a marker is thrown in a mutation, a read, a field, a batch loader, a subscription field and a stream, on a plain route, and before security. The marker must not be in the answer or the log.
- **`UNAVAILABLE`:** one test per row of the list in 4.1.
- **Saved or not:** the rows of 6.5 and 6.6, for a converted and an unconverted mutation.
- **Limits:** the four rows of 3.3 (omitted, null, list, nested), for a mutation and a read.
- **Logs:** marked test data, 6.9.
- **Format:** status, content type, headers and body for every row of 4.4, against the example files.

**Slice tests prove less than they seem to.** They do not enforce `@PreAuthorize`, because method security is switched on only in the full security configuration; the ones that expect `UNAUTHORIZED` pass for another reason. They have neither the wrapper nor the rollback setting. Piece 1 gives the shared base class for controller slices a small configuration that switches method security on; piece 5 adds the wrapper to it. Rollback is tested in full integration tests only.

### 8.5 Client

| Check | Rule |
|---|---|
| ESLint: no `message` selected on an `Error` type; `__typename` on every union | R7, R19 |
| ESLint: no reading of a response's `errors` outside `src/lib/graphql/` | R7, R12 |
| ESLint: `signOut` is imported only by the sign-out button and the one session helper | R20 |
| ESLint: no number literal as a limit in a form's schema | R22 |
| Compiler: text maps are complete; each `switch` ends in `satisfies never`; `unknown` and `ok` without `complete` must be handled | R6, R19, R21 |
| Unit tests: response reader, an error beside an empty list, token result, the three rules on renewing, unknown codes, resubscribe with a fake clock | R9, R18 to R21 |
| Type check against the backend's schema, as today | All |

Files not converted yet stand on a list that may only shrink. The list also gives the number of places that still show server text.

### 8.6 What only review can check

| What | Why a machine cannot |
|---|---|
| The channel for a new failure (R1) | It depends on what the person can do about it |
| Whether a new type is earned (R5) | A judgement; the test only makes it visible |
| "May act", then rate limit, then state, inside a service (R8) | The order has no effect a general test can see. "May see" first **is** tested |
| Which kind of batch it is (R17) | A product question |
| Ids in log lines that no test runs (R14) | The test sees only what runs |
| A second, different limit inside a service, and that a form imports the right one (R22) | The number has no name a tool could compare |
| A write outside a transaction or in another system (R21) | The tracker cannot see it (6.5) |

---

## 9. The audit's ten inconsistencies

| # | Inconsistency | Rules | Piece |
|---|---|---|---|
| 1 | Signed out looks like a denial | R1, R12, R15 | 1 |
| 2 | Any failure of `me` signs the person out | R9, R20 | Fixed (12), completed in 1 |
| 3 | Server text reaches people | R7, R13 | 1 for general errors; 5 to 14 per family |
| 4 | Two styles for a denial | R1, R8 | B6 for statistics; 5 to 14 |
| 5 | Mutations break their own contract | R3 | The known bugs now (12); the rule in 7, 10, 12 |
| 6 | Existence leaks | R8, R9, R10 | 2 for reads, 5 to 14 for mutations |
| 7 | Ordinary mistakes are internal errors | R1, R3 | 5 to 14 |
| 8 | One input rule in two channels | R11, R22 | B6 for statistics; 5 to 14 |
| 9 | Dead and missing members | R3 | 5 to 14 |
| 10 | Live updates fail silently | R18 | C3a for games; 3 |

---

## 10. The work in two tracks

### 10.1 The grid track

| Order | Grid piece | What it takes from the framework |
|---|---|---|
| 1 | **B7c**: every game change publishes an event | Nothing |
| 2 | **B7d**: three races in game invitations and livestreams (section 12). C4b does not depend on it | Nothing |
| 3 | **B5**: remove the ten single-player saves | Nothing |
| 4 | **B6**: whole-team save with rules and safe retries | **T, the shared types** (10.2) |
| 5 | **C3a**: live grid, resubscribes on an error. Can run beside 2 to 4 | Writes the shared subscription wrapper in its final form (5.2) |
| 6 | **B7b with C3b**: statistics events, `StatCategory` | Nothing |
| 7 | **C4a**: saving, the queue, the save route | **Piece 1**, for the sign-in prompt; the client half of T |
| 8 | **C4b: people can enter statistics again** | Nothing |
| 9 | C4c, then C4d (needs B8), then C5 | Nothing |
| any | C3c after C3b; B8 after B7a, and before C4d. Neither is needed for C4b | Nothing |

**When statistics can be entered again:** when C4b lands. **Until then nobody can enter statistics.** The framework adds one landing in front of it: piece 1, before C4a. A grid that keeps unsaved values must be able to ask for a sign-in without losing them, and that prompt belongs to piece 1.

### 10.2 T: the shared types

D11, D12 and D14 are decided, so the shape of the statistics unions is fixed. T is not a landing of its own. A type nobody uses would be dead weight, so each half lands with its first user:

| Half | Lands in | Content |
|---|---|---|
| Server | The first commit of **B6** | In the schema: `InputViolationsError`, `InputViolation`, `NotFoundError`, `NotAllowedError`, `ReadOnlyError`, and their enums with the values statistics use. In Java: one record each, with a fixed `message`. A test for the shape of these types (8.1, the rows for R4, R6, R7) |
| Client | **C4a** | The shared handler, the text maps with their fallback, the `errors` texts for these four types and codes. `MutationOutcome` and its reader (7.1) are there from piece 1 |

**B6 is built on today's mechanism, and the later conversion does not touch its answer.** Read in the code:

| Question | Today | In B6 | In framework piece 6 |
|---|---|---|---|
| How does a refusal leave the service? | Unchecked exceptions: not found, wrong sport, read-only, invalid input, denied | The same exceptions; the one for invalid input carries a list of violations | Checked refusals of 6.2 |
| Does a refusal undo the save? | Yes, an unchecked exception rolls back | The same | The same, by the global setting |
| Who builds the union member? | The controller, in a `try/catch`, and returns `Object` | The same `try/catch`, with the new records. It also catches the denial, which escapes as `FORBIDDEN` today | The wrapper; the `try/catch` goes |
| Hidden and missing game | Already the same answer | The same, as `NotFoundError(GAME)` | The same; "may see" also moves in front of the lock |
| Upper limit of 200 rows | A constant, `TOO_MANY` | The same code, path and `max` | `@limit(maxItems: 200)`; the answer is equal |
| **The union in the schema** | Old types | **Final** | **Unchanged** |

A test pins it: B6's integration tests for each refusal compare whole answers, and piece 6 must pass them without a change.

If B6 lands before piece 1, it has no `saved: false` yet, and an anonymous caller still gets `FORBIDDEN`. Nobody can meet either: no screen saves statistics before C4a, and piece 1 is there by then.

**What changes in the grid's design:** the SDL of its section 7.1 and the names in 7.2, 7.4 and 8.3, by the table in 3.4. Its flow, its queue and its retry rules stay. In 7.4, one row is added: a 401 or `UNAUTHORIZED` is "sign in", not "try again".

### 10.3 The framework track

Sizes are numbers of mutations. There are 154 today. B5 removes 10, and the pieces below add up to the remaining **144**.

| Piece | Backend | Client | Size |
|---|---|---|---|
| **0. Experiments** | Done | Done | None left |
| **1. General errors and HTTP** | Reference filter; masking, **on the socket too**; the tracker and `saved: false` **for all mutations**, with the early flush measured; problem details, 503 for a token that cannot be checked; `UNAUTHORIZED` by the rule in 4.1; the `UNAVAILABLE` list; one mutation per request; counters; method security in slice tests | The outcome type and its reader (7.1), used by every mutation; errors before data in reads; **sign-in prompt**; token result, 401 renewal with its **three rules** (7.6); own words for every general error | No mutations |
| **2. Reads** | `findVisible`, `findForSystem`; hidden equals null; nullable roots and separately loaded fields; `me` nullable; **`@limit` with its component, for read inputs and page sizes**; cursors | Pages show partial data; "could not load" notes; paging; generated limits | No mutations; root fields and the 10 nested ones the audit names |
| **3. Live updates** | **Lands together with its client half.** Refuse a bad token, close 1013 for an unchecked one, empty `connection_ack` if not already fixed; **a buffer per subscriber, and a first event, in the chat and notification publishers**; one resolver that names "fell behind" | Chat and notifications move to C3a's wrapper; the rows about closes and tokens; the client's own count for lost connections; the time limit for the acknowledgement; "not live" component | 3 subscriptions |
| **4. Logs** | 178 statements in 77 files read, about 125 changed; pattern; marked test data | None | No mutations |
| **5. Core of the typed part, with people and uploads** | The rollback setting, refusal classes, wrapper, `requireVisible` and its companions, the tests of section 8. User, follow, preferences, notifications, calendar token; request, confirm and delete a file. **Biography and display-name limits** | The remaining shared types and texts, form helper, lint rules, factories; the people and upload part of typed piece 8 | 16 |
| **6. Statistics, inside only** | Refusals and wrapper instead of `try/catch`; `@limit` on the inputs. **No answer changes** | Limits imported instead of typed | 10 |
| **7. Chat** | Chat rooms and messages; group chat by 2.4 | Typed piece 7 | 10 |
| **8. Game media** | Links, livestreams, `resolveUrl` | The rest of typed piece 8 | 7 |
| **9. Games** | Create, change, lifecycle, editors, log, issue | Result handling of typed piece 6 | 13 |
| **10. Rosters and game invitations** | Participants, team instances, invitations; one transaction per invited person; blocking withdraws game invitations | The same | 17 |
| **11. Leagues** | Organization, league, season; random address part; adding across a block | No screens yet | 18 |
| **12. League play** | Teams, players, schedule, results | No screens yet | 22 |
| **13. Groups** | Groups, series, attendance; random address part; adding across a block | No screens yet | 23 |
| **14. Invitations and links** | Invitations, invite links; block checks; the rest of the e-mail removal (D7) | No screens yet | 8 |
| **15. Clean up** | Remove the old types, `AuthorizationError`, `NOT_FOUND`, `FORBIDDEN` for mutations, the old lookups and advice; correct the written guidance | Remove the two old `refused` reasons, old helpers and lists; correct the guidance | No mutations |

**Order:** 1 (before the grid's C4a), 2, 3, 5, 7, 8, 9, 10, then 11 to 14, then 15. **Piece 4** can go beside anything once piece 1 has landed. **Piece 6** can go any time after 5 and B7b.

**What the experiments moved:** masking on the socket goes from piece 3 to piece 1, because one interceptor does both. Nothing else changed place.

**Tests to keep from the spike branches**, in the piece that adopts them:

| Piece | Tests |
|---|---|
| 1, backend | `S5AnonymousSpikeTest`; `S1ControllerSliceSpikeTest.WithMethodSecurity`; `S8CommitKnownSpikeTest` with `LosableCommits`; `S2MaskingSpikeTest` without `s2_socket_today_aRefusedToken_isAccepted` |
| 1, client | From `s7-forced-renewal.test.ts`: S7.1, S7.2 and S7.4 whole, S7.3; without the tests that switch sharing off. With them `next-request.ts`, and in the identity server's stub the `singleUseRefresh` option and the repair of its token numbers |
| 2 | The read cases of `S1RefusalToMemberSpikeTest.s1_9_*` |
| 3, backend | `S3RefusedTokenSpikeTest` without the two tests about the subscription limit; `S4FallenBehindSpikeTest` `s4_1_aGameFollowerThatFellBehind_*` and `s4_2_*`, and the three `s4_3_today_*` with their expectation turned round; `StallableSocket` |
| 3, client | From `s3-socket.test.ts`: all that use the prototype client, and as guards for upgrades "the library gives up at once", "is released" and "ends the subscription for good"; `fake-server.ts` |
| 5 | `S1RefusalToMemberSpikeTest`: `s1_3_*` first of all, then `s1_1_*`, `s1_4`, `s1_5`, the rest of `s1_9_*`; `S1WithoutTheModulithTaskDecoratorSpikeTest.s1_7_withoutIt_theWrapperStillLogsBoth_*`; `MutationContracts`, `RefusalFlow`, `CaughtRefusals`, `RefusalFixtures` with `s6_1_*` to `s6_4_*` |

Each piece is verified by the checks of section 8 for what it converts, and by the existing tests for what it does not.

### 10.4 Where the two tracks touch

| Point | Rule |
|---|---|
| **Piece 1 and C4a** | **Piece 1 lands first.** It writes the outcome type, the reader and the sign-in prompt; C4a uses them and adds the handler and texts for its four error types |
| C3a and piece 3 | C3a writes the wrapper; piece 3 extends it. If piece 3 were first, C3a would use it as it is |
| B6 and piece 5 | Piece 5 adds the rest of the types and the wrapper. Statistics pass through it unchanged (6.3) |
| Same files | Pieces 2, 3 and 6 wait while a grid piece works on the game services (B7c, B7d), the game subscription (B7b, B8) or the statistics package (B5, B6, B7b). **There the grid piece always goes first** |
| Test machine | Only one backend test run at a time. The grid's run goes first |

### 10.5 Why `main` is right after every piece

| Risk | How the cut avoids it |
|---|---|
| The client mislabels a failure of an unconverted mutation | From piece 1 on every classification an old mutation can produce has an outcome and words (4.1, 7.1), and the server marks what is certain. Both halves land together |
| **The server closes sockets with 4401 while the client still treats that as final** | The two halves of piece 3 land together. With the server half alone, one refused token would end live updates for good, where the client goes on as anonymous today |
| Anonymous callers get `UNAUTHORIZED` while the client still looks for `FORBIDDEN` | The loader of the current user already accepts both |
| The wrapper turns an unconverted mutation's bad request into an internal error | The wrapper acts only on converted unions (6.3). A test sends one bad input to an unconverted mutation and expects today's answer |
| A lookup that now raises a checked refusal is used by a read or a listener | It never is: they moved to `findVisible` and `findForSystem` in piece 2, before the refusals exist (6.4) |
| Another shared helper starts raising the new refusals while an unconverted mutation still calls it | The compiler stops the build until that mutation's controller catches it and returns today's answer (6.3). Its existing tests must pass unchanged |
| A union changes twice | `InvalidInputError` keeps its shape for old unions; converted ones use `InputViolationsError`. Statistics change in B6 and not again |
| `StaleWriteError` loses its two fields while other unions use it | Done once, in the first of pieces 11 to 13. All six unions belong to leagues and groups, and no client selects the fields |
| A mutation returns a nullable object that the client expects | `...Response` types change with their family, in the same landing as the client. Nested fields change in piece 2, before any of them |
| A client refuses a schema it does not know yet | Both halves of a piece are checked against each other and landed together, as the grid's pieces already are. B6 has no client half: no client document selects a statistics save today |

**Does each piece compile on its own?** Checked by reading the callers:

| After | State of the code |
|---|---|
| B6 | New records beside the old ones; only the statistics controllers use them |
| 1 | No type moves. New filter, masking, tracker and listener. Some existing tests change (section 13) |
| 2 | Reads, event fields and listeners call the two finders. The old lookups keep their signature for mutations |
| 3, 4 | No signatures change, apart from the token helper that now tells "bad" from "not checked" |
| 5 | Checked refusals appear only in people and upload services, and in helpers whose callers the compiler lists |
| 6 to 14 | One family at a time, by the same rule. A lookup loses its old throwing form when its last mutation has moved: the chat lookup in 7, the game lookup in 9 |
| 15 | Only removals. The build shows anything still in use |

### 10.6 Two styles side by side: how long, and is it a staged rollout?

`main` holds two styles from B6 until piece 14. For actions that have a screen, it ends with piece 10.

It is not a staged rollout. No action ever offers both styles; no old field or type is kept for a client that has not caught up; nothing is switched on later. The only old thing left is an action that has not been rewritten, answering as it did before. The price is the extra `catch` in some unconverted controllers, and two outcomes in the client that piece 15 removes. The alternative is one change of 144 actions in both repositories, which nobody can review properly.

Pieces 11 to 14 have no screens and need no client half. They are the cheapest and can fill any gap.

### 10.7 Interaction with other queued work

| Work | Effect |
|---|---|
| Typed piece 6 | None now. Pieces 9 and 10 change its result handling once |
| Typed pieces 7 and 8 | They wait for piece 5 (D8); done first, they would be done twice |
| Biography and display-name limits | In piece 5, as the first mutation with `@limit`. Its union has other old members, so landing it alone sooner would change that union twice |
| Backend visibility work | Independent, but touches the same classes. Not beside pieces 5 to 14 in the same package |

---

## 11. The decisions, and what was turned down

All decided on 2026-12-22 as recommended.

| # | Decided | Turned down | Why |
|---|---|---|---|
| **D1** Saved, but cannot be shown | Two messages: "Saved. Reload to see it." and "We don't know whether this was saved. Reload to check." | One message for both: "This may have been saved" | Vague even when we know |
| **D2** After a block | What creates distance works, what creates contact does not | "This person does not exist" for every action | A blocked person could then not block back |
| **D3** Contact that is not checked today | A block stops all of it: league and group invitations and direct adding (another admin who is in no block with the person still can), older invitations, new group chats | An exception for leagues and groups | One promise that holds everywhere: a block means no contact |
| **D4** Address of a group or league | Name and a random ending | Only random | A link says what it is about. Anyone who sees the link can read that |
| **D5** Reason of a refusal in the log | Yes, with the reference and the action, without who or which thing | No | We can answer "why does it say it doesn't exist?" |
| **D6** Reference on unexpected errors | Shown, small, with a copy button | Only in the browser's console | Without people's numbers in the log it is the only direct way to match a report |
| **D7** Inviting by e-mail address | Removed until e-mail exists | Building e-mail now, which is a feature of its own | It always fails today and no screen offers it |
| **D8** Place of the framework | Beside the grid; typed pieces 7 and 8 wait for piece 5 | After the grid, or after the whole upgrade | Double saves, false sign-ins and silent live pages are fixed soonest, and nothing is built twice |
| **D9** Limits | Written once in the schema, for fixed limits on fields (3.3) | Typed in both programs, with a test | One place to change |
| **D10** How the server reports a refusal | Checked exceptions (6.1) | Results as values; ordinary exceptions | The compiler does most of the checking, and deep helpers stay simple |
| **D11** Shape of errors | Typed members of the answer | A list of errors in the answer | The compiler knows each action's failures. `violations` brings back "several at once" |
| **D12** "Not allowed" | In the answer | A general error | A role can change while a page is open, and the page can explain it in place |
| **D13** A read that finds nothing | Empty | A typed "not found" | Hidden and missing are equal by construction |
| **D14** Types | 24, shared | One per situation, 109 | One handler and one text per kind |
| **D15** What may be empty | As in 3.6 | As little as possible | One failing part leaves the rest of the page |

**The size of D7.** Given up: inviting someone who has no account by typing their address. What remains: inviting people who have an account, and an invite link. In the code, two inputs lose the field; four mutations change (`sendInvitations`, `addLeagueMember`, `addGroupMember`, `addOrganizationAdmin`); the output `Invitation.email`, its column, the lookup by address and the acceptance by a verified address go.

---

## 12. Bugs found on the way

The first group was found by reading. Bugs marked "seen" were reproduced in an experiment or a stress run.

| Bug | Where | When |
|---|---|---|
| **`connection_ack` sends the access token back to the client** that sent it. No reason for it | Socket interceptor | **Fix regardless**: an empty payload |
| `sendInvitations` allows 200 people, but its limiter holds 10 units and takes one per different person. **More than 10 always fails**, however long you wait. No screen uses it | `InvitationServiceImpl.java:82, 163, 182-183`, `LeagueRateLimiter.java:48-55` | **Fix regardless.** Count one unit per request |
| The same limiter's key holds the owner's number without its kind, so a league and a group with the same number share one limit | `InvitationServiceImpl.java:183` | **Fix regardless**, with the one above |
| `updateChatRoomMemberRole` returns a type that is not in its union, so a refusal becomes an internal error | Chat controller | **Fix regardless**; piece 7 replaces it |
| `sendGameInvitations` puts null in a field that must not be null, so an ordinary refusal of one person destroys the whole answer | Game invitation controller | **Fix regardless**; piece 10 replaces it |
| `updateGame` with `location: null` crashes with an internal error instead of clearing the location | `UpdateGameInputGraphQLDtoToUpdateGameRequest`, the service after it | **Fix regardless** |
| Two managers inviting the same people in opposite order deadlock (seen) | `GameInvitationServiceImpl`, sending | **B7d**, its own backend piece now |
| Accepting and cancelling one invitation can both succeed (seen) | `GameInvitationServiceImpl`, accept and cancel | **B7d** |
| Editing the title of a livestream that has just ended can make it live again (seen) | `GameMediaServiceImpl` | **B7d** |
| Two simultaneous token renewals can sign a person out, if refresh tokens work once (seen, with that setting in a fake). Whether the real identity server is set that way is for the owner to check | Client, token renewal | Fixed by piece 1, within one server process (7.6) |
| Existing controller slice tests do not enforce `@PreAuthorize`; some pass for another reason (seen) | Test base class for controllers | Fixed by piece 1 |
| Anonymous callers get `FORBIDDEN` where they should be asked to sign in (seen) | Every protected field | Fixed by piece 1 |
| A saved change is shown as failed when any part of its answer fails | Client, `src/lib/graphql/result.ts:41-43` | Fixed by piece 1 |
| In chat and notifications, a slow reader loses events without a sign, and makes the same person's other tabs lose them too (seen) | `ChatEventPublisherImpl`, `NotificationEventPublisherImpl` | Fixed by piece 3 |
| A subscription accepts an invalid token when it connects, and continues as anonymous (seen) | Socket interceptor | Fixed by piece 3 |
| A server that acknowledges a socket and closes it at once is called again every second for ever (seen) | Client, `src/lib/graphql/ws-client.ts` | Fixed by piece 3 |
| A server that never acknowledges a socket leaves the client waiting for ever (seen) | The same | Fixed by piece 3 |
| `sendGameInvitations` can list people as sent although a database failure for one person undid all of them | `GameInvitationServiceImpl`, sending | Fixed by piece 10 |
| `deleteSeason` documents `SeasonHasReferencedGamesError` and never returns it | `league/season.graphqls` | Fixed by piece 11 |
| `addLeagueMember`, `addGroupMember` and `addOrganizationAdmin` crash on an e-mail address | `LeagueController.java:223`, `GroupMembershipController.java:71`, `OrganizationServiceImpl.java:162` | Fixed by pieces 11 and 13 (D7) |
| `rescheduleGame` and `forfeitGame` put null in a field that must not be null. No screen uses them | Schedule controller | Fixed by piece 12 |
| Any failure while loading the current user signed the person out | Client, `components/auth/actions.ts` | **Fixed** on the client's `main`, 2026-12-22. Piece 1 completes it |
| An outage of the identity server during a token refresh signed the person out | The same | **Fixed** on the client's `main`, 2026-12-22 |
| Live updates connected anonymously when the token could not be fetched | Client, `src/lib/graphql/ws-client.ts` | **Fixed** on the client's `main`, 2026-12-22 |

---

## 13. Risks and what is left out

| Risk | Answer |
|---|---|
| **The early flush makes saves slower** | Measured in piece 1; if it is too much, it goes, and a few failures say "we don't know" (6.5) |
| **Sharing a renewal stops at the edge of one server process** | Harmless while refresh tokens may be used again; otherwise more than one process needs a shared store (7.6) |
| **The two tests on compiled code have met only a prototype mutation** | Piece 5 is their first real use, with 16 mutations. A false alarm there is fixed in the test, not with an exception list |
| **Existing backend tests that will need changing**, found by reading; there may be more, since no existing class was run against the prototypes | Piece 1: `CoreCancelGameIntegrationTest#anonymous_isRejectedWithTopLevelError` and `GameResultDisputeVoidIntegrationTest#anonymous_void_isTopLevelUnauthorized` expect `FORBIDDEN` for anonymous callers. Piece 3: two tests named `returnsEmptyOnInvalidToken` in `SecurityUtilExtractPrincipalTest` throw the wider exception, which now means "not checked" |
| **Two existing client tests expect one renewal per call** and fail with sharing (run) | Piece 1. `proxy.test.ts`, "keeps renewing cookies when there are more page requests...": 110 renewals become 1. `auth.test.ts`, "tells an outage from a refusal when both happen at once": needs two people instead of one |
| A refusal commits half a change because the rollback setting is lost | An integration test that writes, refuses and looks in the database |
| The setting also changes other checked exceptions | It makes them roll back, which is the safer side. Piece 5 looks through the existing ones |
| The grid and the framework meet in the same files | The grid goes first there (10.4) |
| Two styles for a long time | 10.6; the lists may only shrink |
| `ViolationCode` becomes a dumping ground | A test lists its values, so an addition is a visible, reviewed change. It slows this down; it does not prevent it |
| Hiding makes help harder | D5 and D6 together |
| More nullable fields make client code noisier | Only where a part can fail alone |
| Older hand-written selections are not checked when reads become nullable (piece 2) | They are on the shrinking list; piece 2 goes through each by hand |
| "Reload to check" appears too often | A counter for errors without `saved: false`; if it is not near zero, something is wrong with the tracker |

### Left out on purpose

- Protection against abuse: HTTP 429, query cost limits, a limit on subscriptions per socket.
- A tracing system. The reference is enough for one server.
- Status 294 for partial results: the framework answers 200, and our client reads the body.
- `@semanticNonNull`, `onError`: drafts.
- Replaying missed events. Reloading after a reconnect is enough.
- Request ids for all mutations (6.7), and for `createScheduledGames` (3.8).
- Localised texts for clients other than this one.

### What is still not verified

- The client's behaviour in a real browser and a running web server. Actions, route handlers and renders ran in the framework's own request handling, but the sockets and the identity server were fakes; how fast a real browser closes a socket was not tried. That the client reconnects after its own 4504 was read in the library, not run.
- Whether the real identity server lets a refresh token be used again (7.6).
- A real connection lost during a commit; it was simulated by a driver call that fails after the real commit.
- That the real token decoder tells "bad" from "could not be checked" was read from its compiled code; the tests used a mocked decoder. The 503 of 4.4 was not tried.
- The reference on a 500 of a plain route.
- In 3.10, the rows marked "schema" and "part". Whether every denial behind the role errors is about a role: some are about a game's state, and each family checks its own.
- That no league or group action checks a block: a search of that module found only the hiding of names in notifications.
- The sizes in 6.9 are text searches, not a reading of all 178 statements.
- Counts and lists that include hidden people were not traced.

---

## 14. Sources

| Choice | Source |
|---|---|
| Result format, null propagation | https://spec.graphql.org/September2026/ |
| Status codes, content types | https://http-spec.graphql.org/September2026/ |
| `onError` still a draft | https://github.com/graphql/graphql-spec/pull/1163 |
| Expected failures as data | https://graphql.org/learn/error-handling/ ; https://github.com/graphql/graphql-spec/issues/391#issuecomment-385553207 ; https://productionreadygraphql.com/2020-08-01-guide-to-graphql-errors/ |
| The alternative with an error list and paths | https://github.com/Shopify/graphql-design-tutorial/blob/master/TUTORIAL.md |
| Unions with an error interface | https://docs.vendure.io/current/core/developer-guide/error-handling.md ; https://blog.codecentric.de/graphql-business-error-responses-revisited |
| Exceptions turned into union members by the server | https://chillicream.com/docs/hotchocolate/defining-a-schema/mutations |
| Hidden and absent; error details as data | https://google.aip.dev/211 ; https://google.aip.dev/193 |
| Spring for GraphQL: transports, exceptions, validation | https://docs.spring.io/spring-graphql/reference/ ; https://github.com/spring-projects/spring-graphql/issues/1314 |
| Problem details | https://www.rfc-editor.org/rfc/rfc9457.html |
| 401, 403, 404, `Retry-After`; `WWW-Authenticate` | RFC 9110 sections 15.5.2, 15.5.4, 15.5.5, 10.2.3; RFC 6750 section 3.1 |
| Socket messages, close codes, retries | https://github.com/enisdenjo/graphql-ws/blob/master/PROTOCOL.md ; https://the-guild.dev/graphql/ws/recipes |
| Expected errors as return values in the client | https://nextjs.org/docs/app/getting-started/error-handling |
| Changing a schema's unions and enums | https://graphql.org/learn/governance-versioning/ |
| Lint rules on operations | https://the-guild.dev/graphql/eslint/rules |
| Masking, no internals in errors | https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html |
| How the installed frameworks behave here: rollback, wrapper, masking, sockets, commit tracker, tests on compiled code, token renewal, the socket library's retries | The three reports on the experiments, with the library code they read |
| Current state, counts and the ten inconsistencies | The audit of both repositories |
| The grid's pieces and their order | The statistics grid's design and its progress record |
