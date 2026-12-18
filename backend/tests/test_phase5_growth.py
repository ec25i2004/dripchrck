from tests.conftest import make_test_image_bytes


def _reg(client, email: str, username: str) -> dict:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "username": username, "password": "StrongPassword123"},
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_ai_chat_notifications_and_monetization_architecture(test_env):
    client, _ = test_env

    h_a = _reg(client, "chat_a@example.com", "stylist_a")
    h_b = _reg(client, "chat_b@example.com", "stylist_b")

    # Upload 3 wardrobe items for stylist_a so chat uses real owned closet context
    for fname, rgb in [
        ("black_tee.jpg", (20, 20, 20)),
        ("olive_cargo.jpg", (75, 90, 50)),
        ("white_sneakers.jpg", (235, 235, 235)),
    ]:
        up = client.post(
            "/api/wardrobe/items",
            headers=h_a,
            files={"file": (fname, make_test_image_bytes(300, 300, rgb, rgb), "image/jpeg")},
        )
        assert up.status_code == 201

    # 1. AI Chat Assistant flow
    conv_res = client.post(
        "/api/chat/conversations",
        headers=h_a,
        json={"occasion_context": "Date"},
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["id"]

    msg1 = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        headers=h_a,
        json={"content": "Which shoes work better?"},
    )
    assert msg1.status_code == 200
    messages = msg1.json()["messages"]
    assert len(messages) == 2
    assert messages[1]["role"] == "assistant"
    assert len(messages[1]["referenced_items"]) >= 1
    assert messages[1]["referenced_items"][0]["category_name"] == "Footwear"

    msg2 = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        headers=h_a,
        json={"content": "Can you create an outfit using my wardrobe?"},
    )
    assert msg2.status_code == 200
    assert len(msg2.json()["messages"]) == 4

    # Conversation ownership isolation
    assert client.get(f"/api/chat/conversations/{conv_id}", headers=h_b).status_code == 404
    assert client.delete(f"/api/chat/conversations/{conv_id}", headers=h_b).status_code == 404

    # 2. Notifications triggered by real Community interactions
    post = client.post(
        "/api/community/posts",
        headers=h_a,
        files={"file": ("fit.jpg", make_test_image_bytes(360, 480), "image/jpeg")},
        data={"occasion": "Date", "aesthetic": "Streetwear", "caption": "Check this"},
    ).json()

    assert client.post(f"/api/community/posts/{post['id']}/like", headers=h_b).status_code == 200
    assert (
        client.post(
            f"/api/community/posts/{post['id']}/vote",
            headers=h_b,
            json={"vote_type": "fire", "reasons": []},
        ).status_code
        == 200
    )

    notes = client.get("/api/notifications", headers=h_a)
    assert notes.status_code == 200
    assert notes.json()["unread_count"] == 2
    first_note_id = notes.json()["items"][0]["id"]

    assert client.post(f"/api/notifications/{first_note_id}/read", headers=h_a).status_code == 200
    assert client.get("/api/notifications", headers=h_a).json()["unread_count"] == 1

    assert client.post("/api/notifications/read-all", headers=h_a).status_code == 200
    assert client.get("/api/notifications", headers=h_a).json()["unread_count"] == 0

    # 3. Monetization architecture transparency
    mon = client.get("/api/monetization/overview", headers=h_a)
    assert mon.status_code == 200
    mon_data = mon.json()
    assert mon_data["current_tier"] == "free"
    assert mon_data["billing_provider_configured"] is False
    assert mon_data["chat_messages_used_today"] == 2
    paid_features = [f for f in mon_data["features"] if f["required_tier"] != "free"]
    assert all(f["requires_payment_integration"] is True for f in paid_features)
    assert all(f["available_now"] is False for f in paid_features)
