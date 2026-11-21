const $ = id => document.getElementById(id);

// Edits target the record that was open when the request began.
export function createRecordManagement({ api, onUpdated, onDeleted, onError }) {
  let record = null, busy = false, revision = 0, noteLimit = null;
  const form = $("record-note-form"), dialog = $("delete-record-dialog");

  function message(id, text) {
    $(id).textContent = text;
    $(id).hidden = !text;
  }
  function updateControls() {
    $("edit-record-note").disabled = busy || !record || !noteLimit;
    $("delete-record").disabled = busy || !record;
    $("record-note").disabled = busy;
    $("cancel-record-note").disabled = busy;
    $("save-record-note").disabled = busy || !record || !noteLimit
      || $("record-note").value.trim() === (record.capture_note || "");
    $("cancel-delete-record").disabled = busy;
    $("confirm-delete-record").disabled = busy;
    $("edit-record-note").textContent = record?.capture_note ? "메모 수정" : "메모 남기기";
    $("record-note-count").textContent = noteLimit ? `${$("record-note").value.length} / ${noteLimit}자` : "";
  }
  function closeEditor() { form.hidden = true; message("record-note-error", ""); }

  $("edit-record-note").addEventListener("click", () => {
    if (busy || !record) return;
    $("record-note").value = record.capture_note || "";
    message("record-note-status", "");
    message("record-note-error", "");
    form.hidden = false;
    updateControls();
    $("record-note").focus({ preventScroll: true });
    form.scrollIntoView({ block: "nearest" });
  });
  $("record-note").addEventListener("input", updateControls);
  $("cancel-record-note").addEventListener("click", () => { closeEditor(); $("edit-record-note").focus(); });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !record || !noteLimit || !form.reportValidity()) return;
    const target = record, started = revision;
    busy = true;
    message("record-note-error", "");
    $("save-record-note").textContent = "저장 중…";
    updateControls();
    try {
      const updated = await api(`/api/analyses/${encodeURIComponent(target.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capture_note: $("record-note").value }),
      });
      if (record?.id === updated.id) record = updated;
      if (started === revision) {
        closeEditor();
        message("record-note-status", "메모를 저장했어요.");
        $("edit-record-note").focus({ preventScroll: true });
      }
      onUpdated(updated);
    } catch (error) {
      if (error.status === 404) onDeleted(target.id, true);
      else if (started === revision) message("record-note-error", error.message);
      else onError(`메모를 저장하지 못했어요. ${error.message}`);
    } finally {
      busy = false;
      $("save-record-note").textContent = "메모 저장";
      updateControls();
      if (started === revision && form.hidden) $("edit-record-note").focus({ preventScroll: true });
    }
  });

  $("delete-record").addEventListener("click", () => {
    if (busy || !record) return;
    $("delete-record-description").textContent = `${record.captured_on.replaceAll("-", ".")} 촬영 · 탐지 ${record.count}개`;
    message("delete-record-error", "");
    dialog.showModal();
  });
  $("cancel-delete-record").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  $("confirm-delete-record").addEventListener("click", async () => {
    if (busy || !record) return;
    const target = record, started = revision;
    busy = true;
    message("delete-record-error", "");
    $("confirm-delete-record").textContent = "삭제 중…";
    updateControls();
    try {
      await api(`/api/analyses/${encodeURIComponent(target.id)}`, { method: "DELETE" });
      dialog.close();
      onDeleted(target.id, false);
    } catch (error) {
      if (error.status === 404) { dialog.close(); onDeleted(target.id, true); }
      else if (started === revision) message("delete-record-error", error.message);
      else onError(`기록을 삭제하지 못했어요. ${error.message}`);
    } finally {
      busy = false;
      $("confirm-delete-record").textContent = "삭제하기";
      updateControls();
    }
  });

  return {
    setLimit(value) { noteLimit = value; $("record-note").maxLength = value; updateControls(); },
    setRecord(value) {
      revision++;
      record = value;
      closeEditor();
      if (dialog.open) dialog.close();
      message("record-note-status", "");
      $("record-note").value = record?.capture_note || "";
      updateControls();
    },
  };
}
