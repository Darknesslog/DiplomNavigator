# Frontend

React, TypeScript, and Vite application for DiplomNavigator.

From this directory:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
npm run build
npm run lint
```

Configure the backend URL with `VITE_API_BASE_URL`. The rehearsal operator
panel is disabled by default and requires `VITE_STAND_ENABLED=true`; enabling
the frontend flag alone does not enable its backend routes.

For connected and backend-only workflows, see
[the integration map](../docs/frontend-integration.md). For setup, architecture,
and agent instructions, start at the repository
[README](../README.md) and [project navigation](../docs/project-navigation.md).
