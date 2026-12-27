---
name: better-auth-best-practices
description: Use when changing how sign-in, sign-out, sessions or token renewal work, in `auth.ts`, `proxy.ts` or the token code. Not needed for a page or action that only asks who is signed in.
---

# Changing sign-in

There is no database, and mistakes here are silent: a sign-out is undone, or one person's cookies end up in another's session. Look things up in the installed version of the library: without a database it chooses other defaults.

What has to stay true:

1. **The cookies are the only record of who is signed in.** The library still keeps people and sessions in the server's memory, so the app deletes them at once. Otherwise a session that ended after an idle hour could come back, and a new sign-in could show an old name or fail because its email address is stored for somebody else.
2. **One renewal per refresh token.** Requests that carry the same refresh token share one call to Keycloak. The result is kept, because a request with the older cookies can still arrive with the used token.
3. **A refusal is not an outage.** Only a refusal by Keycloak, or having nothing left to renew with, ends a session early. If Keycloak is slow or down, nobody is signed out.
4. **An ended session stays ended.** A slow request can still hold its cookies. So the server remembers ended sessions, reads them as nobody, and stores no cookies for them. A restart forgets them, except those ended by a sign-out or by a new sign-in: these also stand in a cookie.
5. **What the server remembers outlasts the session.** It keeps renewals and ended sessions a little longer than a session lasts without activity; if you lengthen the session, lengthen them too. Both are in the memory of one process, so a second server would have to share them.
6. **Only signing out deletes the session's cookies in the browser.** Any other deletion can arrive late and hit a sign-in that has just been completed or is under way.
7. **A render cannot store cookies.** The proxy renews before a page is rendered; the render uses the token it finds and gives one answer throughout. Actions and route handlers renew for themselves.

Before you finish, go through your change case by case: two tabs; a second person signing in during a slow action; a sign-out during a slow action; Keycloak slow; Keycloak down; Keycloak refusing; an hour without activity; a restart. Add a test for each case your change affects; `token-renewal.test.ts` shows how. If you cannot say what happens in one of them, the change is not finished.
