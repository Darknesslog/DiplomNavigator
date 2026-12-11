# ER-диаграмма

Сгенерировано: `uv run python -m backend.scripts.export_demo_docs`.

```mermaid
erDiagram
    academic_periods {
        biginteger id PK
        string name
        integer academic_year
        enum semester
        date starts_on
        date ends_on
        datetime application_opens_at
        datetime application_closes_at
        enum status
        datetime created_at
        datetime updated_at
    }
    faculties {
        biginteger id PK
        string name
        string short_name
        datetime created_at
        datetime updated_at
    }
    users {
        biginteger id PK
        string last_name
        string first_name
        string middle_name
        string email
        string password_hash
        enum role
        boolean is_active
        datetime last_login_at
        integer failed_login_attempts
        datetime locked_until
        datetime created_at
        datetime updated_at
    }
    departments {
        biginteger id PK
        biginteger faculty_id FK
        string name
        string short_name
        datetime created_at
        datetime updated_at
    }
    notifications {
        biginteger id PK
        biginteger user_id FK
        string kind
        string title
        text body
        json payload
        boolean is_read
        datetime created_at
        datetime read_at
    }
    academic_programs {
        string code PK
        string name
        string level
        string area
        biginteger department_id FK
    }
    department_change_history {
        biginteger id PK
        biginteger user_id FK
        biginteger changed_by_user_id FK
        datetime changed_at
        biginteger old_department_id FK
        biginteger new_department_id FK
    }
    teachers {
        biginteger id PK
        biginteger user_id FK
        biginteger department_id FK
        string position
        string academic_degree
        smallinteger max_students
        boolean is_available
        datetime created_at
        datetime updated_at
    }
    study_groups {
        biginteger id PK
        biginteger faculty_id FK
        string name
        smallinteger enrollment_year
        string program_code FK
        datetime created_at
        datetime updated_at
    }
    teacher_programs {
        biginteger teacher_id PK
        string program_code PK
    }
    students {
        biginteger id PK
        biginteger user_id FK
        biginteger group_id FK
        biginteger department_id FK
        string record_book_number
        smallinteger admission_year
        datetime created_at
        datetime updated_at
    }
    topics {
        biginteger id PK
        biginteger period_id FK
        biginteger supervisor_id FK
        biginteger department_id FK
        biginteger created_by_user_id FK
        biginteger proposed_by_student_id FK
        string title
        text description
        string category
        string program_code FK
        enum status
        enum source
        string company_name
        datetime published_at
        datetime archived_at
        enum archive_reason
        datetime created_at
        datetime updated_at
    }
    applications {
        biginteger id PK
        biginteger student_id FK
        biginteger topic_id FK
        enum status
        text motivation
        biginteger decided_by_user_id FK
        datetime decided_at
        text decision_comment
        datetime expires_at
        datetime cooldown_until
        datetime created_at
        datetime updated_at
    }
    assignments {
        biginteger id PK
        biginteger student_id FK
        biginteger topic_id FK
        biginteger supervisor_id FK
        enum status
        smallinteger progress_percent
        enum current_stage
        datetime assigned_at
        string order_number
        date order_date
        text cancel_reason
        datetime created_at
        datetime updated_at
    }
    topic_deletion_requests {
        biginteger id PK
        biginteger topic_id FK
        biginteger requested_by_user_id FK
        enum status
        text reason
        biginteger decided_by_user_id FK
        datetime decided_at
        text decision_comment
        datetime created_at
        datetime updated_at
    }
    topic_stages {
        biginteger id PK
        biginteger topic_id FK
        string title
        text description
        integer position
        datetime due_at
        datetime archived_at
        biginteger archived_by_user_id FK
        biginteger created_by_user_id FK
        datetime created_at
        datetime updated_at
    }
    application_status_history {
        biginteger id PK
        biginteger application_id FK
        enum from_status
        enum to_status
        biginteger changed_by_user_id FK
        text comment
        datetime created_at
    }
    assignment_progress_history {
        biginteger id PK
        biginteger assignment_id FK
        biginteger changed_by_user_id FK
        datetime changed_at
        enum from_stage
        smallinteger from_progress_percent
        enum current_stage
        smallinteger progress_percent
        text comment
    }
    assignment_stage_progress {
        biginteger id PK
        biginteger assignment_id FK
        biginteger topic_stage_id FK
        string title
        text description
        integer position
        datetime due_at
        boolean is_included
        datetime completed_at
        biginteger completed_by_user_id FK
        text completion_comment
        datetime created_at
        datetime updated_at
    }
    attachments {
        biginteger id PK
        biginteger topic_id FK
        biginteger application_id FK
        string original_name
        string storage_key
        string mime_type
        biginteger size_bytes
        biginteger uploaded_by_user_id FK
        datetime created_at
        datetime updated_at
    }
    topic_stage_history {
        biginteger id PK
        biginteger topic_stage_id FK
        string action
        biginteger changed_by_user_id FK
        datetime changed_at
        json before_data
        json after_data
    }
    assignment_stage_submissions {
        biginteger id PK
        biginteger stage_progress_id FK
        biginteger submitted_by_user_id FK
        datetime submitted_at
        text comment
    }
    faculties ||--o{ departments : "faculty_id"
    users ||--o{ notifications : "user_id"
    departments ||--o{ academic_programs : "department_id"
    users ||--o{ department_change_history : "user_id"
    users ||--o{ department_change_history : "changed_by_user_id"
    departments |o--o{ department_change_history : "old_department_id"
    departments ||--o{ department_change_history : "new_department_id"
    users ||--o{ teachers : "user_id"
    departments ||--o{ teachers : "department_id"
    faculties ||--o{ study_groups : "faculty_id"
    academic_programs |o--o{ study_groups : "program_code"
    teachers ||--o{ teacher_programs : "teacher_id"
    academic_programs ||--o{ teacher_programs : "program_code"
    users ||--o{ students : "user_id"
    study_groups ||--o{ students : "group_id"
    departments |o--o{ students : "department_id"
    academic_periods ||--o{ topics : "period_id"
    teachers ||--o{ topics : "supervisor_id"
    departments |o--o{ topics : "department_id"
    users ||--o{ topics : "created_by_user_id"
    students |o--o{ topics : "proposed_by_student_id"
    academic_programs |o--o{ topics : "program_code"
    students ||--o{ applications : "student_id"
    topics ||--o{ applications : "topic_id"
    users |o--o{ applications : "decided_by_user_id"
    students ||--o{ assignments : "student_id"
    topics ||--o{ assignments : "topic_id"
    teachers ||--o{ assignments : "supervisor_id"
    topics ||--o{ topic_deletion_requests : "topic_id"
    users ||--o{ topic_deletion_requests : "requested_by_user_id"
    users |o--o{ topic_deletion_requests : "decided_by_user_id"
    topics ||--o{ topic_stages : "topic_id"
    users |o--o{ topic_stages : "archived_by_user_id"
    users ||--o{ topic_stages : "created_by_user_id"
    applications ||--o{ application_status_history : "application_id"
    users |o--o{ application_status_history : "changed_by_user_id"
    assignments ||--o{ assignment_progress_history : "assignment_id"
    users |o--o{ assignment_progress_history : "changed_by_user_id"
    assignments ||--o{ assignment_stage_progress : "assignment_id"
    topic_stages ||--o{ assignment_stage_progress : "topic_stage_id"
    users |o--o{ assignment_stage_progress : "completed_by_user_id"
    topics |o--o{ attachments : "topic_id"
    applications |o--o{ attachments : "application_id"
    users |o--o{ attachments : "uploaded_by_user_id"
    topic_stages ||--o{ topic_stage_history : "topic_stage_id"
    users ||--o{ topic_stage_history : "changed_by_user_id"
    assignment_stage_progress ||--o{ assignment_stage_submissions : "stage_progress_id"
    users ||--o{ assignment_stage_submissions : "submitted_by_user_id"
```

Частичные уникальные индексы обеспечивают одно активное закрепление
на студента, одну активную заявку на тему и одно неотменённое закрепление на тему.
