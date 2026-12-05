# Devin Desktop 简体中文语言包（社区版）

这是一个**非官方、社区维护**的 Devin Desktop 简体中文补丁项目，用于翻译 Devin Desktop 自有 webapp 界面资源，包括聊天页、设置页、会话页、PR review 等界面。

> 本项目与 Cognition / Devin 官方无关，也不是官方语言包。

## 设计原则

Devin Desktop 的原始英文资源、完整 bundle 和安装包属于厂商专有内容。为了避免在仓库中分发这些内容，本项目采用以下形式：

- 仓库只发布补丁工具和中文译文数据；
- 译文以资源路径为主键，例如 `translation:inputBox.send`；
- 每条数据同时保存源文案的 SHA256 哈希，用于确认其仍然匹配当前版本；
- 不保存完整英文原文，不发布 patched bundle；
- 补丁在用户本机从用户自己的 Devin 安装文件中提取资源并替换。

示例数据结构：

```json
{
  "translation:inputBox.send": {
    "hash": "<sha256-of-source-string>",
    "zh": "发送"
  }
}
```

## 当前状态

- 目标语言：简体中文（`zh-CN`）
- 已测试版本：Devin Desktop `1.141.2`
- 条目数量：约 37,622 条
- 翻译方式：机器翻译初稿 + 部分人工术语修正
- 质量说明：可用性优先，仍会有翻译不准确或不符合上下文的条目，欢迎提交 PR 改进

## 使用方法

### 1. 安装依赖

需要 Node.js 和 npm。

```bash
git clone https://github.com/momotity/devin-zh-cn.git
cd devin-zh-cn
npm install
```

### 2. 找到 Devin webapp bundle

在当前测试过的 Linux 安装布局中，文件类似：

```bash
$HOME/Applications/Devin/resources/app/out/vs/workbench/devin-webapp-host/assets/chunk-entry-host-standalone-*.js
```

可以用下面的命令定位：

```bash
BUNDLE=$(ls "$HOME"/Applications/Devin/resources/app/out/vs/workbench/devin-webapp-host/assets/chunk-entry-host-standalone-*.js | head -n 1)
echo "$BUNDLE"
```

如果你的安装路径不同，请手动把实际文件路径传给 `--bundle`。

### 3. 先 dry-run 检查覆盖率

```bash
node scripts/patch-devin-i18n.js \
  --bundle "$BUNDLE" \
  --dry-run
```

### 4. 应用补丁

```bash
node scripts/patch-devin-i18n.js \
  --bundle "$BUNDLE"
```

脚本默认会在同目录创建备份：

```text
chunk-entry-host-standalone-*.js.bak-before-zh-YYYYMMDDHHMMSS
```

应用补丁后重启 Devin Desktop。

### 5. 恢复英文原版

找到对应备份并复制回原文件名，例如：

```bash
cp "$BUNDLE.bak-before-zh-YYYYMMDDHHMMSS" "$BUNDLE"
```

然后重启 Devin Desktop。

## 注意事项

- Devin Desktop 更新后通常会覆盖补丁，需要重新运行补丁脚本。
- 如果新版本新增或修改了文案，未匹配的文案会保留英文。
- 如果资源结构或 minified bundle 布局发生较大变化，补丁器可能无法定位资源对象；请提交 issue。
- 请不要在 issue、PR 或 fork 中粘贴/发布完整英文资源文件、patched bundle 或安装包。
- 本项目按“现状”提供，不保证适用于所有版本；使用前请自行备份。

## 贡献翻译

欢迎改进翻译。贡献时请注意：

1. 修改 `dist/zh-CN.entries.json` 中对应路径的 `zh` 字段。
2. 不要修改 `hash` 字段；它用于匹配源文案版本。
3. 保留 `{{variable}}` 插值变量，变量名和数量不能改变。
4. 保留 HTML/XML-like 标签，例如 `<link>...</link>`、`<strong>...</strong>`。
5. 中文不需要区分英文复数，但 `_one` / `_other` 键都必须保留。
6. 不要提交从本机 Devin bundle 提取出的完整英文资源。

推荐术语：

| 英文 | 推荐中文 |
| --- | --- |
| session | 会话 |
| repository | 仓库 |
| pull request / PR | 拉取请求 / PR |
| artifact | 工件 |
| playbook | 操作手册 |
| secret | 机密 |
| glob | 通配符 |
| organization | 组织 |
| enterprise | 企业 |
| watcher | 监视器 |

## 许可证

代码和本项目中原创的翻译数据以 [MIT License](LICENSE) 发布。

该许可证仅适用于本项目作者的原创内容，不授予任何 Devin / Cognition 专有内容的权利。
