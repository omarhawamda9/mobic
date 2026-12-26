"use client";
import { useState } from "react";
import { categories } from "@/lib/feedback";
export default function Feedback() {
  const [status, setStatus] = useState("");
  const busy = status === "Sending…";
  return (
    <form
      method="post"
      action="/api/feedback"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        const body = JSON.stringify(Object.fromEntries(new FormData(form)));
        setStatus("Sending…");
        try {
          const res = await fetch("/api/feedback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
          });
          if (res.ok) {
            form.reset();
            setStatus("Thank you. Your feedback has been sent.");
            return;
          }
          if (res.status === 429) {
            setStatus("Please wait before sending another message.");
            return;
          }
        } catch {}
        setStatus("We couldn’t send your message. Please try again or use the email address below.");
      }}
    >
      <label>
        Category
        <select name="category">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Reply email (optional)
        <input type="email" name="reply" autoComplete="email" maxLength={254} />
      </label>
      <label>
        Message
        <textarea name="message" required rows={6} maxLength={3000} />
      </label>
      <p>
        See how we handle feedback in our <a href="/info/privacy">privacy policy</a>.
      </p>
      <button disabled={busy}>Send feedback</button>
      <p role="status">{status}</p>
    </form>
  );
}
