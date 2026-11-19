import { createDetectionViewer } from "./detection-viewer.js";
import { renderCaptureContext } from "./capture-context.js";
import { timelineLayout } from "./visual-geometry.js";

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function createPhotoTimeline(container) {
  const chartHeading = element("div", "timeline-heading");
  chartHeading.append(element("div", "", "촬영 기록의 흐름"), element("span", "timeline-record-total"));
  const chartScroll = element("div", "timeline-chart-scroll");
  const plot = element("div", "timeline-plot");
  const canvas = element("canvas", "timeline-canvas");
  canvas.setAttribute("aria-hidden", "true");
  const pointControls = element("div", "timeline-points");
  pointControls.setAttribute("role", "group");
  pointControls.setAttribute("aria-label", "탐지 개수 그래프에서 촬영 기록 선택");
  plot.append(canvas, pointControls);
  chartScroll.append(plot);
  const help = element("p", "timeline-help", "점을 누르면 아래 사진이 바뀌어요. 세로축은 탐지 개수이며 가로 간격은 날짜 차이와 관계없이 기록 순서대로 표시해요.");
  const strip = element("div", "photo-timeline-strip");
  strip.setAttribute("role", "group");
  strip.setAttribute("aria-label", "촬영 날짜별 사진 선택");
  const selectedCard = element("section", "timeline-selected");
  const heading = element("div", "timeline-selected-heading");
  const date = element("h3", "timeline-selected-date");
  const count = element("strong", "timeline-selected-count");
  const caption = element("p", "timeline-selected-caption");
  caption.setAttribute("role", "status");
  const navigation = element("div", "timeline-navigation");
  const previous = element("button", "", "← 이전 사진");
  const next = element("button", "", "다음 사진 →");
  previous.type = next.type = "button";
  navigation.append(previous, next);
  heading.append(date, count, navigation);
  const body = element("div", "timeline-selected-body");
  const photo = element("div", "timeline-selected-photo");
  const viewer = createDetectionViewer(photo);
  const context = element("div", "timeline-selected-context");
  const contextTitle = element("h4", "", "이날의 촬영 조건과 메모");
  const contextFields = element("div", "");
  const change = element("p", "timeline-change-note");
  context.append(contextTitle, contextFields, change);
  body.append(photo, context);
  selectedCard.append(heading, caption, body);
  container.replaceChildren(chartHeading, chartScroll, help, strip, selectedCard);

  let result = null, selected = 0, annotated = true, getChangedLabels;
  let graph = null, revealPending = false;

  function revealSelectedRecord() {
    const thumbnail = strip.children[selected];
    strip.scrollTo({ left: thumbnail.offsetLeft - (strip.clientWidth - thumbnail.clientWidth) / 2, behavior: "instant" });
    const point = pointControls.children[selected];
    chartScroll.scrollTo({ left: parseFloat(point.style.left) - chartScroll.clientWidth / 2, behavior: "instant" });
  }

  function drawChart() {
    if (!result || !plot.clientWidth) return;
    const width = plot.clientWidth, height = 240;
    const left = 48, right = width - 28, top = 36, bottom = 186;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    const colors = getComputedStyle(plot);
    ctx.scale(ratio, ratio);
    ctx.font = "11px -apple-system, sans-serif";
    ctx.textAlign = "right";
    for (let tick = 0; tick <= 4; tick++) {
      const y = bottom - (bottom - top) * tick / 4;
      ctx.strokeStyle = colors.getPropertyValue("--chart-grid").trim();
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
      ctx.fillStyle = colors.getPropertyValue("--muted").trim();
      ctx.fillText(`${graph.maximum * tick / 4}`, left - 10, y + 4);
    }
    graph.points.forEach((point, index) => {
      const x = left + (right - left) * point.x / 100;
      const y = top + (bottom - top) * point.y / 100;
      if (index) {
        const previousPoint = graph.points[index - 1];
        const changed = !result.steps[index - 1].analysis_settings_match;
        ctx.strokeStyle = changed ? "#a3783f" : colors.getPropertyValue("--chart-line").trim();
        ctx.lineWidth = 2.5;
        ctx.setLineDash(changed ? [5, 5] : []);
        ctx.beginPath();
        ctx.moveTo(left + (right - left) * previousPoint.x / 100, top + (bottom - top) * previousPoint.y / 100);
        ctx.lineTo(x, y); ctx.stroke();
      }
      const button = pointControls.children[index];
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      const label = plot.querySelectorAll(".timeline-axis-date")[index];
      label.style.left = `${x}px`;
    });
    if (revealPending) { revealSelectedRecord(); revealPending = false; }
  }

  function selectRecord(index, reveal = true) {
    selected = index;
    const record = result.records[index];
    date.textContent = record.captured_on.replaceAll("-", ".");
    count.textContent = `탐지 ${record.count}개`;
    caption.textContent = `${index + 1} / ${result.records.length}번째 기록 · 분석 ${new Date(record.created_at).toLocaleString("ko-KR")} · ${record.id.slice(0, 8)}`;
    previous.disabled = index === 0;
    next.disabled = index === result.records.length - 1;
    renderCaptureContext(contextFields, record);
    const changed = index === 0 ? [] : getChangedLabels(result.steps[index - 1]);
    change.hidden = !changed.length;
    change.textContent = `이전 기록과 ${changed.join(", ")} 설정이 달라요. 그래프의 점선으로 표시했어요.`;
    viewer.render(record, annotated);
    for (const controls of [pointControls, strip]) {
      [...controls.children].forEach((button, position) => {
        button.classList.toggle("selected", position === selected);
        button.setAttribute("aria-pressed", String(position === selected));
      });
    }
    if (reveal) revealSelectedRecord();
  }

  for (const group of [pointControls, strip]) group.addEventListener("keydown", event => {
    const index = [...group.children].indexOf(event.target);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === "Home" ? 0 : event.key === "End" ? result.records.length - 1
      : Math.max(0, Math.min(result.records.length - 1, index + (event.key === "ArrowRight" ? 1 : -1)));
    selectRecord(target);
    group.children[target].focus({ preventScroll: true });
  });
  previous.addEventListener("click", () => selectRecord(selected - 1));
  next.addEventListener("click", () => selectRecord(selected + 1));
  new ResizeObserver(drawChart).observe(plot);

  return {
    setAnnotated(value) { annotated = value; viewer.setAnnotated(value); },
    render(value, changedLabels) {
      result = value;
      getChangedLabels = changedLabels;
      annotated = true;
      graph = timelineLayout(result.records);
      chartHeading.lastChild.textContent = `${result.records.length}개의 기록`;
      plot.style.minWidth = `${Math.max(280, result.records.length * 76 + 40)}px`;
      pointControls.replaceChildren();
      strip.replaceChildren();
      plot.querySelectorAll(".timeline-axis-date").forEach(label => label.remove());
      result.records.forEach((record, index) => {
        const sameDay = result.records.filter(item => item.captured_on === record.captured_on).length > 1;
        const label = `${record.captured_on} · ${index + 1}번째 기록 · 탐지 ${record.count}개`;
        const point = element("button", "timeline-point");
        point.type = "button";
        point.setAttribute("aria-label", label);
        point.append(element("span", "timeline-point-count", `${record.count}`), element("span", "timeline-dot"));
        point.addEventListener("click", () => selectRecord(index));
        pointControls.append(point);
        const dateLabel = element("span", "timeline-axis-date", record.captured_on.slice(5).replace("-", "."));
        dateLabel.setAttribute("aria-hidden", "true");
        plot.append(dateLabel);
        const thumbnail = element("button", "photo-timeline-item");
        thumbnail.type = "button";
        thumbnail.setAttribute("aria-label", label);
        const image = element("img", "");
        image.src = record.original_image_url;
        image.alt = "";
        const fallback = element("span", "timeline-thumbnail-error", "사진 없음");
        fallback.hidden = true;
        image.addEventListener("error", () => { image.hidden = true; fallback.hidden = false; });
        thumbnail.append(image, fallback, element("time", "", record.captured_on.replaceAll("-", ".")),
          element("strong", "", `${record.count}개`));
        thumbnail.querySelector("time").dateTime = record.captured_on;
        if (sameDay) thumbnail.append(element("small", "", `${index + 1}번째 기록`));
        thumbnail.addEventListener("click", () => selectRecord(index));
        strip.append(thumbnail);
      });
      selectRecord(result.records.length - 1, false);
      revealPending = true;
      drawChart();
    },
  };
}
