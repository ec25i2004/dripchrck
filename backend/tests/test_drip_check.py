from app.services.scoring import compute_drip_score
from tests.conftest import make_test_image_bytes


def test_deterministic_scoring_consistency():
    signals = {
        "colour_palette_cohesion": "strong",
        "contrast_balance": "intentional",
        "occasion_formality_alignment": "spot_on",
        "aesthetic_alignment_level": "high",
        "silhouette_balance": "clean",
        "garment_fit_quality": "tailored_or_intentional",
        "footwear_visible": True,
        "footwear_synergy": "strong",
        "accessories_count": 2,
        "accessories_cohesion": "elevated",
        "image_clarity": "full_body_clear",
    }
    first = compute_drip_score(occasion="Date", aesthetic="Korean", rubric_signals=signals, quick_fix_count=2)
    second = compute_drip_score(occasion="Date", aesthetic="Korean", rubric_signals=signals, quick_fix_count=2)

    assert first.overall_score == second.overall_score
    assert first.breakdown == second.breakdown
    assert 1.0 <= first.overall_score <= 9.8
    assert first.potential_improved_score >= first.overall_score


def test_drip_check_full_journey_and_ownership_isolation(test_env):
    client, upload_dir = test_env

    # Register User A
    reg_a = client.post(
        "/api/auth/register",
        json={"email": "usera@example.com", "username": "user_a", "password": "Password123"},
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    # Register User B
    reg_b = client.post(
        "/api/auth/register",
        json={"email": "userb@example.com", "username": "user_b", "password": "Password123"},
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    # Reject invalid occasion
    fit_bytes = make_test_image_bytes(420, 760)
    bad_occasion = client.post(
        "/api/drip-checks",
        headers=headers_a,
        files={"file": ("fit.jpg", fit_bytes, "image/jpeg")},
        data={"occasion": "Spacewalk", "aesthetic": "Streetwear"},
    )
    assert bad_occasion.status_code == 422

    # Valid Drip Check submission
    created = client.post(
        "/api/drip-checks",
        headers=headers_a,
        files={"file": ("fit.jpg", fit_bytes, "image/jpeg")},
        data={"occasion": "Fest", "aesthetic": "Streetwear", "save_result": "true"},
    )
    assert created.status_code == 201
    analysis = created.json()["analysis"]
    analysis_id = analysis["id"]

    assert analysis["occasion"] == "Fest"
    assert analysis["aesthetic"] == "Streetwear"
    assert analysis["analysis_mode"] == "demo_heuristic"
    assert "Demo/Heuristic Mode" in (analysis["uncertainty_notice"] or "")
    assert 1.0 <= analysis["overall_score"] <= 10.0
    assert analysis["potential_improved_score"] >= analysis["overall_score"]
    assert len(analysis["whats_working"]) >= 1
    assert len(analysis["needs_work"]) >= 1
    assert len(analysis["quick_fixes"]) >= 1
    assert len(analysis["accessory_suggestions"]) >= 1
    assert len(analysis["grooming_suggestions"]) >= 1

    # Saved image exists
    image_path = upload_dir / analysis["image_url"].removeprefix("/uploads/")
    assert image_path.is_file()

    # List previous Drip Checks
    listing = client.get("/api/drip-checks", headers=headers_a)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == analysis_id

    # Toggle save off and filter saved_only
    unsave = client.patch(
        f"/api/drip-checks/{analysis_id}/save",
        headers=headers_a,
        json={"is_saved": False},
    )
    assert unsave.status_code == 200
    assert unsave.json()["is_saved"] is False

    saved_only = client.get("/api/drip-checks?saved_only=true", headers=headers_a)
    assert saved_only.status_code == 200
    assert saved_only.json()["total"] == 0

    # User B cannot view or delete User A's Drip Check
    forbidden_get = client.get(f"/api/drip-checks/{analysis_id}", headers=headers_b)
    assert forbidden_get.status_code == 404

    forbidden_del = client.delete(f"/api/drip-checks/{analysis_id}", headers=headers_b)
    assert forbidden_del.status_code == 404

    # User A deletes Drip Check and stored image is cleaned up
    deleted = client.delete(f"/api/drip-checks/{analysis_id}", headers=headers_a)
    assert deleted.status_code == 200
    assert not image_path.exists()
