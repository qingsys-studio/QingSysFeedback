# qingsys-feedback

面向 QingSys 多产品的统一公共反馈平台（Cloudflare Pages + Pages Functions + D1 + Turnstile + Access）。

- 公开提交：`https://feedback.qingsys.com/`
- 管理后台：`https://feedback.qingsys.com/admin`（Cloudflare Access + JWT 校验）

## 本地开发

### 依赖

```bash
npm install
```

### 前端开发服务器

```bash
npm run dev
```

默认 `http://localhost:5173`。API 需在另一终端用 Wrangler 提供（见下）。

### D1 初始化

```bash
npx wrangler d1 create qingsys-feedback
# 将 wrangler.toml 中 database_id 替换为输出 ID

npx wrangler d1 execute qingsys-feedback --local --file=./schema.sql
npx wrangler d1 execute qingsys-feedback --remote --file=./schema.sql
```

### Pages Functions 本地联调

```bash
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars（本地可开启 TURNSTILE_DEV_BYPASS / ADMIN_DEV_BYPASS）

npm run db:init:local   # 首次本地联调前执行，创建 D1 表结构
npm run build
npm run cf:dev
```

若跳过 `npm run db:init:local`，提交反馈时会报错 `no such table: feedback_submissions`。

`.dev.vars` 中的 `VITE_*` 变量需在构建前写入 `.env`（或 shell 环境）供 Vite 读取，例如：

```bash
VITE_TURNSTILE_SITE_KEY=your-site-key
VITE_FALLBACK_EMAIL=feedback@qingsys.com
```

### 质量门禁

```bash
npm run typecheck
npm test
npm run build
```

## 新增产品（3 步）

1. 编辑 `src/shared/products.ts`，在 `PRODUCTS` 数组追加条目（唯一 `id`、`name.zh/en`、`enabled: true` 等）。
2. 重新 `npm run build` 并部署 Pages。
3. （可选）在通知渠道文案或 Access 策略中补充该产品相关说明。

## Cloudflare 部署清单

1. **创建 D1**  
   `wrangler d1 create qingsys-feedback` → 更新 `wrangler.toml` → 执行 `schema.sql`（remote）。

2. **Turnstile**  
   在 Cloudflare Dashboard 创建 Turnstile 站点，获得 Site Key / Secret Key。

3. **Pages 项目**  
   - 构建命令：`npm run build`  
   - 输出目录：`dist`  
   - 绑定 D1：`FEEDBACK_DB` → 数据库 `qingsys-feedback`  
   - **环境变量（生产）**：见文末清单  

4. **自定义域名**  
   将 `feedback.qingsys.com` 绑定到 Pages 项目。

5. **预览 / 生产分离**  
   建议为 Production 与 Preview 分别配置 Turnstile 主机名与 `ALLOWED_ORIGINS`。

## Cloudflare Access 配置（/admin 与 /api/admin/*）

1. Zero Trust → Access → Applications → 创建 Self-hosted 应用。  
2. **子域与路径**（示例）：  
   - `feedback.qingsys.com/admin`  
   - `feedback.qingsys.com/api/admin`（或使用多条 Application / Policy 覆盖 `/api/admin/*`）  
3. 配置身份提供商（如 Google / 一次性 PIN）并限制可访问邮箱或群组。  
4. 在 Application 详情中复制 **AUD（Application Audience）** 标签。  
5. Pages 环境变量设置：  
   - `CF_ACCESS_TEAM_DOMAIN` = `\<your-team\>.cloudflareaccess.com`（不含 `https://`）  
   - `CF_ACCESS_AUD` = Application AUD  
6. 浏览器访问 `/admin` 会先完成 Access 登录；同源 `fetch('/api/admin/...')` 会携带 `Cf-Access-Jwt-Assertion`，由 Functions 验签。

本地开发可在 `.dev.vars` 设置 `ADMIN_DEV_BYPASS=true`（**切勿用于生产**）。

## WAF 速率限制建议（POST /api/feedback）

在 Cloudflare WAF → Rate limiting rules 中添加规则：

- **If**：`http.request.uri.path eq "/api/feedback"` 且 `http.request.method eq "POST"`  
- **Then**：单 IP 每 10 秒不超过 2 次请求 → Block 或 Managed Challenge  
- 可与 D1 内 IP 频控（10 分钟 5 次）叠加，形成边缘 + 应用双层防护。

## 通知渠道环境变量示例

**飞书自定义机器人**

```env
NOTIFY_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/xxxx
NOTIFY_WEBHOOK_FORMAT=feishu
```

**企业微信**

```env
NOTIFY_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxx
NOTIFY_WEBHOOK_FORMAT=wecom
```

**Discord**

```env
NOTIFY_WEBHOOK_URL=https://discord.com/api/webhooks/...
NOTIFY_WEBHOOK_FORMAT=discord
```

**Telegram**

```env
TELEGRAM_BOT_TOKEN=123456:ABC...
TELEGRAM_CHAT_ID=-100xxxxxxxx
```

未配置任何通知变量时，提交仍成功，仅跳过通知。

### 如何新增通知渠道适配器（3 步）

1. 在 `functions/_lib/notifications/` 新建文件（如 `resend.ts`），实现 `NotificationAdapter`（`id`、`isEnabled(env)`、`send(event, env, ctx)`），正文请复用 `formatNotificationBody` / `sanitizeNotificationText`。
2. 在 `functions/_lib/notifications/registry.ts` 的 `notificationAdapters` 数组中注册该适配器。
3. 在 README 与本仓库 `.dev.vars.example` 中补充所需环境变量说明并部署。

业务入口 `POST /api/feedback` 仅调用 `dispatchFeedbackNotifications`，无需再改 API 代码。当前默认**不配置任何通知变量**，仅通过 `/admin` 巡检。

## SPA 路由与 `/admin` 刷新

- 使用 `functions/[[path]].ts` 在静态资源 404 时回落 `index.html`（避免 `public/_redirects` 的 `/*` 规则触发 Wrangler infinite loop 警告）。
- 仓库**未**包含会劫持全局的 `404.html`。
- Cloudflare Pages 会优先匹配更具体的 `functions/api/*`，再处理静态资源与 SPA 回落。

## 生产环境变量清单（Pages）

| 变量 | 必需 | 说明 |
|------|------|------|
| `IP_HASH_SALT` | 是 | IP 加盐哈希，长随机串 |
| `TURNSTILE_SECRET_KEY` | 是 | Turnstile 服务端密钥 |
| `TURNSTILE_HOSTNAMES` | 建议 | `feedback.qingsys.com` 等，逗号分隔 |
| `CF_ACCESS_TEAM_DOMAIN` | 是 | Access 团队域 |
| `CF_ACCESS_AUD` | 是 | Access Application AUD |
| `ALLOWED_ORIGINS` | 可选 | CORS 白名单 |
| `DAILY_GLOBAL_LIMIT` | 可选 | 默认 `500` |
| `NOTIFY_*` / `TELEGRAM_*` | 可选 | 通知 |

构建时（CI / 本地 build）：

| 变量 | 说明 |
|------|------|
| `VITE_TURNSTILE_SITE_KEY` | Turnstile 站点公钥 |
| `VITE_FALLBACK_EMAIL` | 可选备用邮箱 |

**切勿**在生产开启 `TURNSTILE_DEV_BYPASS` 或 `ADMIN_DEV_BYPASS`。

## 目录概览

- `schema.sql` — D1 表结构与索引  
- `functions/api/` — Pages Functions 路由  
- `functions/_lib/` — Turnstile、Access、限流、通知  
- `src/pages/` — 提交页与管理页  
- `src/shared/` — 产品白名单与共用校验  
- `test/` — Vitest 单元测试  