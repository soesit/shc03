async function loadGallery() {
  const grid = document.querySelector("#gallery-grid");
  const empty = document.querySelector("#gallery-empty");
  const count = document.querySelector("#gallery-count");
  const apiBase = window.APP_CONFIG?.apiBase || "/api";
  const photoBaseUrl = window.APP_CONFIG?.photoBaseUrl || "";
  const dialog = document.querySelector("#photo-dialog");
  const dialogImage = document.querySelector("#dialog-image");
  const dialogPlaceholder = document.querySelector("#dialog-placeholder");
  const dialogCaption = document.querySelector("#dialog-caption");
  const dialogDate = document.querySelector("#dialog-date");
  const dialogClose = document.querySelector("#dialog-close");

  function resolvePhotoUrl(url) {
    if (!url || !photoBaseUrl) return url;
    if (url.startsWith("/static/images/")) {
      return `${photoBaseUrl}/${url.slice("/static/images/".length)}`;
    }
    return url;
  }

  dialogClose.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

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
      dialogImage.src = resolvePhotoUrl(photo.url);
      dialogImage.alt = photo.caption || "A favorite memory";
      dialogImage.hidden = false;
      dialogPlaceholder.hidden = true;
    } else {
      dialogImage.removeAttribute("src");
      dialogImage.hidden = true;
      dialogPlaceholder.hidden = false;
    }
    dialog.showModal();
  }

  function createPhotoCard(photo) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "gallery-card";
    card.setAttribute("aria-label", `Enlarge ${photo.caption || "A little moment"}`);

    if (photo.url) {
      const image = document.createElement("img");
      image.src = resolvePhotoUrl(photo.url);
      image.alt = photo.caption || "A favorite memory";
      card.append(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "card-placeholder";
      placeholder.textContent = "PHOTO";
      card.append(placeholder);
    }

    const figcaption = document.createElement("span");
    figcaption.className = "gallery-card-caption";
    const title = document.createElement("h2");
    title.textContent = photo.caption || "A little moment";
    const date = document.createElement("p");
    date.textContent = formatDate(photo.date);
    figcaption.append(title, date);
    card.append(figcaption);
    card.addEventListener("click", () => openPhoto(photo));
    return card;
  }

  try {
    const galleryUrl = apiBase.includes("/static/data")
      ? `${apiBase}/photos.json`
      : `${apiBase}/photos`;
    const response = await fetch(galleryUrl);
    if (!response.ok) throw new Error("The album could not be opened.");
    const photos = await response.json();
    count.textContent = `${photos.length} little ${photos.length === 1 ? "memory" : "memories"}`;

    if (!photos.length) return;
    empty.remove();

    photos.forEach((photo) => grid.append(createPhotoCard(photo)));
  } catch (error) {
    try {
      const fallbackUrl = apiBase.includes("/static/data")
        ? `${apiBase}/photos.json`
        : "/static/data/photos.json";
      const fallbackResponse = await fetch(fallbackUrl);
      if (!fallbackResponse.ok) throw error;
      const photos = await fallbackResponse.json();
      count.textContent = `${photos.length} demo memories`;
      empty.remove();
      photos.forEach((photo) => grid.append(createPhotoCard(photo)));
    } catch (_fallbackError) {
      count.textContent = error.message;
    }
  }
}

loadGallery();
