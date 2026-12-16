def test_register_login_logout_and_password_reset(test_env):
    client, _ = test_env

    # Register
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "dripuser@example.com",
            "username": "DripKing_01",
            "display_name": "Drip King",
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert reg.json()["onboarding_completed"] is False

    # Duplicate email or username fails cleanly with 409
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "dripuser@example.com",
            "username": "another_user",
            "password": "StrongPassword123",
        },
    )
    assert dup.status_code == 409

    # Protected route works with token
    me = client.get("/api/profile/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["username"] == "dripking_01"

    # Unauthenticated request rejected
    unauth = client.get("/api/profile/me")
    assert unauth.status_code == 401

    # Logout revokes current token
    logout = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert logout.status_code == 200

    revoked_attempt = client.get("/api/profile/me", headers={"Authorization": f"Bearer {token}"})
    assert revoked_attempt.status_code == 401

    # Login via username fails with wrong password
    bad_login = client.post(
        "/api/auth/login",
        json={"identifier": "dripking_01", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Password reset flow
    reset_req = client.post("/api/auth/password-reset/request", json={"email": "dripuser@example.com"})
    assert reset_req.status_code == 200
    reset_token = reset_req.json()["dev_reset_token"]
    assert reset_token

    reset_confirm = client.post(
        "/api/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "NewStrongPassword456"},
    )
    assert reset_confirm.status_code == 200

    # Reuse of same reset token fails
    reuse = client.post(
        "/api/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "AnotherPassword789"},
    )
    assert reuse.status_code == 400

    # Login with new password succeeds
    new_login = client.post(
        "/api/auth/login",
        json={"identifier": "dripuser@example.com", "password": "NewStrongPassword456"},
    )
    assert new_login.status_code == 200
