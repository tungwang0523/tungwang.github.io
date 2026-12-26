# Tung’s website

Tung Wang 的个人网站，使用 Astro、Markdown / MDX 和 SCSS 构建。
主站为 <https://tung.mockingbird.team>，学术履历为 <https://cv.tung.mockingbird.team>。
GitHub 保存源码，Vercel 构建部署，Cloudflare R2 保存画廊图片。

## 本机开发（Windows / PowerShell）

使用 Node.js **24.x** 和 npm。本机、GitHub CI 和 Vercel 的 Node 主版本统一为 24；
`.node-version` 记录该版本，`package.json` 的 `engines.node` 用于部署环境。

```powershell
Set-Location 'C:\Websites\Tung Wang\tungwang.github.io'
git pull --ff-only
npm ci
npm run dev
```

预览地址为 <http://localhost:4321>。依赖变化后重新执行 `npm ci`，避免从其他设备复制
`node_modules`、`.astro` 或 `dist`。macOS / Linux 使用相同 npm 命令。

当前 Astro 开发服务在后台运行，可查看状态或停止：

```powershell
npm run astro -- dev status
npm run astro -- dev stop
```

默认采用本地磁盘的原生文件监听。如果同步盘或网络盘上的更新不生效，可临时开启轮询：

```powershell
$env:ASTRO_USE_POLLING = '1'
npm run dev
```

切回原生监听时先停止开发服务，再执行 `Remove-Item Env:ASTRO_USE_POLLING` 并重新启动。

## 内容和页面

| 内容                 | 编辑位置                                               |
| -------------------- | ------------------------------------------------------ |
| 首页四个栏目卡片     | `src/content/home/`                                    |
| 长文和中英文译文     | `src/content/posts/`                                   |
| 微日志               | `src/content/microblog/`                               |
| 作品卡片             | `src/content/work/`                                    |
| 作品详情             | `src/pages/work/`                                      |
| 学术履历             | `src/pages/academic.astro`                             |
| 下载用 CV            | `public/files/Tung-Wang-CV.pdf`                        |
| 画廊记录             | `src/data/gallery.json`                                |
| 通用布局、交互、样式 | `src/layouts/`、`src/scripts/`、`src/styles/partials/` |

`src/content.config.ts` 定义内容字段及校验。`BaseLayout` 提供 HTML、元信息和全局组件，
`PageLayout` 提供普通页面及文章框架，`ProjectLayout` 提供作品详情框架。
页面包含 `/`、`/work`、`/academic`、`/blog`、`/microblog`、`/gallery`、`/rss.xml`。
本地通过 `/academic` 预览学术页；生产域名重定向和重写由 `vercel.json`、`middleware.ts` 处理。

新建文章：

```powershell
npm run new:blog -- your-post-slug
```

文章初始为 `draft: true`，开发预览可见，生产构建不发布；完成后改为 `false`。
MDX 可使用 `src/components/blog/` 中的图集、批注、引文等组件。
微日志的 `translation` 保存英文译文；长文通过 `lang` 和 `translationKey` 关联译文。

## 图片和画廊

```powershell
npm run gallery
```

管理器在 <http://127.0.0.1:4177> 打开。Windows 选择 **Folder** 导入照片，生成 WebP 展示图和
缩略图并上传 R2，原片保留在原文件夹。HEIC / HEIF 在独立工作线程解码，无需安装 `sips`
或 PicGo；解码失败会提示导出为 JPEG，不会修改原片。

R2 配置、标题、地点和水印设置参见 [画廊说明](docs/gallery.md)。博客图片上传如需使用
PicGo，可安装 [本地图片插件](tools/picgo-plugin-tung-image/README.md)。

添加博客远程图片后，可执行 `npm run images:dimensions` 更新图片比例记录。
历史外部图床迁移使用 `npm run images:migrate-external`，它会上传文件并修改文章，按需运行。
旧 `scripts/migrate-ax1x.mjs` 仅供历史 PicGo 流程，需提供 PicGo 模块及配置路径。

## 检查与发布

```powershell
npm run format       # 统一源码格式
npm run check        # 格式检查、测试、生产构建
npm run preview      # 预览 dist 中的生产构建
```

GitHub CI 在 Windows 和 Linux 上执行格式检查、测试和构建。

```powershell
npm run publish -- --check
npm run publish -- '更新说明'
```

`--check` 会同步远端引用并运行检查，不暂存、不提交、不推送。正式发布要求当前为 `main`、
没有冲突且未落后于 `origin/main`；检查通过后暂存所有未忽略的改动，提交并推送。
之前提交成功但推送失败时，修复连接后可重新运行，已有提交也会被推送。
Vercel 按现有 Git 集成触发部署，部署结果在 Vercel 查看。
命令直接在 PowerShell 使用，无需 `sh`、Git Bash 或 `git publish` 别名。

## 设备迁移与备份

- 代码通过 GitHub 同步；新电脑克隆后执行 `npm ci`。
- 单独备份照片原片及本机 `gallery-r2-config.json`，两者不受 Git 跟踪。
- `gallery-r2-config.json` 含 R2 凭据，迁移时私下复制到项目根目录；配置字段模板见
  [gallery-r2-config.example.json](gallery-r2-config.example.json)。管理器兼容旧 PicGo 配置格式。
- `.gallery-cache/` 为本地缓存；旧 Mac 的 `osxphotos.db` 记录 Apple Photos 增量导出状态，
  如仍需回到 Mac 导入，应保留该数据库。
- `.gitattributes` 和 `.editorconfig` 统一文本文件为 LF，减少跨系统格式差异。

## 模板来源与许可

基于 Miro Durana 的 [Self Esteem Astro 模板](https://github.com/m-durana/self-esteem-astro)，
原始布局由 [Aysenur Turk](https://codepen.io/TurkAysenur/pen/gOmMgpx) 设计。
模板许可见 [LICENSE](LICENSE)。
