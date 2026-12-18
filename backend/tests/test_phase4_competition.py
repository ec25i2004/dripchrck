from tests.conftest import make_test_image_bytes


def _reg(client, email: str, username: str) -> dict:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "username": username, "password": "StrongPassword123"},
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_drip_duel_and_dripfluencer_anti_fraud(test_env):
    client, upload_dir = test_env

    h_a = _reg(client, "alpha@example.com", "alpha_drip")
    h_b = _reg(client, "beta@example.com", "beta_drip")
    h_c = _reg(client, "gamma@example.com", "gamma_drip")

    fit_a = make_test_image_bytes(360, 480, (25, 25, 30), (200, 200, 200))
    fit_b = make_test_image_bytes(360, 480, (60, 80, 50), (30, 30, 30))

    # 1. Create a Drip Duel
    duel_res = client.post(
        "/api/duels",
        headers=h_a,
        files={
            "fit_a": ("fit_a.jpg", fit_a, "image/jpeg"),
            "fit_b": ("fit_b.jpg", fit_b, "image/jpeg"),
        },
        data={
            "title": "Which outfit wins for a college fest?",
            "occasion": "Fest",
            "aesthetic": "Streetwear",
            "duration_hours": "24",
        },
    )
    assert duel_res.status_code == 201, duel_res.text
    duel = duel_res.json()
    duel_id = duel["id"]
    assert duel["status"] == "active"

    # Vote once as User B -> succeeds
    vote_b = client.post(
        f"/api/duels/{duel_id}/vote",
        headers=h_b,
        json={"choice": "A"},
    )
    assert vote_b.status_code == 200
    assert vote_b.json()["votes_a"] == 1
    assert vote_b.json()["pct_a"] == 100

    # Duplicate vote by User B is strictly prevented with 409
    dup_b = client.post(
        f"/api/duels/{duel_id}/vote",
        headers=h_b,
        json={"choice": "B"},
    )
    assert dup_b.status_code == 409

    # Owner closes duel; subsequent vote by User C fails with 400
    closed = client.post(f"/api/duels/{duel_id}/close", headers=h_a)
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"

    late_vote = client.post(
        f"/api/duels/{duel_id}/vote",
        headers=h_c,
        json={"choice": "B"},
    )
    assert late_vote.status_code == 400

    # 2. Dripfluencer leaderboards + self-like anti-fraud
    post_a = client.post(
        "/api/community/posts",
        headers=h_a,
        files={"file": ("a.jpg", fit_a, "image/jpeg")},
        data={"occasion": "Fest", "aesthetic": "Streetwear", "caption": "Fit A"},
    ).json()
    post_b = client.post(
        "/api/community/posts",
        headers=h_b,
        files={"file": ("b.jpg", fit_b, "image/jpeg")},
        data={"occasion": "Date", "aesthetic": "Korean", "caption": "Fit B"},
    ).json()

    # Alpha likes their own post -> must NOT inflate valid creator leaderboard likes
    client.post(f"/api/community/posts/{post_a['id']}/like", headers=h_a)

    # Alpha & Gamma like Beta's post -> 2 valid likes for Beta
    client.post(f"/api/community/posts/{post_b['id']}/like", headers=h_a)
    client.post(f"/api/community/posts/{post_b['id']}/like", headers=h_c)

    # Gamma likes Alpha's post -> 1 valid like for Alpha (self-like ignored!)
    client.post(f"/api/community/posts/{post_a['id']}/like", headers=h_c)

    for cat in ("weekly", "all_time", "rising"):
        lb = client.get(f"/api/dripfluencer/leaderboards?category={cat}")
        assert lb.status_code == 200, lb.text
        entries = lb.json()["entries"]
        assert len(entries) == 2
        assert entries[0]["username"] == "beta_drip"
        assert entries[0]["valid_likes"] == 2
        assert entries[1]["username"] == "alpha_drip"
        assert entries[1]["valid_likes"] == 1

    # Aesthetic ranking filtered by Streetwear puts Alpha #1
    aes_lb = client.get("/api/dripfluencer/leaderboards?category=aesthetic&aesthetic=Streetwear")
    assert aes_lb.status_code == 200
    assert aes_lb.json()["entries"][0]["username"] == "alpha_drip"

    # Creator highlights & badges awarded
    hl = client.get("/api/dripfluencer/creators/alpha_drip")
    assert hl.status_code == 200
    badge_slugs = {b["slug"] for b in hl.json()["badges"]}
    assert "first_fit_drop" in badge_slugs
    assert "duel_host" in badge_slugs

    # Deleting duel cleans up both Fit A & Fit B files
    path_a = upload_dir / duel["fit_a_image_url"].removeprefix("/uploads/")
    path_b = upload_dir / duel["fit_b_image_url"].removeprefix("/uploads/")
    assert path_a.is_file() and path_b.is_file()
    assert client.delete(f"/api/duels/{duel_id}", headers=h_a).status_code == 200
    assert not path_a.exists() and not path_b.exists()
