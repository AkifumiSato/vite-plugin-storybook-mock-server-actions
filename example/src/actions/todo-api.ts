export interface Todo {
  id: string;
  title: string;
}

/**
 * Only `api.create` is a Server Action ('use server' is declared inside its
 * own body). `api.formatLabel` is a plain function and is left untouched by
 * the plugin — this file exercises the "partial object" pattern.
 */
export const api = {
  create: async (formData: FormData) => {
    'use server';
    const title = formData.get('title');
    if (typeof title !== 'string' || title.trim() === '') {
      return { ok: false as const, error: 'Title is required' };
    }
    return { ok: true as const, id: crypto.randomUUID() };
  },

  formatLabel(todo: Todo): string {
    return todo.title.toUpperCase();
  },
};
