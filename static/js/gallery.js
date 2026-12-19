async function loadGallery() {
  const grid = document.querySelector("#gallery-grid");
  const empty = document.querySelector("#gallery-empty");
  const count = document.querySelector("#gallery-count");
  const photoDialog = document.querySelector("#photo-dialog");
  const dialogImage = document.querySelector("#dialog-image");
  const dialogPlaceholder = document.querySelector("#dialog-placeholder");
  const dialogCaption = document.querySelector("#dialog-caption");
  const dialogDate = document.querySelector("#dialog-date");
  const uploadDialog = document.querySelector("#upload-dialog");
  const editDialog = document.querySelector("#edit-dialog");
  let editingId = null;

  function formatDate(dateValue) {
    if (!dateValue) return "saved with love";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return dateValue;
    const [year, month, day] = dateValue.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(year, month - 1, day));
  }

  function openPhoto(photo) {
    dialogCaption.textContent = photo.caption || "A little moment";
    dialogDate.textContent = formatDate(photo.date);
    if (photo.url) {
      dialogImage.src = photo.url;
      dialogImage.alt = photo.caption || "A favorite memory";
      dialogImage.hidden = false;
      dialogPlaceholder.hidden = true;
    } else {
      dialogImage.removeAttribute("src");
      dialogImage.hidden = true;
      dialogPlaceholder.hidden = false;
    }
    photoDialog.showModal();
  }

  function createPhotoCard(photo) {
    const card = document.createElement("article");
    card.className = "gallery-card";

    const view = document.createElement("button");
    view.type = "button";
    view.className = "gallery-card-view";
    view.setAttribute("aria-label", `Enlarge ${photo.caption || "A little moment"}`);
    if (photo.url) {
      const image = document.createElement("img");
      image.src = photo.url;
      image.alt = photo.caption || "A favorite memory";
      view.append(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "card-placeholder";
      placeholder.textContent = "PHOTO";
      view.append(placeholder);
    }

    const figcaption = document.createElement("span");
    figcaption.className = "gallery-card-caption";
    const title = document.createElement("h2");
    title.textContent = photo.caption || "A little moment";
    const date = document.createElement("p");
    date.textContent = formatDate(photo.date);
    figcaption.append(title, date);
    view.append(figcaption);
    view.addEventListener("click", () => openPhoto(photo));

    const actions = document.createElement("div");
    actions.className = "gallery-card-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => {
      editingId = photo.id;
      document.querySelector("#edit-caption").value = photo.caption || "";
      document.querySelector("#edit-date").value = photo.date || "";
      document.querySelector("#edit-status").textContent = "";
      editDialog.showModal();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", async () => {
      if (!window.confirm("Delete this picture permanently?")) return;
      remove.disabled = true;
      try {
        const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}`, {
          method: "DELETE",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "This photo could not be deleted.");
        await resync();
      } catch (error) {
        window.alert(error.message);
        remove.disabled = false;
      }
    });
    actions.append(edit, remove);
    card.append(view, actions);
    return card;
  }

  async function resync() {
    const response = await fetch("/api/photos", { cache: "no-store" });
    if (!response.ok) throw new Error("The album could not be opened.");
    const photos = await response.json();
    grid.querySelectorAll(".gallery-card").forEach((card) => card.remove());
    count.textContent = `${photos.length} little ${photos.length === 1 ? "memory" : "memories"}`;
    if (photos.length) empty.hidden = true;
    else empty.hidden = false;
    photos.forEach((photo) => grid.append(createPhotoCard(photo)));
  }

  async function convertToJpeg(file) {
    if (file.type === "image/jpeg") return file;
    const bitmap = await createImageBitmap(file);
    const maxDimension = 2400;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("This image could not be converted."));
        resolve(new File([blob], "memory.jpeg", { type: "image/jpeg" }));
      }, "image/jpeg", 0.88);
    });
  }

  let selectedFile = null;
  const uploadPhoto = document.querySelector("#upload-photo");
  const uploadPreview = document.querySelector("#upload-preview");
  const uploadPlaceholder = document.querySelector("#upload-placeholder");
  const uploadSave = document.querySelector("#upload-save");
  const uploadStatus = document.querySelector("#upload-status");
  const uploadCaption = document.querySelector("#upload-caption");
  const uploadDate = document.querySelector("#upload-date");

  function updateUploadButton() {
    uploadSave.disabled = !selectedFile || !uploadCaption.value.trim() || !uploadDate.value;
  }
  uploadCaption.addEventListener("input", updateUploadButton);
  uploadDate.addEventListener("input", updateUploadButton);
  uploadPhoto.addEventListener("change", async () => {
    const file = uploadPhoto.files[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      uploadStatus.textContent = "Please choose a JPG, PNG, or WEBP image.";
      selectedFile = null;
      updateUploadButton();
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      uploadStatus.textContent = "That picture is larger than 15 MB.";
      selectedFile = null;
      updateUploadButton();
      return;
    }
    try {
      uploadStatus.textContent = "Preparing this picture...";
      selectedFile = await convertToJpeg(file);
      uploadPreview.src = URL.createObjectURL(selectedFile);
      uploadPreview.hidden = false;
      uploadPlaceholder.hidden = true;
      uploadStatus.textContent = "This picture is ready to save.";
      updateUploadButton();
    } catch (error) {
      selectedFile = null;
      uploadStatus.textContent = error.message;
      updateUploadButton();
    }
  });

  document.querySelector("#upload-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selectedFile) return;
    const formData = new FormData();
    formData.append("photo", selectedFile, "memory.jpeg");
    formData.append("caption", uploadCaption.value);
    formData.append("date", uploadDate.value);

    uploadSave.disabled = true;
    uploadStatus.textContent = "Tucking this one away...";
    const progress = document.querySelector("#upload-progress");
    progress.hidden = false;
    progress.value = 0;

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.addEventListener("progress", (progressEvent) => {
      if (progressEvent.lengthComputable) {
        progress.value = Math.round((progressEvent.loaded / progressEvent.total) * 100);
      }
    });
    xhr.addEventListener("load", async () => {
      let result = {};
      try { result = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status < 200 || xhr.status >= 300) {
        uploadStatus.textContent = result.error || "This memory could not be saved.";
        uploadSave.disabled = false;
        progress.hidden = true;
        return;
      }
      uploadDialog.close();
      await resync();
    });
    xhr.addEventListener("error", () => {
      uploadStatus.textContent = "The upload connection failed.";
      uploadSave.disabled = false;
      progress.hidden = true;
    });
    xhr.send(formData);
  });

  document.querySelector("#open-upload-dialog").addEventListener("click", () => uploadDialog.showModal());
  document.querySelector("#empty-add-button").addEventListener("click", () => uploadDialog.showModal());
  document.querySelector("#upload-close").addEventListener("click", () => uploadDialog.close());
  document.querySelector("#edit-close").addEventListener("click", () => editDialog.close());
  document.querySelector("#dialog-close").addEventListener("click", () => photoDialog.close());
  photoDialog.addEventListener("click", (event) => {
    if (event.target === photoDialog) photoDialog.close();
  });
  uploadDialog.addEventListener("click", (event) => {
    if (event.target === uploadDialog) uploadDialog.close();
  });
  editDialog.addEventListener("click", (event) => {
    if (event.target === editDialog) editDialog.close();
  });

  document.querySelector("#edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.querySelector("#edit-status");
    status.textContent = "Saving changes...";
    try {
      const response = await fetch(`/api/photos/${encodeURIComponent(editingId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caption: document.querySelector("#edit-caption").value,
          date: document.querySelector("#edit-date").value,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "This memory could not be updated.");
      editDialog.close();
      await resync();
    } catch (error) {
      status.textContent = error.message;
    }
  });

  try {
    await resync();
  } catch (error) {
    count.textContent = error.message;
  }
}

loadGallery();
