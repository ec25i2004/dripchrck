from tests.conftest import make_test_image_bytes


def test_onboarding_profile_avatar_and_account_deletion(test_env):
    client, upload_dir = test_env

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "stylist@example.com",
            "username": "stylist_z",
            "password": "Password12345",
        },
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Onboarding with aesthetics + skip optional
    onb = client.post(
        "/api/profile/onboarding",
        headers=headers,
        json={"preferred_aesthetics": ["Streetwear", "Korean"], "skip_optional": True},
    )
    assert onb.status_code == 200
    assert onb.json()["onboarding_completed"] is True
    assert onb.json()["profile"]["preferred_aesthetics"] == ["Streetwear", "Korean"]

    # Reject unsupported aesthetic
    bad_onb = client.post(
        "/api/profile/onboarding",
        headers=headers,
        json={"preferred_aesthetics": ["InvalidStyle"], "skip_optional": False},
    )
    assert bad_onb.status_code == 422

    # Update profile bio and privacy
    patch = client.patch(
        "/api/profile/me",
        headers=headers,
        json={"display_name": "Zoe Stylist", "bio": "Oversized silhouettes only.", "is_private": True},
    )
    assert patch.status_code == 200
    assert patch.json()["profile"]["display_name"] == "Zoe Stylist"
    assert patch.json()["profile"]["is_private"] is True

    # Invalid avatar file rejected
    bad_avatar = client.post(
        "/api/profile/me/avatar",
        headers=headers,
        files={"file": ("evil.txt", b"not an image", "text/plain")},
    )
    assert bad_avatar.status_code == 400

    # Valid avatar upload saved
    img_bytes = make_test_image_bytes(300, 300)
    avatar = client.post(
        "/api/profile/me/avatar",
        headers=headers,
        files={"file": ("avatar.jpg", img_bytes, "image/jpeg")},
    )
    assert avatar.status_code == 200
    avatar_url = avatar.json()["profile"]["avatar_url"]
    assert avatar_url.startswith("/uploads/avatars/")
    saved_avatar_path = upload_dir / avatar_url.removeprefix("/uploads/")
    assert saved_avatar_path.is_file()

    # Account deletion cleans up DB and avatar file
    deleted = client.delete("/api/profile/me", headers=headers)
    assert deleted.status_code == 200
    assert not saved_avatar_path.exists()

    # Token is now invalid because user no longer exists
    after = client.get("/api/profile/me", headers=headers)
    assert after.status_code == 401
