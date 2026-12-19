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
let uploadFilename = "memory.jpg";
const captionInput = document.querySelector("#caption-input");
const dateInput = document.querySelector("#date-input");

function updateSaveButton() {
  saveButton.disabled =
    !selectedFile ||
    !dateInput.value ||
    !captionInput.value.trim() ||
    !uploadsEnabled;
}

captionInput.addEventListener("input", updateSaveButton);
dateInput.addEventListener("input", updateSaveButton);

async function convertToJpeg(file) {
  if (file.type === "image/jpeg") return file;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const maxDimension = 2400;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("This image could not be converted."));
        return;
      }
      resolve(new File([blob], "memory.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.88);
  });
}

async function chooseFile(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    status.textContent = "Please choose a JPG, PNG, or WEBP image.";
    status.className = "form-status error";
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    status.textContent = "That picture is larger than 15 MB.";
    status.className = "form-status error";
    return;
  }

  try {
    status.textContent = "Preparing this picture...";
    selectedFile = await convertToJpeg(file);
    uploadFilename = "memory.jpg";
    updateSaveButton();
    status.textContent = "This picture is ready to save as JPG.";
    status.className = "form-status";
    preview.src = URL.createObjectURL(selectedFile);
    preview.hidden = false;
    emptyPreview.hidden = true;
  } catch (error) {
    selectedFile = null;
    saveButton.disabled = true;
    status.textContent = error.message;
    status.className = "form-status error";
  }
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
  formData.append("photo", selectedFile, uploadFilename);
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
