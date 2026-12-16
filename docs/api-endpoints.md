# API: действия и роли

Сгенерировано из зарегистрированных маршрутов. Ownership и кафедра проверяются сервисами.
Списки ограничены limit/offset. Завкаф принимает решения через `/reservations`.
Маршруты `/stand/*` включаются только в изолированном rehearsal-окружении.

| Метод | Endpoint | Роли | Действие |
| --- | --- | --- | --- |
| POST | `/login` | Публичный | Authenticate with email in username; lock the account after three failed attempts. |
| GET | `/me` | Все авторизованные | Return the authenticated account's current role and department, without credentials. |
| POST | `/auth/login` | Публичный | Authenticate with email in username; lock the account after three failed attempts. |
| GET | `/auth/me` | Все авторизованные | Return the authenticated account's current role and department, without credentials. |
| POST | `/students` | admin, zavkaf | Create a student and group/department links atomically within the manager's scope. |
| GET | `/students` | admin, zavkaf | List active students; department heads see only their department. |
| POST | `/supervisors` | admin, zavkaf | Create a nauchruk account and its teacher-domain profile atomically. |
| GET | `/supervisors` | Все авторизованные | List available supervisors in the caller's department; admins see all. |
| GET | `/departments` | Все авторизованные | Return the department directory to authenticated users. |
| PATCH | `/users/{user_id}/department` | admin, zavkaf | Assign a profile's department; only admins may transfer between departments. |
| PATCH | `/users/{user_id}/role` | admin | Assign roles as admin, retaining profiles and preventing self-demotion. |
| POST | `/topics` | admin, nauchruk, zavkaf | Create an owned topic; department-head company topics are published immediately. |
| GET | `/topics` | Все авторизованные | List only topics visible to the authenticated role. |
| POST | `/topics/{topic_id}/applications` | student | Submit a pending topic application for the authenticated student. |
| PATCH | `/topics/{topic_id}/status` | admin, zavkaf | Moderate a topic in the moderator's department. |
| PATCH | `/topics/{topic_id}` | admin, nauchruk, zavkaf | Edit a topic explicitly returned by the department for changes. |
| GET | `/topics/{topic_id}` | Все авторизованные | Return one visible topic. |
| POST | `/topics/{topic_id}/submit` | admin, nauchruk, zavkaf | Resubmit an edited topic to the department moderation queue. |
| PATCH | `/topics/{topic_id}/capacity` | admin, nauchruk, zavkaf | Change available seats without silently invalidating active assignments. |
| POST | `/topics/{topic_id}/deletion-requests` | nauchruk | Ask the department head to archive one of the supervisor's topics. |
| GET | `/topics/deletion-requests` | admin, nauchruk, zavkaf | List deletion requests within the caller's ownership or department scope. |
| PATCH | `/topics/deletion-requests/{request_id}/approve` | admin, zavkaf | Approve a topic deletion request and archive the topic. |
| PATCH | `/topics/deletion-requests/{request_id}/reject` | admin, zavkaf | Reject a topic deletion request without changing the topic. |
| GET | `/topic-proposals/options` | student | Return proposal form choices scoped to the student's department and program. |
| GET | `/topic-proposals/me` | student | List proposals created by the authenticated student. |
| GET | `/topic-proposals/invitations` | student | List invitations addressed to the authenticated student. |
| PATCH | `/topic-proposals/invitations/{invitation_id}/decision` | student | Accept or decline an invitation; acceptance after approval also assigns the student. |
| POST | `/topic-proposals` | student | Submit a topic proposal to the student's department head. |
| GET | `/topic-proposals` | admin, zavkaf | List proposals in the department head's scope. |
| GET | `/topic-proposals/{proposal_id}/supervisors` | admin, zavkaf | Return qualified supervisor choices within the reviewed proposal's department. |
| PATCH | `/topic-proposals/{proposal_id}/decision` | admin, zavkaf | Approve into a published topic and assignments, or reject with a reason. |
| GET | `/supervisor/applications` | nauchruk | List applications submitted for the supervisor's topics. |
| GET | `/supervisor/assignments` | nauchruk | List only the current supervisor's assignments. |
| GET | `/supervisor/assignments/{assignment_id}` | nauchruk | Return an owned assignment or 404 without disclosing another supervisor's data. |
| GET | `/supervisor/students` | nauchruk | List students attached to this supervisor through noncancelled assignments. |
| GET | `/supervisor/students/{student_id}` | nauchruk | Read a student profile and only this supervisor's assignments. |
| PATCH | `/supervisor/applications/{application_id}/approve` | nauchruk | Approve a pending application and create its active assignment. |
| PATCH | `/supervisor/applications/{application_id}/reject` | nauchruk | Reject a pending application and release the topic. |
| PATCH | `/supervisor/assignments/{assignment_id}/progress` | nauchruk | Update the work stage and completion percentage. |
| GET | `/bookings/me` | student | Read only the current student's requests, including decisions and deadlines. |
| GET | `/applications/me` | student | Read only the current student's requests, including decisions and deadlines. |
| GET | `/booking-requests` | admin, nauchruk, zavkaf | Supervisors see owned topics, heads their department, and admins all requests. |
| POST | `/topics/{topic_id}/bookings` | student | Compatibility path for submitting an Application; no separate Booking entity. |
| POST | `/booking-requests/{application_id}/approve` | nauchruk | Delegate to the existing transactional ownership and workload checks. |
| POST | `/booking-requests/{application_id}/reject` | nauchruk | Reject through the existing service, preserving the student-topic cooldown. |
| GET | `/supervisor/dashboard` | nauchruk | Read the supervisor's load, counters, and recent application/assignment cards. |
| GET | `/dashboard/supervisor` | nauchruk | Read the supervisor's load, counters, and recent application/assignment cards. |
| GET | `/dashboard/head` | admin, zavkaf | Read departmental counters; admins must specify department_id. |
| GET | `/department/attention` | admin, zavkaf | Read persisted attention incidents, optionally including their history. |
| POST | `/department/attention/reconcile` | admin, zavkaf | Recalculate current signals from persisted student activity and stage deadlines. |
| POST | `/department/attention/{signal_id}/resolve` | admin, zavkaf | Resolve an open incident with a required comment and keep its history. |
| GET | `/department/feedback` | admin, zavkaf | Read participant feedback and its revisions within the caller's department. |
| GET | `/workload/supervisors` | admin, zavkaf | Read active load and, on request, its students for the authorized department. |
| GET | `/supervisor/works` | nauchruk | Read assigned students, topics, stages and percentages owned by this supervisor. |
| PATCH | `/reservations/{application_id}/approve` | admin, nauchruk, zavkaf | Approve as owner or department head; capacity checks cannot be bypassed. |
| PATCH | `/reservations/{application_id}/reject` | admin, nauchruk, zavkaf | Release a pending reservation and persist an in-app notification for its student. |
| PATCH | `/works/{assignment_id}/progress` | nauchruk | Update an owned work; admission to defense forces the completion percentage to 100. |
| PATCH | `/supervisors/{supervisor_id}/limit` | admin, zavkaf | Change a scoped supervisor limit and return recalculated departmental workload. |
| POST | `/assignments` | admin, zavkaf | Manually assign a free topic while preserving Application and Assignment separately. |
| POST | `/assignments/{assignment_id}/cancel` | admin, zavkaf | Cancel a manager-scoped active assignment with an audited explanation. |
| PATCH | `/notifications/{notification_id}/read` | Все авторизованные | Mark Notification Read |
| GET | `/notifications` | Все авторизованные | List only this recipient's persisted notifications. |
| GET | `/supervisor/group-scope` | nauchruk | Read the group scope used for supervisor notifications. |
| PUT | `/supervisor/group-scope` | nauchruk | Set selected groups; an empty list restores department-wide notifications. |
| POST | `/assignments/{assignment_id}/revoke-admission` | admin, zavkaf | Revoke admission in the manager's scope with a mandatory audited explanation. |
| GET | `/assignments/{assignment_id}/progress-history` | Все авторизованные | Read the saved timeline as owner, student, department head or administrator. |
| GET | `/works/me` | student | Read the current student's assignments and progress. |
| GET | `/study-groups` | Все авторизованные | Read group IDs used when an administrator creates a student. |
| GET | `/academic-periods` | Все авторизованные | Read period IDs used when a supervisor proposes a topic. |
| GET | `/topics/{topic_id}/stages` | Все авторизованные | Return the active, data-configured plan visible to the caller. |
| POST | `/topics/{topic_id}/stages` | admin, nauchruk, zavkaf | Append a stage to the topic plan and active assignments. |
| PUT | `/topics/{topic_id}/stages/{stage_id}` | admin, nauchruk, zavkaf | Edit a stage; incomplete active assignments receive the changed plan data. |
| DELETE | `/topics/{topic_id}/stages/{stage_id}` | admin, nauchruk, zavkaf | Archive a stage without deleting its student submissions or history. |
| GET | `/works/{assignment_id}/stages` | Все авторизованные | Return stage snapshots and calculated readiness within the caller's scope. |
| POST | `/works/{assignment_id}/stages/{stage_id}/submissions` | student | Record a student submission event without requiring file storage. |
| PATCH | `/works/{assignment_id}/stages/{stage_id}/deadline` | nauchruk, zavkaf | Edit Individual Deadline |
| PUT | `/works/{assignment_id}/stages/{stage_id}/submissions/{submission_id}/receipt` | nauchruk | Confirm Receipt |
| POST | `/works/{assignment_id}/stages/{stage_id}/accept` | nauchruk | Accept a submitted stage; only this action contributes to readiness. |
| PUT | `/works/{assignment_id}/stages/{stage_id}/feedback/me` | nauchruk, student | Create or edit only the caller's own feedback after stage acceptance. |
| GET | `/works/{assignment_id}/comments/status` | admin, zavkaf | Comment Status |
| GET | `/works/{assignment_id}/comments` | nauchruk, student | Comments |
| POST | `/works/{assignment_id}/comments` | nauchruk | Add Comment |
| GET | `/works/{assignment_id}/files` | nauchruk, student | List Files |
| POST | `/works/{assignment_id}/files` | student | Upload File |
| GET | `/works/{assignment_id}/files/{file_id}` | nauchruk, student | Download File |
| GET | `/health` | Публичный | Проверка живости для docker healthcheck и мониторинга. |
| POST | `/stand/presence` | Все авторизованные | presence |
| GET | `/stand/overview` | Оператор стенда | overview |
| GET | `/stand/diagnostics` | Оператор стенда | diagnostic_catalog |
| POST | `/stand/diagnostics/{query}` | Оператор стенда | diagnostic_query |
| POST | `/stand/select` | Оператор стенда | select_for_rehearsal |
| POST | `/stand/notifications` | Оператор стенда | send_notice |
| POST | `/stand/scenarios/stage-review` | Оператор стенда | Create a fresh participant, topic and stage as one rehearsal fixture. |
| POST | `/stand/command` | Оператор стенда | run_command |
