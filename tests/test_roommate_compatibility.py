from app.roommates import _compatibility_score


def test_compatibility_only_scores_preferences_present_on_both_profiles():
    mine = {
        "gender": "PUTRI", "campus": "UNRI", "budget": 500_000,
        "sleep_schedule": "FLEXIBLE", "cleanliness_level": 4,
    }
    candidate = {
        "gender": "PUTRI", "campus": "UNRI", "budget": 550_000,
        "sleep_schedule": "FLEXIBLE", "cleanliness_level": 5,
    }

    result = _compatibility_score(mine, candidate)

    assert result["score"] == 100
    assert {item["factor"] for item in result["compared_factors"]} == {
        "Preferensi gender", "Kampus", "Kisaran budget", "Jam istirahat", "Kebersihan"
    }


def test_compatibility_does_not_assume_missing_lifestyle_data_matches():
    result = _compatibility_score({"gender": "PUTRA"}, {"gender": "PUTRA"})

    assert result["score"] == 100
    assert len(result["compared_factors"]) == 1
