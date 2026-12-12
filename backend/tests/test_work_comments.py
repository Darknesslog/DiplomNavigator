def test_comments_keep_text_between_assignment_participants(client, bearer):
    assert client.patch("/reservations/1/approve", headers=bearer(4), json={}).status_code == 200
    path = "/works/1/comments"
    for user in (1, 2):
        assert client.get(path + "/status", headers=bearer(user)).json() == {"has_comments": False}
    content = {"body": "Review chapter two"}
    for user in (1, 2, 3, 5, 6):
        assert client.post(path, headers=bearer(user), json=content).status_code in (403, 404)
    saved = client.post(path, headers=bearer(4), json=content)
    assert saved.status_code == 201
    assert saved.json()["author_id"] == 4 and saved.json()["created_at"]
    for user in (3, 4):
        assert client.get(path, headers=bearer(user)).json() == [saved.json()]
    for user in (1, 2, 5, 6, 7):
        assert client.get(path, headers=bearer(user)).status_code in (403, 404)
    for user in (1, 2):
        assert client.get(path + "/status", headers=bearer(user)).json() == {"has_comments": True}
    assert client.get(path + "/status", headers=bearer(7)).status_code == 403
