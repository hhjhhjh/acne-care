import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldShowWelcome } from "../welcome.js";

test("처음 여는 기본 주소에만 시작화면을 표시한다", () => {
  assert.equal(shouldShowWelcome("", false), true);
  assert.equal(shouldShowWelcome("?utm_source=demo", false), true);
  assert.equal(shouldShowWelcome("", true), false);
});

test("분석 결과와 두 시점 또는 여러 기록의 직접 링크는 바로 연다", () => {
  for (const search of ["?analysis=abc", "?record=a&record=b&view=report",
    "?previous=a&current=b", "?current=b", "?record="]) {
    assert.equal(shouldShowWelcome(search, false), false, search);
  }
});

test("기록 목록과 비교 및 리포트 주소에서는 시작화면을 생략한다", () => {
  for (const view of ["history", "comparison", "report"]) {
    assert.equal(shouldShowWelcome(`?view=${view}`, false), false);
  }
});
