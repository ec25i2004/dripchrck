from tests.conftest import make_test_image_bytes


def test_wardrobe_gap_fit_roulette_and_improve_my_fit(test_env):
    client, upload_dir = test_env

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "wardrobe@example.com",
            "username": "closet_pro",
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Verify categories endpoint returns all 9 required categories
    cats_res = client.get("/api/wardrobe/categories")
    assert cats_res.status_code == 200
    assert len(cats_res.json()) == 9

    # Upload 4 wardrobe items with distinct filenames & colours
    items = []
    uploads = [
        ("black_tee.jpg", (20, 20, 20)),
        ("olive_cargo.jpg", (75, 90, 50)),
        ("white_sneakers.jpg", (235, 235, 235)),
        ("silver_watch.jpg", (180, 185, 190)),
        ("grey_hoodie.jpg", (120, 120, 125)),
    ]
    for fname, rgb in uploads:
        img = make_test_image_bytes(320, 320, upper_rgb=rgb, lower_rgb=rgb)
        res = client.post(
            "/api/wardrobe/items",
            headers=headers,
            files={"file": (fname, img, "image/jpeg")},
        )
        assert res.status_code == 201, res.text
        items.append(res.json())

    tee = items[0]
    cargo = items[1]
    sneaker = items[2]
    assert tee["category_name"] == "T-shirts"
    assert cargo["category_name"] == "Cargo pants"
    assert sneaker["category_name"] == "Footwear"

    # Edit AI-generated tags
    patch = client.patch(
        f"/api/wardrobe/items/{tee['id']}",
        headers=headers,
        json={
            "name": "Boxy Heavyweight Tee",
            "main_colour": "Black",
            "aesthetic_tags": ["Streetwear", "Minimalist"],
        },
    )
    assert patch.status_code == 200
    assert patch.json()["name"] == "Boxy Heavyweight Tee"
    assert patch.json()["ai_tagged"] is False

    # Wardrobe Gap Analysis
    gaps = client.get("/api/wardrobe/gaps", headers=headers)
    assert gaps.status_code == 200
    gap_data = gaps.json()
    assert gap_data["total_items"] == 5
    assert "estimate" in gap_data["completeness_disclaimer"].lower()
    assert gap_data["potential_combinations_count"] >= 2
    assert "Jackets" in gap_data["low_variety_categories"]

    # Fit Roulette generation
    roulette = client.post(
        "/api/fit-roulette/generate",
        headers=headers,
        json={"occasion": "Fest", "aesthetic": "Streetwear", "count": 2},
    )
    assert roulette.status_code == 200
    combos = roulette.json()["combinations"]
    assert len(combos) >= 1
    first_combo = combos[0]
    combo_ids = [i["id"] for i in first_combo["items"]]
    assert 1.0 <= first_combo["drip_score"] <= 9.8

    # Replace top item in combo with hoodie
    replace_target = next(i["id"] for i in first_combo["items"] if i["category_name"] in ("T-shirts", "Hoodies"))
    replaced = client.post(
        "/api/fit-roulette/replace",
        headers=headers,
        json={
            "occasion": "Fest",
            "aesthetic": "Streetwear",
            "current_item_ids": combo_ids,
            "replace_item_id": replace_target,
        },
    )
    assert replaced.status_code == 200
    assert len(replaced.json()["replacement_candidates"]) >= 1
    assert replaced.json()["updated_combo"] is not None

    # Save outfit
    saved = client.post(
        "/api/fit-roulette/save",
        headers=headers,
        json={
            "title": "Fest Cargo Combo",
            "occasion": "Fest",
            "aesthetic": "Streetwear",
            "wardrobe_item_ids": combo_ids,
            "estimated_drip_score": first_combo["drip_score"],
            "explanation": first_combo["explanation"],
            "accessory_recommendations": first_combo["accessory_recommendations"],
        },
    )
    assert saved.status_code == 201
    saved_id = saved.json()["id"]

    saved_list = client.get("/api/fit-roulette/saved", headers=headers)
    assert saved_list.status_code == 200
    assert saved_list.json()["total"] == 1

    # Send Fit Roulette outfit directly to Drip Check
    sent = client.post(
        "/api/fit-roulette/send-to-drip-check",
        headers=headers,
        json={
            "occasion": "Fest",
            "aesthetic": "Streetwear",
            "wardrobe_item_ids": combo_ids,
            "save_result": True,
        },
    )
    assert sent.status_code == 201
    drip_analysis = sent.json()["analysis"]
    assert drip_analysis["id"]
    collage_path = upload_dir / drip_analysis["image_url"].removeprefix("/uploads/")
    assert collage_path.is_file()

    # Improve My Fit using owned wardrobe
    improved = client.post(
        f"/api/drip-checks/{drip_analysis['id']}/improve",
        headers=headers,
        json={"prompt": "Make it more streetwear", "use_wardrobe": True},
    )
    assert improved.status_code == 201
    imp_data = improved.json()
    assert len(imp_data["recommended_changes"]) >= 1
    assert len(imp_data["wardrobe_items_used"]) >= 1
    assert imp_data["estimated_new_score"] >= drip_analysis["overall_score"]

    imp_history = client.get(
        f"/api/drip-checks/{drip_analysis['id']}/improvements", headers=headers
    )
    assert imp_history.status_code == 200
    assert len(imp_history.json()) == 1

    # Delete saved outfit & wardrobe item (verifying image file cleanup)
    del_saved = client.delete(f"/api/fit-roulette/saved/{saved_id}", headers=headers)
    assert del_saved.status_code == 200

    tee_path = upload_dir / tee["image_url"].removeprefix("/uploads/")
    assert tee_path.is_file()
    del_item = client.delete(f"/api/wardrobe/items/{tee['id']}", headers=headers)
    assert del_item.status_code == 200
    assert not tee_path.exists()
