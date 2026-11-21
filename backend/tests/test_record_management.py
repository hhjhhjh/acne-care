import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.tests import test_analysis_api as api_fixtures


class RecordManagementAPITest(unittest.TestCase):
    client = api_fixtures.AnalysisAPITest.client
    upload = api_fixtures.AnalysisAPITest.upload

    def test_note_update_changes_only_the_note_and_is_visible_in_comparison(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            previous = self.upload(client, "2026-10-01")
            current = self.upload(client, "2026-10-02")
            original_image = client.get(current["original_image_url"]).content
            detector = client.app.state.analysis_service.detector
            with patch.object(detector, "detect", side_effect=AssertionError("must not rerun inference")):
                response = client.patch(f"/api/analyses/{current['id']}", json={"capture_note": "  세안 후 촬영  "})
            self.assertEqual(response.status_code, 200, response.text)
            updated = response.json()
            self.assertEqual(updated["capture_note"], "세안 후 촬영")
            self.assertEqual({**current, "capture_note": "세안 후 촬영"}, updated)
            self.assertEqual(client.get(current["original_image_url"]).content, original_image)
            listing = client.get("/api/analyses").json()["items"]
            self.assertEqual(next(item for item in listing if item["id"] == current["id"])["capture_note"], "세안 후 촬영")
            comparison = client.get("/api/comparisons", params={"previous_id": previous["id"], "current_id": current["id"]}).json()
            self.assertEqual(comparison["current"]["capture_note"], "세안 후 촬영")

    def test_note_can_be_cleared_and_invalid_edits_leave_it_unchanged(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            record = self.upload(client, "2026-10-01")
            url = f"/api/analyses/{record['id']}"
            self.assertEqual(client.patch(url, json={"capture_note": "기존 메모"}).status_code, 200)
            for payload in [{"capture_note": "가" * 161}, {"capture_note": "두 줄\n메모"},
                            {"capture_note": "메모", "count": 100}, {"capture_note": None}, {}]:
                with self.subTest(payload=payload):
                    self.assertEqual(client.patch(url, json=payload).status_code, 422)
                    self.assertEqual(client.get(url).json()["capture_note"], "기존 메모")
            response = client.patch(url, json={"capture_note": "  "})
            self.assertEqual(response.status_code, 200)
            self.assertIsNone(response.json()["capture_note"])

    def test_delete_removes_images_detections_and_comparison_access(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            root = Path(temp)
            previous = self.upload(client, "2026-10-01")
            current = self.upload(client, "2026-10-02")
            url = f"/api/analyses/{current['id']}"
            response = client.delete(url)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json(), {"deleted": True, "id": current["id"]})
            self.assertFalse((root / "media" / current["id"]).exists())
            for path in [url, current["original_image_url"], current["annotated_image_url"]]:
                self.assertEqual(client.get(path).status_code, 404)
            with sqlite3.connect(root / "app.sqlite3") as database:
                self.assertEqual(database.execute("SELECT COUNT(*) FROM detections WHERE analysis_id=?", (current["id"],)).fetchone()[0], 0)
            listing = client.get("/api/analyses").json()
            self.assertEqual([item["id"] for item in listing["items"]], [previous["id"]])
            self.assertEqual(client.get(previous["original_image_url"]).status_code, 200)
            self.assertEqual(client.get("/api/comparisons", params={"previous_id": previous["id"], "current_id": current["id"]}).status_code, 404)
            self.assertEqual(client.get("/api/comparisons/series", params={"record_id": [previous["id"], current["id"]]}).status_code, 404)
            self.assertEqual(client.delete(url).status_code, 404)

    def test_failed_image_removal_retains_database_record_and_can_be_retried(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            record = self.upload(client, "2026-10-01")
            url = f"/api/analyses/{record['id']}"
            with patch("acne_care.application.analysis.shutil.rmtree", side_effect=PermissionError("test removal failure")):
                with self.assertLogs("acne_care.api.app", level="ERROR"):
                    response = client.delete(url)
            self.assertEqual(response.status_code, 500)
            self.assertEqual(client.get(url).json()["count"], 1)
            self.assertEqual(client.get(record["original_image_url"]).status_code, 200)
            self.assertEqual(client.delete(url).status_code, 200)

    def test_missing_image_folder_does_not_prevent_deleting_the_stale_record(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            record = self.upload(client, "2026-10-01")
            shutil.rmtree(Path(temp) / "media" / record["id"])
            self.assertEqual(client.delete(f"/api/analyses/{record['id']}").status_code, 200)
            self.assertEqual(client.get("/api/analyses").json()["total"], 0)

    def test_mutations_reject_cross_origin_requests_and_missing_records(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp)) as client:
            record = self.upload(client, "2026-10-01")
            url = f"/api/analyses/{record['id']}"
            for method, payload in [("PATCH", {"capture_note": "변경"}), ("DELETE", None)]:
                self.assertEqual(client.request(method, url, json=payload, headers={"Origin": "https://unrelated.example"}).status_code, 403)
                for missing in ["invalid", "00000000-0000-0000-0000-000000000000"]:
                    self.assertEqual(client.request(method, f"/api/analyses/{missing}", json=payload).status_code, 404)
            self.assertIsNone(client.get(url).json()["capture_note"])

    def test_mobile_mutations_require_the_current_preview_origin(self):
        with tempfile.TemporaryDirectory() as temp, self.client(Path(temp), preview_address="192.168.1.10") as client:
            from backend.tests import test_analysis_service as fixtures
            origin = {"Origin": "http://192.168.1.10:8443"}
            response = client.post("/api/analyses", files={"file": ("photo.png", fixtures.image_bytes(), "image/png")}, data={"captured_on": "2026-10-01"}, headers=origin)
            url = f"/api/analyses/{response.json()['id']}"
            for method, payload in [("PATCH", {"capture_note": "휴대폰 메모"}), ("DELETE", None)]:
                self.assertEqual(client.request(method, url, json=payload).status_code, 403)
                self.assertEqual(client.request(method, url, json=payload, headers=origin).status_code, 200)
