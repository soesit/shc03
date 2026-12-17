const form = document.querySelector("#memory-form");
const fileInput = document.querySelector("#photo-input");
const preview = document.querySelector("#preview-image");
const emptyPreview = document.querySelector("#dropzone-empty");
const dropzone = document.querySelector("#dropzone");
const saveButton = document.querySelector("#save-button");
const status = document.querySelector("#form-status");
const apiBase = window.APP_CONFIG?.apiBase || "/api";
const uploadsEnabled = window.APP_CONFIG?.uploadsEnabled !== false;

if (!uploadsEnabled) {
  saveButton.disabled = true;
  status.textContent = "Uploading is unavailable on this static deployment.";
  status.className = "form-status";
}

let selectedFile = null;

function chooseFile(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type)) {
    status.textContent = "Please choose a JPG, PNG, GIF, or WEBP image.";
    status.className = "form-status error";
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    status.textContent = "That picture is larger than 12 MB.";
    status.className = "form-status error";
    return;
  }

  selectedFile = file;
  saveButton.disabled = false;
  status.textContent = "This picture is ready to save.";
  status.className = "form-status";
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
  emptyPreview.hidden = true;
}

fileInput.addEventListener("change", () => chooseFile(fileInput.files[0]));

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
});

dropzone.addEventListener("drop", (event) => {
  chooseFile(event.dataTransfer.files[0]);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedFile) return;

  const formData = new FormData();
  formData.append("photo", selectedFile);
  formData.append("caption", document.querySelector("#caption-input").value);
  formData.append("date", document.querySelector("#date-input").value);
  saveButton.disabled = true;
  status.textContent = "Tucking this one away...";

  try {
    const response = await fetch(`${apiBase}/photos`, { method: "POST", body: formData });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "This memory could not be saved.");
    window.location.href = "/gallery";
  } catch (error) {
    status.textContent = error.message;
    status.className = "form-status error";
    saveButton.disabled = false;
  }
});
