import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReportInsights } from "../report-insights.js";

function result(counts, { capture = {}, changed = false } = {}) {
  return {
    records: counts.map((count, index) => ({ count, captured_on: `2026-11-${String(index + 1).padStart(2, "0")}`, ...capture })),
    steps: counts.slice(1).map(() => ({ analysis_settings_match: !changed })),
  };
}

test("중간에 늘었다 줄어든 기록을 일관된 감소로 설명하지 않는다", () => {
  const comment = buildReportInsights(result([16, 20, 4])).find(item => item.title === "탐지 개수의 흐름");
  assert.match(comment.body, /4~20개/);
  assert.match(comment.body, /늘거나 줄/);
  assert.doesNotMatch(comment.body, /순서대로 줄/);
});

test("개수가 같거나 모두 0이어도 피부가 정상이라고 판정하지 않는다", () => {
  const same = buildReportInsights(result([4, 4])).map(item => item.body).join(" ");
  const zero = buildReportInsights(result([0, 0])).map(item => item.body).join(" ");
  assert.match(same, /모두 4개/);
  assert.match(zero, /모두 0개/);
  assert.doesNotMatch(zero, /정상이에요|건강해졌|완치|Infinity|NaN/);
});

test("누락된 촬영 조건을 같은 조건으로 해석하지 않는다", () => {
  const comment = buildReportInsights(result([16, 4])).find(item => item.title === "촬영 조건 확인");
  assert.match(comment.body, /기록이 빠진/);
  assert.match(comment.body, /확인하기 어려/);
});

test("촬영 조건에 차이가 있거나 일부 기록이 누락되면 모두 설명한다", () => {
  const data = result([16, 8, 4]);
  data.records[0].capture_lighting = "밝고 고른 조명";
  data.records[1].capture_lighting = "어두운 조명";
  const comment = buildReportInsights(data).find(item => item.title === "촬영 조건 확인");
  assert.match(comment.body, /조명/);
  assert.match(comment.body, /다르게/);
  assert.match(comment.body, /기록이 빠진/);
});

test("모든 촬영 조건이 같다는 기록과 실제 촬영 환경이 같다는 판단을 구분한다", () => {
  const data = result([16, 4], { capture: { capture_lighting: "밝고 고른 조명", capture_angle: "정면", capture_distance: "가까이", capture_filter: "사용 안 함" } });
  const comment = buildReportInsights(data).find(item => item.title === "촬영 조건 확인");
  assert.match(comment.body, /같은 촬영 조건이 기록/);
  assert.match(comment.body, /사진에서도/);
});

test("중간에 분석 설정이 바뀌면 탐지 개수 해석에 주의를 표시한다", () => {
  const comments = buildReportInsights(result([16, 4, 16], { changed: true }));
  assert.ok(comments.some(item => item.title === "분석 설정을 확인해 주세요" && item.kind === "notice"));
  assert.ok(comments.some(item => item.title === "다음 기록을 위한 제안"));
});
