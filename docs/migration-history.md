# История миграций

| Revision | Родитель | Назначение |
| --- | --- | --- |
| `11df49dcefbc` | `base` | init schema |
| `2b88c9a7d104` | `11df49dcefbc` | Add login cooldown state, student departments and four application roles. |
| `7c3d2e1f4a5b` | `2b88c9a7d104` | Make topic descriptions required and enforce one active reservation per topic. |
| `8e4f6a2b1c90` | `7c3d2e1f4a5b` | Add assignment progress tracking. |
| `9f2a7c6d4e10` | `8e4f6a2b1c90` | Add application expiration, cooldown, and topic archive metadata. |
| `a4b7c9d2e601` | `9f2a7c6d4e10` | Enforce exclusive topic reservation and assignment. |
| `b5c8d0e3f712` | `a4b7c9d2e601` | Align timeout/archive comments with the ORM metadata. |
| `c6d1e2f3a4b5` | `b5c8d0e3f712` | Add supervisor topic deletion requests. |
| `c7e2f3a4b5c6` | `c6d1e2f3a4b5` | Align topic deletion request comments with ORM metadata. |
| `d8f3a4b5c6d7` | `c7e2f3a4b5c6` | Persist progress changes and administrative admission revocations. |
| `e9a4b5c6d7e8` | `d8f3a4b5c6d7` | Audit department changes atomically with the profile update. |
| `1e0d1fb250d5` | `e9a4b5c6d7e8` | add academic programs to topics and cohorts |
| `c0d820552090` | `1e0d1fb250d5` | add configurable thesis stages |
| `e3a9c5d7f201` | `c0d820552090` | Support team-topic capacity and repeatable topic applications. |
| `f81a32c97b04` | `e3a9c5d7f201` | Track the supervisor's receipt of each stage submission. |
| `b24f890ef611` | `f81a32c97b04` | Store comments with their assignment and author. |
| `f39d8b27a100` | `b24f890ef611` | Store assignment files and preserve existing attachment owners. |
| `4a7c9e2b1d60` | `f81a32c97b04` | Record meaningful student activity and department attention incidents. |
| `5b8d1e4f2a70` | `4a7c9e2b1d60` | Add private stage feedback, edit history and low-rating signals. |
| `6d9a3b2c1f40` | `5b8d1e4f2a70` | Add student topic proposals and explicit team invitations. |
| `a39b10ef7712` | `('6d9a3b2c1f40', 'f39d8b27a100')` | Merge the workflow and pilot attachments migration branches. |

Единственная вершина: `a39b10ef7712`.
Применение: `uv run alembic upgrade head`; проверка: `uv run alembic current`.
