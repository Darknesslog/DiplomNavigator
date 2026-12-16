import pytest
from sqlalchemy import event, func, select

from backend.app.models import Attachment
from backend.app.models.misc import AttachmentChunk


def test_work_file_scope_and_content(client, bearer):
    assert client.patch("/reservations/1/approve", headers=bearer(4), json={}).status_code == 200
    path = "/works/1/files"
    content = b"abc" * 400000
    for user in (4, 5):
        result = client.post(path, headers=bearer(user), files={"file": ("draft.txt", content)})
        assert result.status_code in (403, 404)
    result = client.post(path, headers=bearer(3), files={"file": ("draft.txt", content)})
    assert result.status_code == 201
    row = result.json()
    assert row["size_bytes"] == len(content)
    for user in (3, 4):
        assert client.get(path, headers=bearer(user)).json() == [row]
        assert client.get(f"{path}/{row['id']}", headers=bearer(user)).content == content
    for user in (5, 6):
        assert client.get(path, headers=bearer(user)).status_code == 404
        assert client.get(f"{path}/{row['id']}", headers=bearer(user)).status_code == 404


def test_upload_failure_rolls_back_first_chunk_and_metadata(client, bearer, sessions, postgres_engine):
    assert client.patch("/reservations/1/approve", headers=bearer(4), json={}).status_code == 200
    inserts = 0

    def interrupt(_conn, _cursor, statement, _params, _ctx, _many):
        nonlocal inserts
        if statement.startswith("INSERT INTO attachment_chunks"):
            inserts += 1
            if inserts == 2:
                raise RuntimeError("Interrupted upload")

    event.listen(postgres_engine, "before_cursor_execute", interrupt)
    try:
        with pytest.raises(RuntimeError, match="Interrupted upload"):
            client.post("/works/1/files", headers=bearer(3),
                        files={"file": ("partial.bin", b"x" * (1024 * 1024 + 1))})
    finally:
        event.remove(postgres_engine, "before_cursor_execute", interrupt)
    with sessions() as db:
        assert db.scalar(select(func.count(Attachment.id))) == 0
        assert db.scalar(select(func.count(AttachmentChunk.position))) == 0
