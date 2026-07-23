# vite-plugin-storybook-mock-server-actions

Next.js App Router の Server Actions (`"use server"`) を、Storybook 上で単独動作させるための Vite plugin。

Next.js の Server Actions は実行時に Next.js 独自のバンドラ変換とサーバーランタイムに依存するため、Storybook (Vite ベース) でそのまま読み込むとビルドエラーや実行時エラーになります。本プラグインは `"use server"` ディレクティブを持つ関数を検出し、[`storybook/test`](https://storybook.js.org/docs/writing-tests/interaction-testing) の `fn()` ベースのモック関数に差し替えることで、実サーバーなしで Server Actions を使うコンポーネントを Storybook 上で表示・テストできるようにします。

## 対応パターン

- **モジュール単位のディレクティブ**: ファイル先頭に `'use server'` を書くパターン。ファイル内で export された関数すべてが Server Action として扱われます。
- **関数単位（inline）のディレクティブ**: 個々の関数本体の先頭に `'use server'` を書くパターン。オブジェクトのプロパティ/メソッドやクラスのメソッド/フィールドの一部だけを Server Action にできます（例: `api.create` のみが Server Action で、`api.formatLabel` は通常関数のまま）。

```ts
// actions/todo.ts (モジュール単位)
'use server';
export async function createTodo(formData: FormData) { /* 実DB処理 */ }

// actions/api.ts (関数単位, オブジェクトの一部だけがServer Action)
export const api = {
  create: async (formData: FormData) => {
    'use server';
    /* 実DB処理 */
  },
  formatLabel: (todo: Todo) => todo.title.toUpperCase(), // 通常関数、変換対象外
};
```

いずれの関数も、Storybook のビルド時には `storybook/test` の `fn()` によるモック関数に差し替わります。

## インストール

```sh
npm install -D vite-plugin-storybook-mock-server-actions
```

`vite` と `storybook` を peerDependency として要求します。

## セットアップ

`.storybook/main.ts` の `viteFinal` にプラグインを追加します。

```ts
import { storybookMockServerActions } from 'vite-plugin-storybook-mock-server-actions';

const config = {
  framework: '@storybook/nextjs-vite',
  // ...
  viteFinal: async (viteConfig) => {
    viteConfig.plugins ??= [];
    viteConfig.plugins.push(storybookMockServerActions());
    return viteConfig;
  },
};

export default config;
```

`.storybook/preview.ts` に decorator を追加します。これにより各 story の実行前に全モックがリセットされます。

```ts
import { withServerActionMocks } from 'vite-plugin-storybook-mock-server-actions/runtime';

const preview = {
  decorators: [withServerActionMocks],
};

export default preview;
```

## Story からモック実装を注入する

`parameters.serverActions` に `Map<モック関数, 実装関数>` を渡すことで、story ごとに任意の戻り値・挙動を注入できます。Vite のモジュールグラフはシングルトンなので、story が import する関数はプラグインが生成したモック関数そのものであり、そのまま Map のキーとして使えます。

```tsx
import { createTodo } from '../actions/todo';
import { api } from '../actions/api';

export const Success: Story = {
  parameters: {
    serverActions: new Map([
      [createTodo, async () => ({ ok: true, id: '1' })],
      [api.create, async () => ({ ok: true })],
    ]),
  },
};
```

`parameters.serverActions` を指定しない場合、各モックはデフォルトで `async () => undefined` を返します。

`api.formatLabel` のような Server Action ではない関数は変換されず、元の実装のままインポートして使用できます。

## オプション

```ts
storybookMockServerActions({
  include?: FilterPattern; // default: [/\.[jt]sx?$/]
  exclude?: FilterPattern; // default: [/node_modules/]
})
```

`include` / `exclude` は [`@rollup/pluginutils`](https://github.com/rollup/plugins/tree/master/packages/pluginutils#createfilter) の `createFilter` にそのまま渡されます。

## サンプル

`example/` に `@storybook/nextjs-vite` を使った検証用 Storybook アプリを用意しています。

```sh
pnpm install
pnpm build
pnpm --filter example storybook
```

## 既知の制約

- `export { x } from './y'` 形式の re-export は未対応です。
- 関数単位ディレクティブは `BlockStatement` 本体を持つ関数のみ対応します（`() => 'use server'` のような単一式アロー関数の本体にはディレクティブを書けないため対象外。Next.js 本体の制約と同様です）。
- `parameters.serverActions` は関数を値に持つ `Map` を直接利用する設計です。story のシリアライズ（Storybook のコンポーザブルストーリー機能等）を利用する場合、関数はシリアライズできない点に注意してください。
- `oxc-parser` はプラットフォームごとのネイティブバイナリ (napi) に依存します。npm/pnpm の optionalDependencies 経由で対象 OS/Arch のバイナリが自動解決されるため通常は追加設定不要ですが、対応外の実行環境では動作しない場合があります。

## ライセンス

MIT
