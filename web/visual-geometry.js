// Coordinates refer to the EXIF-corrected original saved with each analysis.
export function detectionPosition(box, width, height) {
  return {
    left: box.x_min / width * 100,
    top: box.y_min / height * 100,
    width: (box.x_max - box.x_min) / width * 100,
    height: (box.y_max - box.y_min) / height * 100,
  };
}

export function detectionCrop(box, width, height) {
  const side = Math.max(96, (box.x_max - box.x_min) * 2.5, (box.y_max - box.y_min) * 2.5);
  const cropWidth = Math.min(side, width), cropHeight = Math.min(side, height);
  return {
    x: Math.max(0, Math.min(width - cropWidth, (box.x_min + box.x_max - cropWidth) / 2)),
    y: Math.max(0, Math.min(height - cropHeight, (box.y_min + box.y_max - cropHeight) / 2)),
    width: cropWidth,
    height: cropHeight,
  };
}

// Horizontal spacing represents record order, including separate same-day records.
// Vertical percentages are measured downward from the top of the plot.
export function timelineLayout(records) {
  const highest = Math.max(0, ...records.map(record => record.count));
  const maximum = Math.max(4, Math.ceil(highest / 4) * 4);
  return {
    maximum,
    points: records.map((record, index) => ({
      x: records.length === 1 ? 50 : index / (records.length - 1) * 100,
      y: (1 - record.count / maximum) * 100,
    })),
  };
}
