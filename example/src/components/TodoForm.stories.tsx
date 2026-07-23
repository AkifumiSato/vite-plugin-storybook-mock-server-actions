import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';
import { createTodo } from '../actions/todo-actions';
import { api } from '../actions/todo-api';
import { TodoForm } from './TodoForm';

const meta = {
  title: 'TodoForm',
  component: TodoForm,
} satisfies Meta<typeof TodoForm>;

export default meta;

type Story = StoryObj<typeof meta>;

async function fillAndSubmit(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByLabelText('Title'), 'Write the README');
  await userEvent.click(canvas.getByRole('button', { name: 'Add todo' }));
}

export const Default: Story = {};

export const Success: Story = {
  parameters: {
    serverActions: new Map([
      [createTodo, async () => ({ ok: true, id: 'todo-1' })],
      [api.create, async () => ({ ok: true, id: 'todo-1' })],
    ]),
  },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('Created todo todo-1');
    await expect(createTodo).toHaveBeenCalledTimes(1);
    await expect(api.create).toHaveBeenCalledTimes(1);
  },
};

export const Error: Story = {
  parameters: {
    serverActions: new Map([
      [createTodo, async () => ({ ok: false, error: 'Title is required' })],
      [api.create, async () => ({ ok: false, error: 'Title is required' })],
    ]),
  },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alert')).toHaveTextContent('Title is required');
  },
};
