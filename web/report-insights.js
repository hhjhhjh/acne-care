import { captureConditionFields } from "./capture-context.js";

// Describes persisted observations only; it never infers a diagnosis or a cause.
export function buildReportInsights({ records, steps }) {
  const counts = records.map(record => record.count);
  const minimum = Math.min(...counts), maximum = Math.max(...counts);
  const deltas = counts.slice(1).map((count, index) => count - counts[index]);
  let observation;
  if (minimum === maximum) {
    observation = `선택한 ${records.length}개 기록의 탐지 개수는 모두 ${minimum}개예요. `
      + (minimum === 0 ? "모델이 놓친 부분이 있을 수 있으니 원본 사진도 함께 확인해 주세요."
        : "개수가 같아도 탐지 위치는 다를 수 있으니 사진도 함께 확인해 주세요.");
  } else {
    const flow = deltas.every(delta => delta <= 0) ? "기록 순서대로 유지되거나 줄었어요."
      : deltas.every(delta => delta >= 0) ? "기록 순서대로 유지되거나 늘었어요."
        : "중간 기록에서는 탐지 개수가 늘거나 줄었어요. 첫 기록과 마지막 기록뿐 아니라 중간 사진도 함께 살펴보세요.";
    observation = `선택한 ${records.length}개 기록에서 탐지 개수는 ${minimum}~${maximum}개였어요. ${flow}`;
  }

  const changed = [], missing = [];
  for (const [field, label] of captureConditionFields) {
    const values = records.map(record => record[field]);
    if (new Set(values.filter(Boolean)).size > 1) changed.push(label);
    if (values.some(value => !value)) missing.push(label);
  }
  const conditions = [];
  if (changed.length) conditions.push(`${changed.join("·")} 항목이 다르게 기록되어 있어요. 촬영 조건에 따라서도 탐지 결과가 달라질 수 있어요.`);
  if (missing.length) conditions.push(`${missing.join("·")} 기록이 빠진 사진이 있어 같은 환경에서 촬영했는지 확인하기 어려워요.`);
  if (!changed.length && !missing.length) conditions.push("모든 기록에 같은 촬영 조건이 기록되어 있어요. 사진에서도 조명과 각도, 보이는 피부 범위가 비슷한지 함께 확인해 주세요.");

  const comments = [
    { title: "탐지 개수의 흐름", body: observation, kind: "observation" },
    { title: "촬영 조건 확인", body: conditions.join(" "), kind: "context" },
  ];
  if (steps.some(step => !step.analysis_settings_match)) {
    comments.push({ title: "분석 설정을 확인해 주세요", kind: "notice",
      body: "기록 사이에 모델이나 탐지 설정이 바뀌었어요. 같은 사진도 설정에 따라 탐지 개수가 달라질 수 있으므로 개수 차이는 참고용으로 봐 주세요." });
  }
  comments.push({ title: "다음 기록을 위한 제안", kind: "guidance",
    body: "다음에도 같은 사람을 비슷한 조명·각도·거리에서 촬영해 주세요. 필터 사용 여부와 촬영 메모를 남기면 다음 비교에서 조건을 확인하기 좋아요." });
  return comments;
}
