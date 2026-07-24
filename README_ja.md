# @akfm/vite-plugin-storybook-mock-server-functions

[![npm version](https://img.shields.io/npm/v/@akfm/vite-plugin-storybook-mock-server-functions.svg)](https://www.npmjs.com/package/@akfm/vite-plugin-storybook-mock-server-functions)
[![license](https://img.shields.io/npm/l/@akfm/vite-plugin-storybook-mock-server-functions.svg)](#license)

[English](./README.md) | 日本語

Next.js App RouterのServer Actions（`"use server"`）を、Storybook上で単独動作させるためのVite pluginです。

Next.jsのServer ActionsはNext.js独自のバンドラ変換とサーバーランタイムに実行時点で依存しているため、Storybook（Viteベース）でそのまま読み込むとビルドエラーや実行時エラーになります。このpluginは`"use server"`ディレクティブを持つ関数を検出し、[`storybook/test`](https://storybook.js.org/docs/writing-tests/interaction-testing)の`fn()`ベースのモック関数に置き換えます。これにより、Server Actionsを使うコンポーネントを実サーバーなしでStorybook上にレンダリング・テストできます。

## インストール

```sh
npm install -D @akfm/vite-plugin-storybook-mock-server-functions
```

```sh
pnpm add -D @akfm/vite-plugin-storybook-mock-server-functions
```

```sh
yarn add -D @akfm/vite-plugin-storybook-mock-server-functions
```

`vite`と`storybook`をpeer dependencyとして必要とします。

## Features

- モジュール単位・関数単位の両方の`"use server"`ディレクティブを検出します。既存のaction実装を作り直す必要はありません。
- ディレクティブを持つ関数だけを置き換えます。ファイル内のその他の部分（Server Actionでないexportを含む）はそのまま残ります。
- `parameters.serverFunctions`経由でstoryごとにモック実装を注入できます。モックはstory間で自動的にリセットされます。
- Vite plugin本体とdecorator1つだけで完結します。追加のStorybook addonは不要です。

## サポートするパターン

- **モジュール単位のディレクティブ**: ファイル先頭の`"use server"`。ファイル内のexportされた関数すべてがServer Actionとして扱われます。
- **関数単位（inline）のディレクティブ**: 個々の関数本体先頭の`"use server"`。モジュール単位のディレクティブは不要です。単独の関数宣言/関数式だけでなく、オブジェクトのプロパティ/メソッドやクラスのフィールド/メソッドに対しても同様に機能します。そのため「exportのうち1つだけがServer Action」というパターン（例: `api.create`だけがServer Actionで、`api.formatLabel`は通常関数のまま）も正しく検出されます。

```ts
// actions/todo.ts（モジュール単位 — ファイル内のexportすべてがServer Action）
"use server";
export async function createTodo(formData: FormData) {
  /* 実際のサーバー側処理 */
}

// actions/delete-todo.ts（関数単位、モジュール単位のディレクティブなし
// — この関数だけがServer Action）
export async function deleteTodo(id: string) {
  "use server";
  /* 実際のサーバー側処理 */
}

// actions/api.ts（関数単位、オブジェクトの一部だけがServer Action）
export const api = {
  create: async (formData: FormData) => {
    "use server";
    /* 実際のサーバー側処理 */
  },
  formatLabel: (todo: Todo) => todo.title.toUpperCase(), // 通常の関数、変換されない
};
```

いずれのパターンでも、Storybookのビルド時にこれらの関数は`storybook/test`の`fn()`で生成されたモック関数に置き換えられます。

## セットアップ

### 1. pluginを登録する

`.storybook/main.ts`の`viteFinal`にpluginを追加します。

```ts
import { storybookMockServerFunctions } from "@akfm/vite-plugin-storybook-mock-server-functions";

const config = {
  framework: "@storybook/nextjs-vite",
  // ...
  viteFinal: async (viteConfig) => {
    viteConfig.plugins ??= [];
    viteConfig.plugins.push(storybookMockServerFunctions());
    return viteConfig;
  },
};

export default config;
```

### 2. decoratorを登録する

`.storybook/preview.ts`にdecoratorを追加します。これにより、各story実行前に全モックがリセットされます。

```ts
import { withServerFunctionMocks } from "@akfm/vite-plugin-storybook-mock-server-functions/runtime";

const preview = {
  decorators: [withServerFunctionMocks],
};

export default preview;
```

## storyからモック実装を注入する

`parameters.serverFunctions`に`Map<モック関数, 実装関数>`を渡すことで、story単位で任意の戻り値や挙動を注入できます。Viteのモジュールグラフはシングルトンなので、storyがimportする関数はplugin側が生成したモック関数そのものであり、そのままMapのキーとして使えます。

```tsx
import { createTodo } from "../actions/todo";
import { api } from "../actions/api";

export const Success: Story = {
  parameters: {
    serverFunctions: new Map([
      [createTodo, async () => ({ ok: true, id: "1" })],
      [api.create, async () => ({ ok: true })],
    ]),
  },
};
```

`parameters.serverFunctions`を指定しない場合、各モックのデフォルト実装は`async () => undefined`になります。

`api.formatLabel`のようなServer Actionでない関数は変換されず、元の実装のままimportして使用できます。

## Options

```ts
storybookMockServerFunctions({
  include?: FilterPattern; // default: [/\.[jt]sx?$/]
  exclude?: FilterPattern; // default: [/node_modules/]
})
```

`include` / `exclude`は[`@rollup/pluginutils`](https://github.com/rollup/plugins/tree/master/packages/pluginutils#createfilter)の`createFilter`にそのまま渡されます。

## Example

`example/`には、`@storybook/nextjs-vite`で構築された動作確認用のStorybookアプリが含まれています。

```sh
pnpm install
pnpm build
pnpm --filter example storybook
```

## 既知の制約

- `export { x } from './y'`形式のre-exportは未対応です。
- 関数単位のディレクティブは、`BlockStatement`本体を持つ関数でのみ認識されます（`() => "use server"`のような単一式アロー関数はbody内にディレクティブを持てないため対象外です。これはNext.js自体の制約と同様です）。
- `parameters.serverFunctions`は関数そのものを値に持つ`Map`を渡す設計です。story側のシリアライズに依存する機能（Storybookのcomposed storiesなど）と組み合わせる場合、関数はシリアライズできない点に注意してください。
- `oxc-parser`はプラットフォーム固有のネイティブ（napi）バイナリに依存します。通常はnpm/pnpmのoptionalDependenciesを通じてOS/アーキテクチャに応じたバイナリが自動解決されますが、対応外の実行環境では動作しない場合があります。

## License

MIT
