"use client";

import { useState } from "react";
import { createTodo } from "../actions/todo-actions";
import { api } from "../actions/todo-api";

export function TodoForm() {
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(formData: FormData) {
    const [primaryResult, apiResult] = await Promise.all([
      createTodo(formData),
      api.create(formData),
    ]);

    if (!primaryResult.ok || !apiResult.ok) {
      setStatus("error");
      setMessage(primaryResult.error ?? apiResult.error ?? "Something went wrong");
      return;
    }

    setStatus("success");
    setMessage(`Created todo ${primaryResult.id}`);
  }

  return (
    <form action={handleSubmit} aria-label="todo-form">
      <label htmlFor="title">Title</label>
      <input id="title" name="title" type="text" />
      <button type="submit">Add todo</button>
      {status === "success" && <p role="status">{message}</p>}
      {status === "error" && <p role="alert">{message}</p>}
    </form>
  );
}
