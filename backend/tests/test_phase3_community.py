from tests.conftest import make_test_image_bytes


def _register_user(client, email: str, username: str) -> tuple[str, dict]:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "username": username, "password": "StrongPassword123"},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return token, {"Authorization": f"Bearer {token}"}


def test_community_feed_voting_moderation_and_blocking(test_env):
    client, upload_dir = test_env

    _, headers_a = _register_user(client, "creator@example.com", "creator_a")
    _, headers_b = _register_user(client, "voter_b@example.com", "voter_b")
    _, headers_c = _register_user(client, "voter_c@example.com", "voter_c")
    _, headers_d = _register_user(client, "voter_d@example.com", "voter_d")

    # User A creates a Drip Check first, then publishes a post linked to it
    fit_bytes = make_test_image_bytes(400, 720)
    dc_res = client.post(
        "/api/drip-checks",
        headers=headers_a,
        files={"file": ("fit.jpg", fit_bytes, "image/jpeg")},
        data={"occasion": "Date", "aesthetic": "Korean"},
    )
    assert dc_res.status_code == 201
    dc_id = dc_res.json()["analysis"]["id"]
    original_score = dc_res.json()["analysis"]["overall_score"]

    post_res = client.post(
        "/api/community/posts",
        headers=headers_a,
        data={
            "occasion": "Date",
            "aesthetic": "Korean",
            "caption": "Oversized trench + clean trousers for coffee date",
            "show_drip_score": "true",
            "drip_check_id": dc_id,
        },
    )
    assert post_res.status_code == 201, post_res.text
    post = post_res.json()
    post_id = post["id"]
    assert post["drip_score"] == original_score
    assert post["author"]["username"] == "creator_a"

    # Also test direct photo post upload
    direct_res = client.post(
        "/api/community/posts",
        headers=headers_a,
        files={"file": ("street.jpg", fit_bytes, "image/jpeg")},
        data={"occasion": "Fest", "aesthetic": "Streetwear", "caption": "Fest fit", "show_drip_score": "false"},
    )
    assert direct_res.status_code == 201
    direct_id = direct_res.json()["id"]
    direct_path = upload_dir / direct_res.json()["image_url"].removeprefix("/uploads/")
    assert direct_path.is_file()

    # Feed lists both posts
    feed = client.get("/api/community/posts", headers=headers_b)
    assert feed.status_code == 200
    assert feed.json()["total"] == 2

    # Like & Save toggle (prevent duplicate likes from same user)
    like1 = client.post(f"/api/community/posts/{post_id}/like", headers=headers_b)
    assert like1.status_code == 200
    assert like1.json()["likes_count"] == 1
    assert like1.json()["viewer_has_liked"] is True

    save1 = client.post(f"/api/community/posts/{post_id}/save", headers=headers_b)
    assert save1.status_code == 200
    assert save1.json()["viewer_has_saved"] is True

    saved_feed = client.get("/api/community/posts?saved_only=true", headers=headers_b)
    assert saved_feed.status_code == 200
    assert saved_feed.json()["total"] == 1

    # Structured Needs Work voting rejects non-allowlisted free-text criticism
    bad_vote = client.post(
        f"/api/community/posts/{post_id}/vote",
        headers=headers_b,
        json={"vote_type": "needs_work", "reasons": ["Free-text insult"]},
    )
    assert bad_vote.status_code == 422

    # Valid Fire vote, then switch to Needs Work with structured reason (1 vote per user)
    fire_vote = client.post(
        f"/api/community/posts/{post_id}/vote",
        headers=headers_b,
        json={"vote_type": "fire", "reasons": []},
    )
    assert fire_vote.status_code == 200
    assert fire_vote.json()["fire_count"] == 1
    assert fire_vote.json()["needs_work_count"] == 0

    changed_vote = client.post(
        f"/api/community/posts/{post_id}/vote",
        headers=headers_b,
        json={"vote_type": "needs_work", "reasons": ["Wrong footwear.", "Poor layering."]},
    )
    assert changed_vote.status_code == 200
    assert changed_vote.json()["fire_count"] == 0
    assert changed_vote.json()["needs_work_count"] == 1
    assert changed_vote.json()["needs_work_reasons_breakdown"]["Wrong footwear."] == 1

    # Community voting never mutates AI Drip Score
    dc_after = client.get(f"/api/drip-checks/{dc_id}", headers=headers_a)
    assert dc_after.json()["overall_score"] == original_score

    # Public creator profile
    pub_prof = client.get("/api/community/users/creator_a", headers=headers_b)
    assert pub_prof.status_code == 200
    assert pub_prof.json()["received_likes_count"] == 1
    assert len(pub_prof.json()["posts"]) == 2

    # Blocking hides creator_a posts from voter_b feed and profile
    blk = client.post("/api/community/users/creator_a/block", headers=headers_b)
    assert blk.status_code == 200
    feed_after_block = client.get("/api/community/posts", headers=headers_b)
    assert feed_after_block.json()["total"] == 0

    # Unblock restores visibility
    unblk = client.delete("/api/community/users/creator_a/block", headers=headers_b)
    assert unblk.status_code == 200
    assert client.get("/api/community/posts", headers=headers_b).json()["total"] == 2

    # Reporting: duplicate report blocked with 409; 3 distinct reports auto-hide post
    rep_b = client.post(
        f"/api/community/posts/{post_id}/report",
        headers=headers_b,
        json={"reason": "Spam or promotional content"},
    )
    assert rep_b.status_code == 201
    dup_b = client.post(
        f"/api/community/posts/{post_id}/report",
        headers=headers_b,
        json={"reason": "Spam or promotional content"},
    )
    assert dup_b.status_code == 409

    assert (
        client.post(
            f"/api/community/posts/{post_id}/report",
            headers=headers_c,
            json={"reason": "Spam or promotional content"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/community/posts/{post_id}/report",
            headers=headers_d,
            json={"reason": "Spam or promotional content"},
        ).status_code
        == 201
    )

    # Auto-hidden post is no longer returned in feed
    assert client.get(f"/api/community/posts/{post_id}", headers=headers_b).status_code == 404

    # Owner deletes direct post & stored file is removed
    assert client.delete(f"/api/community/posts/{direct_id}", headers=headers_a).status_code == 200
    assert not direct_path.exists()
