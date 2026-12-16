import { t } from "./viewer/language.mjs";

// Public Formspree form ID. Only enable delivery on the official site.
const formId = "xbgyokba";
export function contactEndpoint(origin, id = formId) {
  return origin === "https://jsonpastel.net" && /^[a-z0-9]+$/i.test(id)
    ? "https://formspree.io/f/" + id : null;
}

const subjects = {
  bug: "[BUG] JSON Pastel",
  suggestion: "[SUGGESTION] JSON Pastel",
  collaboration: "[COLLABORATION] JSON Pastel",
  other: "[CONTACT] JSON Pastel",
};

export function contactData(fields) {
  const topic = fields.get("topic");
  const message = fields.get("message").trim();
  if (!Object.hasOwn(subjects, topic) || !message) return null;
  const data = new FormData();
  data.set("subject", subjects[topic]);
  data.set("message", message);
  for (const key of ["name", "email", "_gotcha"]) {
    const value = fields.get(key)?.trim();
    if (value) data.set(key, value);
  }
  return data;
}

export async function sendContact(endpoint, data) {
  const response = await fetch(endpoint, {
    method: "POST", body: data, headers: { Accept: "application/json" },
    credentials: "omit", referrerPolicy: "origin", redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !(await response.json()).ok) throw new Error("Unconfirmed submission");
}

// Mount before setupLanguage binds the static copy on either page.
export function setupContact() {
  const endpoint = contactEndpoint(location.origin);
  const dialog = document.createElement("dialog");
  dialog.className = "contact-dialog";
  dialog.setAttribute("aria-labelledby", "contact-title");
  dialog.innerHTML = `
    <div class="contact-header">
      <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <h2 id="contact-title" tabindex="-1" autofocus>Contact &amp; feedback</h2>
      <button type="button" class="icon-button" aria-label="Close">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
      </button>
    </div>
    <form method="dialog">
      <fieldset>
        <div class="contact-details">
          <label>Name<input name="name" autocomplete="name" maxlength="100"></label>
          <label>Email<input name="email" type="email" autocomplete="email" maxlength="254"></label>
        </div>
        <label><span>Topic <span aria-hidden="true">*</span></span>
          <select name="topic" required>
            <option value="" disabled selected>Choose a topic</option>
            <option value="bug">Report a bug</option>
            <option value="suggestion">Suggest an improvement</option>
            <option value="collaboration">Collaboration</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label><span>Message <span aria-hidden="true">*</span></span>
          <textarea name="message" rows="5" required maxlength="5000" aria-describedby="contact-privacy"></textarea>
        </label>
        <input hidden name="_gotcha" autocomplete="off" tabindex="-1">
        <div id="contact-privacy">
          <p>Your JSON stays in the editor. Please leave sensitive data out of your message.</p>
          <p>${endpoint ? "Formspree processes your message and contact details so we can reply." : "Local preview. No message will be sent."}</p>
        </div>
        <button type="submit" class="button primary">${endpoint ? "Send message" : "Check message"}</button>
      </fieldset>
    </form>
    <p class="contact-status" role="status"></p>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const { topic, message } = form.elements;
  const status = dialog.querySelector(".contact-status");
  const fieldset = dialog.querySelector("fieldset");
  const updateHint = () => {
    message.placeholder = t(topic.value === "bug"
      ? "What did you do, what did you expect and what happened?" : "How can we help?");
  };
  function openContact(initialTopic = "") {
    if (!fieldset.disabled) {
      status.textContent = "";
      form.hidden = false;
      if (!message.value.trim()) topic.value = initialTopic;
      updateHint();
    }
    dialog.showModal();
  }
  for (const button of document.querySelectorAll(".contact-link")) {
    button.addEventListener("click", () => openContact(button.dataset.topic));
  }
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  // Keep the editor's document-wide handlers away from the contact dialog.
  for (const type of ["paste", "keydown", "dragenter", "dragover", "drop"]) {
    dialog.addEventListener(type, event => {
      event.stopPropagation();
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    });
  }
  topic.addEventListener("change", updateHint);
  form.addEventListener("input", () => {
    message.setCustomValidity("");
    status.textContent = "";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (fieldset.disabled) return;
    const data = contactData(new FormData(form));
    if (!data) {
      message.setCustomValidity(t("Please enter a message."));
      message.reportValidity();
      return;
    }
    status.classList.remove("failed");
    if (!endpoint) {
      status.textContent = t("Message ready. Nothing was sent.");
      return;
    }
    fieldset.disabled = true;
    form.setAttribute("aria-busy", "true");
    try {
      await sendContact(endpoint, data);
      form.reset();
      form.hidden = true;
      status.textContent = t("Message sent. Thank you!");
      if (dialog.open) dialog.querySelector("button").focus();
    } catch {
      status.classList.add("failed");
      status.textContent = t("Delivery unconfirmed. Your message is still here. Please try again later.");
    } finally {
      fieldset.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
  return openContact;
}
