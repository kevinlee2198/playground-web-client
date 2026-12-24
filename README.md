This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Authentication

This project uses [better-auth](https://www.better-auth.com/) to handle authentication. It uses keycloak as the IDP and better auth as a stateless management system. There is no database — sessions are stored in JWE cookies, and Keycloak access/refresh tokens are stored in an encrypted `account_data` cookie.

**Token refresh**: on every page request `src/proxy.ts` refreshes an expired Keycloak access token with the stored refresh token, saves it in the `account_data` cookie and passes the new cookie to the page it renders. Server actions and route handlers refresh through `readToken()` in `src/lib/graphql/access-token.ts` and save the new token once the backend has accepted it. When Keycloak does not answer, the proxy waits five seconds, and the page then shows an error the person can retry instead of signing them out. When Keycloak refuses the refresh token while a page renders, the page renders for a visitor and the next full page load, which the tab makes by itself after a link, ends the session. When it refuses it during an action's GraphQL request, the session ends at once.

**Session length**: an hour without activity signs a person out. Every page request renews the session cookies (`src/proxy.ts`), so someone who keeps using the app stays signed in. Keycloak's own SSO Session Idle must be at least an hour, or Keycloak ends the session first.

### Keycloak Client Setup (Local Development)

Create a **public** client in Keycloak (Client authentication: **Off**, Standard flow: **Enabled**) with the following settings:

| Setting                         | Value                                              |
| ------------------------------- | -------------------------------------------------- |
| Root URL                        | `http://localhost:3000`                            |
| Home URL                        | `http://localhost:3000`                            |
| Valid redirect URIs             | `http://localhost:3000/api/auth/callback/keycloak` |
| Valid post logout redirect URIs | `http://localhost:3000`                            |
| Web origins                     | `http://localhost:3000`                            |

## Features

This project is a NextJS webapp that makes playing sports with friends easier. It contains aspects of Facebook, Twitch, and Strava.
Users can friend other users, schedule sporting events like basketball games with their friends, and track their stats. Users can also livestream their
sporting event. Live chat with friends is also available.

## Server

This webapp communicates with a spring boot server using GraphQL. Operations are `.graphql` files, sent with `authRequest` or `request` from `src/lib/graphql/request.ts`; see the GraphQL section of `CLAUDE.md`

## Development with Claude Code

This project uses [Claude Code](https://claude.ai/code) with specialized subagents for spec-driven development.

### Plugins

Recommended global plugins for Claude:

- claude-code-setup
- claude-md-management
- code-review
- context7
- feature-dev
- github
- jdtls-lsp
- pr-review-toolkit
- security-guidance
- skill-creator
- superpowers
- typescript-lsp
- git commands
- pyright-lsp

### Subagent Workflow

1. `/requirements` - Product manager interviews you and writes requirements
2. `/design` - Principal engineer creates technical design
3. `/implementation` - Frontend engineer implements the feature
4. `/qa` - Verifies implementation against requirements
5. `/code-reviewer` - Reviews code quality and security
6. `/debugger` - Troubleshoots issues

Specifications are stored in `.claudedoc/<feature-name>/` with `requirements.md`, `design.md`, and `qa-report.md`.

See `CLAUDE.md` for full documentation.

### Skills

See https://code.claude.com/docs/en/skills for claude skills

Skills can be found at:

- https://github.com/VoltAgent/awesome-claude-skills
- https://github.com/vercel-labs/agent-skills

### MCP

MCPs to add

- https://stitch.withgoogle.com/docs/mcp/setup
-
