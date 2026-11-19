import assert from "node:assert/strict";
import { test } from "node:test";
import { detectionCrop, detectionPosition, timelineLayout } from "../visual-geometry.js";

test("확대 영역은 사진 가장자리에서도 이미지 안에 머문다", () => {
  for (const box of [
    { x_min: 0, y_min: 0, x_max: 10, y_max: 12 },
    { x_min: 990, y_min: 790, x_max: 1000, y_max: 800 },
  ]) {
    const crop = detectionCrop(box, 1000, 800);
    assert.ok(crop.x >= 0 && crop.y >= 0);
    assert.ok(crop.x + crop.width <= 1000 && crop.y + crop.height <= 800);
    assert.ok(crop.x <= box.x_min && crop.x + crop.width >= box.x_max);
    assert.ok(crop.y <= box.y_min && crop.y + crop.height >= box.y_max);
  }
});

test("아주 작은 사진이나 가로로 긴 상자도 확대 영역에 모두 포함된다", () => {
  assert.deepEqual(detectionCrop({ x_min: 0, y_min: 0, x_max: 16, y_max: 20 }, 16, 20),
    { x: 0, y: 0, width: 16, height: 20 });
  const crop = detectionCrop({ x_min: 10, y_min: 20, x_max: 190, y_max: 30 }, 200, 100);
  assert.equal(crop.width, 200);
  assert.equal(crop.height, 100);
});

test("상자 위치는 원본 비율에 맞춰 표시되어 가로와 세로 사진에 모두 대응한다", () => {
  assert.deepEqual(detectionPosition({ x_min: 100, y_min: 400, x_max: 300, y_max: 600 }, 1000, 2000),
    { left: 10, top: 20, width: 20, height: 10 });
});

test("탐지 개수가 모두 0이어도 그래프 눈금과 점 좌표는 유효하다", () => {
  const layout = timelineLayout([{ count: 0 }, { count: 0 }]);
  assert.ok(layout.maximum > 0);
  assert.equal(layout.points[0].y, layout.points[1].y);
  assert.ok(layout.points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)));
});

test("같은 날짜의 기록도 별도 위치를 갖고 그래프가 0부터 같은 눈금을 쓴다", () => {
  const layout = timelineLayout([
    { count: 16, captured_on: "2026-11-01" },
    { count: 16, captured_on: "2026-11-01" },
    { count: 4, captured_on: "2026-11-07" },
  ]);
  assert.ok(layout.maximum >= 16);
  assert.ok(layout.points[0].x < layout.points[1].x);
  assert.equal(layout.points[0].y, layout.points[1].y);
  assert.ok(layout.points[2].y > layout.points[1].y);
  assert.ok(layout.points.every(point => point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100));
});

test("기록이 하나여도 그래프의 점은 중앙에 표시된다", () => {
  assert.equal(timelineLayout([{ count: 4 }]).points[0].x, 50);
});
