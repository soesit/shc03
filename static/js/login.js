const loginForm = document.querySelector("#login-form");
const anniversaryInput = document.querySelector("#anniversary-input");
const loginStatus = document.querySelector("#login-status");

anniversaryInput.addEventListener("input", () => {
  anniversaryInput.value = anniversaryInput.value.replace(/\D/g, "").slice(0, 8);
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData();
  formData.append("anniversary", anniversaryInput.value);
  loginStatus.textContent = "Checking...";
  loginStatus.className = "login-status";

  try {
    const response = await fetch("/api/login", { method: "POST", body: formData });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Please try again.");
    window.location.href = "/";
  } catch (error) {
    loginStatus.textContent = error.message;
    loginStatus.className = "login-status error";
  }
});
