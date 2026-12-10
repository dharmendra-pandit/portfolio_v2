# Admin panel: résumé upload and auto-fill

**What it does:** you sign in at `/admin` and upload your résumé as a PDF. The panel reads it, fills in every section of the portfolio (profile, about, experience, education, skills, certifications, practice areas), shows you the result to check and edit, and publishes it when you press **Publish**.

## 1. System overview

```mermaid
flowchart LR
    A([Admin in browser]) -->|password| L["/admin/login<br/>Server Action"]
    L -->|signed HttpOnly cookie| D["/admin<br/>Dashboard"]
    D -->|PDF| P["POST /api/admin/parse"]
    P --> R["Résumé parser<br/>src/lib/resume"]
    R -->|text + links| AI[("DeepSeek API<br/>JSON mode")]
    R -->|draft| D
    D -->|reviewed JSON + PDF| U["POST /api/admin/publish"]
    U --> S{"Content store<br/>src/lib/admin/store.ts"}
    S -->|dev: local| F["src/data/portfolio.json<br/>public/…Resume.pdf"]
    S -->|prod: github| G[("GitHub repo<br/>1 commit")]
    G -->|push to main| V["Vercel redeploy"]
    F --> W["Portfolio site<br/>static pages + chat assistant"]
    V --> W
```

The portfolio content lives in one file, **`src/data/portfolio.json`**. `src/data/portfolio.ts` loads it and exports the same `PROFILE`, `EXPERIENCE`, `SKILL_CATEGORIES`… constants as before, so the page sections and the AI chat assistant read the same data. The site stays fully static: the admin panel changes the file, and the file is built into the site.

| Part | File(s) | Job |
|---|---|---|
| Schema | `src/lib/portfolio/schema.ts` | Types, `normalizeContent` (cleans up any input), `validateContent` (checks before publishing) |
| Auth | `src/lib/admin/session.ts`, `src/app/admin/actions.ts` | Password sign-in, signed cookie, rate limit, route guard |
| Parser | `src/lib/resume/{pdf,rules,ai,index}.ts` | PDF to text, then rules + AI, then a merged draft |
| Store | `src/lib/admin/store.ts` | Read and save content: local disk, or a GitHub commit |
| API | `src/app/api/admin/{parse,publish}/route.ts` | Upload endpoints (route handlers, not Server Actions, to allow 4 MB files) |
| UI | `src/app/admin/**` | Login page, dashboard, section editors |

## 2. Upload → review → publish

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as /admin dashboard
    participant PA as /api/admin/parse
    participant PU as /api/admin/publish
    participant ST as Content store
    A->>UI: Drop résumé.pdf
    UI->>PA: multipart (resume)
    PA->>PA: check session, origin, size ≤ 4 MB, %PDF header
    PA->>ST: readContent() (current content)
    PA-->>UI: { draft, found[], method, warnings }
    Note over UI: Nothing is saved yet.<br/>Changed sections get a brass dot.<br/>Each section can be edited or reverted.
    A->>UI: Edit, then press Publish
    UI->>PU: multipart (content JSON, optional PDF)
    PU->>PU: normalizeContent + validateContent (422 on errors)
    PU->>ST: saveContent(content, pdf)
    ST-->>UI: saved locally, or commit URL
```

## 3. How the résumé is read

```mermaid
flowchart TD
    PDF[/"PDF bytes"/] --> X["unpdf: extract text<br/>+ link annotations"]
    X -->|"under 150 characters"| E["Error: scanned image,<br/>export a text PDF"]
    X --> RU["Rule-based reader<br/>headings, date ranges, contacts, skill lists"]
    X --> K{"DEEPSEEK_API_KEY set?"}
    K -->|yes| AI["AI reader<br/>JSON mode, fixed schema, temperature 0.1"]
    K -->|no| RU2["rules only"]
    AI -->|"fails"| RU2
    AI --> FG["fillGaps: AI result,<br/>empty fields filled from rules"]
    RU --> FG
    RU2 --> M
    FG --> N["normalizeContent<br/>dates → YYYY-MM, URLs, ids, monograms"]
    N --> M["Merge with current content"]
    M --> OUT[/"Draft + list of sections found + notes"/]
```

**Merge rules** (`src/lib/resume/index.ts`)
- A field or section found in the résumé replaces the current one. Anything missing is **kept** as it is and listed in a note, such as "Experience: nothing found in the résumé, so the current content is kept".
- An experience or education entry from the same organisation keeps its id, monogram, work mode and any detail the résumé leaves out.
- The hidden links behind words like "LinkedIn" and "GitHub" come from the PDF's link annotations, so profile URLs are found even when the text only says "LinkedIn".
- The rule-based reader needs no API key. It is the fallback, and it fills any contact detail the AI misses.

## 4. Where published content goes

```mermaid
flowchart LR
    P["Publish"] --> M{"ADMIN_STORAGE<br/>(default: local in dev, github in prod)"}
    M -->|local| W1["write src/data/portfolio.json<br/>+ the résumé PDF in public/"] --> H["dev server reloads"]
    M -->|github| B["Git Data API: blobs → tree → commit<br/>→ move branch ref (no force)"] --> C["one commit with JSON + PDF"] --> D["host redeploys (≈1–2 min)"]
```

- **One commit** holds both files, so the content and the downloadable résumé never go live out of step. The branch ref is moved without force, so a concurrent push makes the publish fail instead of being overwritten.
- The PDF replaces the file at `profile.resume`, so the résumé URL stays the same.
- In GitHub mode the dashboard reads the file from the branch, so a just-published edit shows there before the redeploy finishes.

## 5. Security

| Threat | Control |
|---|---|
| Guessing the password | `ADMIN_PASSWORD` must be at least 12 characters; constant-time compare; 5 failures per IP lock sign-in for 15 minutes |
| Stolen or forged session | HttpOnly, `SameSite=Strict`, `Secure` (prod) cookie: expiry + HMAC-SHA256, 8-hour lifetime; changing the password signs every session out |
| Cross-site requests | Strict cookie, plus an `Origin` vs `Host` check on both API routes |
| Malicious upload | 4 MB cap, `%PDF` magic-byte check, parsed in memory, never served before review |
| Bad or injected data | The résumé is passed to the model as data; every reply goes through `normalizeContent` (length caps, URL and date checks) and `validateContent`, and you review it before publishing |
| Search engines | `/admin` is `noindex, nofollow` |

## 6. Configuration

| Variable | Required | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | yes | Sign-in password (at least 12 characters). The panel stays locked without it. |
| `ADMIN_SESSION_SECRET` | no | Extra secret mixed into the cookie-signing key |
| `DEEPSEEK_API_KEY` | no | Turns on AI reading (already used by the chat assistant) |
| `ADMIN_STORAGE` | no | `local` or `github`; the default follows `NODE_ENV` |
| `ADMIN_GITHUB_REPO` | prod | `owner/repository` to commit to |
| `ADMIN_GITHUB_BRANCH` | no | Branch to commit to; defaults to `main` |
| `ADMIN_GITHUB_TOKEN` | prod | Fine-grained token with **Contents: read and write** on that repository only (falls back to `GITHUB_TOKEN`) |

**Local use:** add `ADMIN_PASSWORD` to `.env.local`, run `npm run dev`, then open `http://localhost:3000/admin`.

**Production (Vercel):** set `ADMIN_PASSWORD`, `ADMIN_GITHUB_REPO` and `ADMIN_GITHUB_TOKEN` in the project's environment variables, then redeploy.
