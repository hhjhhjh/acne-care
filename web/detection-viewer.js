import { detectionCrop, detectionPosition } from "./visual-geometry.js";

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// The viewer only reads stored images and detections. Crops stay in the browser.
export function createDetectionViewer(container, { imageId } = {}) {
  const frame = element("div", "detection-image-frame");
  const stage = element("div", "detection-stage");
  const image = element("img", "detection-photo");
  if (imageId) image.id = imageId;
  const boxes = element("div", "detection-boxes");
  stage.append(image, boxes);
  frame.append(stage);
  const imageError = element("p", "viewer-error", "사진을 불러오지 못했어요. 서버 연결과 저장된 사진을 확인해 주세요.");
  imageError.setAttribute("role", "status");
  imageError.hidden = true;
  const guide = element("p", "viewer-guide", "사진의 상자를 누르거나 아래에서 번호를 선택하면 해당 부분을 확대할 수 있어요.");
  const picker = element("details", "detection-picker");
  const pickerTitle = element("summary", "");
  const chips = element("div", "detection-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "확대할 탐지 상자 선택");
  const scoreGuide = element("p", "viewer-guide detection-score-guide", "# 뒤 숫자는 사진의 상자 번호이고, 그다음 숫자는 모델의 탐지 점수예요.");
  picker.append(pickerTitle, scoreGuide, chips);
  const zoom = element("section", "detection-zoom");
  zoom.setAttribute("aria-label", "선택한 탐지 부분 확대");
  zoom.hidden = true;
  const zoomHeading = element("div", "zoom-heading");
  const zoomTitle = element("strong", "");
  const close = element("button", "text-button", "확대 닫기 ×");
  close.type = "button";
  zoomHeading.append(zoomTitle, close);
  const canvas = element("canvas", "detection-crop");
  canvas.width = canvas.height = 400;
  canvas.setAttribute("role", "img");
  const status = element("p", "muted");
  status.setAttribute("role", "status");
  const explanation = element("p", "viewer-guide", "원본 사진의 일부를 확대했어요. 테두리는 선택한 탐지 상자이며, 점수는 모델의 탐지 점수예요. 의학적 확률을 뜻하지 않아요.");
  zoom.append(zoomHeading, canvas, status, explanation);
  container.replaceChildren(frame, imageError, guide, picker, zoom);

  let record = null, annotated = true, selected = null, original = null, returnFocus = null;

  function updateSelected() {
    for (const node of [...boxes.children, ...chips.children]) {
      const active = Number(node.dataset.index) === selected;
      node.classList.toggle("selected", active);
      node.setAttribute("aria-pressed", String(active));
    }
  }

  function drawCrop() {
    if (selected === null || !record) return;
    canvas.hidden = true;
    if (!original?.complete) { status.textContent = "확대할 원본 사진을 불러오는 중이에요."; return; }
    if (!original.naturalWidth) { status.textContent = "확대할 원본 사진을 불러오지 못했어요."; return; }
    const detection = record.detections[selected];
    const crop = detectionCrop(detection.box, record.width, record.height);
    const context = canvas.getContext("2d");
    canvas.height = Math.round(canvas.width * crop.height / crop.width);
    context.drawImage(original, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    const scale = canvas.width / crop.width, box = detection.box;
    context.strokeStyle = getComputedStyle(container).getPropertyValue("--accent").trim();
    context.lineWidth = 2;
    context.strokeRect((box.x_min - crop.x) * scale, (box.y_min - crop.y) * scale,
      (box.x_max - box.x_min) * scale, (box.y_max - box.y_min) * scale);
    canvas.setAttribute("aria-label", `상자 #${selected + 1} 주변 원본 사진 확대 · 모델 탐지 점수 ${detection.confidence.toFixed(2)}`);
    canvas.hidden = false;
    status.textContent = `상자 #${selected + 1} · 모델 탐지 점수 ${detection.confidence.toFixed(2)}`;
  }

  function selectDetection(index, trigger) {
    selected = index;
    returnFocus = trigger;
    zoomTitle.textContent = `상자 #${index + 1} 자세히 보기`;
    zoom.hidden = false;
    updateSelected();
    drawCrop();
    zoom.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function clearSelection() {
    selected = null;
    zoom.hidden = true;
    updateSelected();
  }
  close.addEventListener("click", () => {
    clearSelection();
    if (returnFocus?.isConnected && !returnFocus.closest("[hidden]")) returnFocus.focus({ preventScroll: true });
  });
  image.addEventListener("error", () => { imageError.hidden = false; boxes.hidden = true; });
  image.addEventListener("load", () => { imageError.hidden = true; boxes.hidden = !annotated; });

  function setAnnotated(value) {
    annotated = value;
    if (!record) return;
    clearSelection();
    boxes.hidden = !annotated;
    guide.textContent = annotated
      ? "사진의 상자를 누르거나 아래에서 번호를 선택하면 해당 부분을 확대할 수 있어요."
      : "아래에서 상자 번호를 선택하면 해당 부분의 원본 사진을 확대할 수 있어요.";
    imageError.hidden = true;
    image.src = annotated ? record.annotated_image_url : record.original_image_url;
    image.alt = `${record.captured_on} 촬영 ${annotated ? "여드름 탐지 결과" : "원본 사진"}`;
  }

  return {
    setAnnotated,
    render(value, showAnnotated = true) {
      record = value;
      clearSelection();
      picker.open = false;
      stage.style.setProperty("--photo-ratio", record.width / record.height);
      pickerTitle.textContent = `상자 번호로 확대하기 · ${record.detections.length}개`;
      guide.hidden = picker.hidden = !record.detections.length;
      boxes.replaceChildren();
      chips.replaceChildren();
      record.detections.forEach((detection, index) => {
        const label = `#${index + 1} · ${detection.confidence.toFixed(2)}`;
        const box = element("button", "detection-hotspot");
        box.type = "button";
        box.dataset.index = index;
        box.title = `상자 ${label} 확대 보기`;
        box.setAttribute("aria-label", box.title);
        box.setAttribute("aria-pressed", "false");
        for (const [property, percent] of Object.entries(detectionPosition(detection.box, record.width, record.height))) {
          box.style[property] = `${percent}%`;
        }
        box.addEventListener("click", () => selectDetection(index, box));
        const chip = element("button", "detection-chip", label);
        chip.type = "button";
        chip.dataset.index = index;
        chip.setAttribute("aria-label", box.title);
        chip.setAttribute("aria-pressed", "false");
        chip.addEventListener("click", () => selectDetection(index, chip));
        boxes.append(box);
        chips.append(chip);
      });
      // A fresh image object prevents a previous record's late load from replacing this crop.
      const source = new Image();
      original = source;
      source.addEventListener("load", () => { if (original === source) drawCrop(); });
      source.addEventListener("error", () => { if (original === source) drawCrop(); });
      source.src = record.original_image_url;
      setAnnotated(showAnnotated);
    },
  };
}
