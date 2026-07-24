"use server";

export interface CreateTodoResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function createTodo(formData: FormData): Promise<CreateTodoResult> {
  const title = formData.get("title");
  if (typeof title !== "string" || title.trim() === "") {
    return { ok: false, error: "Title is required" };
  }

  // In the real app this hits a database. Storybook never runs this body —
  // the plugin replaces this whole export with a Storybook fn() mock.
  return { ok: true, id: crypto.randomUUID() };
}

export async function deleteTodo(_id: string): Promise<{ ok: boolean }> {
  return { ok: true };
}
