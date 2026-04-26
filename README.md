# Todo Dashboard

A full-stack todo management application built on **Adobe App Builder** (Adobe I/O Runtime + React Spectrum). It provides per-user task tracking with a kanban-style board, drag-and-drop between status columns, and user authentication — all deployed as serverless actions on Adobe I/O Runtime with persistent storage via Adobe I/O State.

![Todo Dashboard](docs/screenshot.png)

The dashboard shows tasks organised into three columns — **Pending**, **In Progress**, and **Completed** — with priority badges, inline edit/delete actions, and drag-and-drop to move cards between columns.

---

## Features

- **User accounts** — Register with a username and password; credentials are hashed with PBKDF2 + random salt and stored securely in Adobe I/O State. Sessions last 24 hours.
- **Kanban board** — Three status columns (Pending, In Progress, Completed) with live task counts.
- **Priority badges** — Each task carries a Low / Medium / High priority shown as a colour-coded pill.
- **Create / Edit / Delete** — Modal dialogs powered by React Spectrum for full CRUD operations.
- **Drag and drop** — Drag a card from one column and drop it onto another to change its status instantly (optimistic update with automatic revert on failure).
- **Per-user isolation** — Each user's todos are stored under their own key; no data bleeds between accounts.
- **Serverless backend** — All logic runs as Adobe I/O Runtime Node.js 22 actions; no server to manage.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 16, React Spectrum 3, React Router 6 |
| Backend | Adobe I/O Runtime (Node.js 22 serverless actions) |
| Storage | Adobe I/O State (managed key-value store, max 365-day TTL) |
| Auth | PBKDF2 password hashing (`node:crypto`), session tokens |
| Hosting | Adobe Experience Cloud Shell (App Builder) |

---

## Project Structure

```
ToDoDashboard/
├── actions/
│   ├── todo-auth/        # User registration, login, session validation
│   │   └── index.js
│   ├── todos/            # Todo CRUD — list, create, update, delete
│   │   └── index.js
│   ├── generic/          # Sample generic action
│   └── utils.js          # Shared action utilities
├── web-src/src/
│   ├── components/
│   │   ├── TodoApp.js    # Main todo dashboard + auth screen
│   │   ├── SideBar.js    # Navigation sidebar
│   │   ├── App.js        # Root layout and routing
│   │   └── ActionsForm.js
│   ├── config.json       # Deployed action URLs (auto-generated on deploy)
│   └── utils.js          # actionWebInvoke helper
└── app.config.yaml       # Action manifest and runtime config
```

---

## Actions

### `todo-auth` (public, no Adobe IMS required)

| `action` param | Description |
|---|---|
| `register` | Create a new user — requires `username`, `password` |
| `login` | Authenticate and receive a session `token` — requires `username`, `password` |
| `validate` | Check whether a `sessionToken` is still valid |

### `todos` (session-protected)

All calls require `sessionToken` (returned by `login`).

| `action` param | Description |
|---|---|
| `list` | Return all todos for the authenticated user |
| `create` | Create a todo — requires `title`; optional `description`, `status`, `priority` |
| `update` | Update fields on a todo — requires `id`; any of `title`, `description`, `status`, `priority` |
| `delete` | Remove a todo — requires `id` |

---

## Setup

### Prerequisites

- [Adobe I/O CLI](https://developer.adobe.com/app-builder/docs/guides/development/) (`npm install -g @adobe/aio-cli`)
- An Adobe App Builder project with access to Adobe I/O Runtime and Adobe I/O State

### 1. Clone and install

```bash
git clone <repo-url> ToDoDashboard
cd ToDoDashboard
npm install
```

### 2. Configure credentials

```bash
aio app use
```

This generates a `.env` file. **Do not commit it.**

```bash
# .env (never commit this file)
AIO_RUNTIME_AUTH=<your-runtime-auth>
AIO_RUNTIME_NAMESPACE=<your-namespace>
```

### 3. Run locally

```bash
aio app run
```

The UI runs on `https://localhost:9080`. Actions are deployed to Adobe I/O Runtime and called remotely. To also run actions locally:

```bash
aio app dev
```

See [aio app dev vs aio app run](https://developer.adobe.com/app-builder/docs/guides/development/#aio-app-dev-vs-aio-app-run) for details.

### 4. Deploy to production

```bash
aio app deploy
```

This builds the frontend, deploys all actions to Adobe I/O Runtime, and uploads static assets to the CDN. `web-src/src/config.json` is regenerated automatically with the live action URLs.

### 5. Undeploy

```bash
aio app undeploy
```

---

## Configuration

### `app.config.yaml`

Defines the runtime package (`ToDoDashboard`) and all actions with their annotations:

```yaml
packages:
  ToDoDashboard:
    actions:
      todo-auth:
        require-adobe-auth: false   # handles its own session auth
      todos:
        require-adobe-auth: false   # validates sessionToken internally
      generic:
        require-adobe-auth: true    # protected by Adobe IMS
```

See the [App Builder config docs](https://developer.adobe.com/app-builder/docs/guides/configuration/#appconfigyaml) for the full reference.

---

## Test & Coverage

```bash
aio app test          # unit tests
aio app test --e2e    # end-to-end tests
```

---

## Debugging in VS Code

While `aio app dev` is running, both UI and actions can be debugged from VS Code. Follow the [debugging guide](https://developer.adobe.com/app-builder/docs/guides/development/#debugging).

---

## TypeScript support

To use TypeScript for UI components, use `.tsx` extensions and add a `tsconfig.json`:

```json
{
  "compilerOptions": {
    "jsx": "react"
  }
}
```
