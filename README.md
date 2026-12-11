# merchant-space

本项目包含「商家站点 + 总站导航 + 超级后台」三套入口。

## 本地启动

```bash
npm install
npm run dev
```

启动后默认访问 `http://localhost:3000`。

## 路由约定（当前统一定义）

- `/`：总站（主域名下的行业与商户导航网站）
- `/admin`：商家后台（编辑商家页面内容）
- `/super-admin`：超级后台（管理总站数据与平台治理）
- `/portal`：旧总站入口，自动跳转到 `/`
- `/[merchantEntry]`：商户快捷入口（后台或按前缀命中的前台）
- `/industry/[slug]`：总站下的行业聚合页
- `/site/[siteId]`：商家站点前台页

## 职责边界

- 超级后台编辑的是总站（行业分类、总站分区、站点归类、平台治理）。
- 商家后台编辑的是商家页面内容。
- 总站用于聚合行业和商户入口，用户可在总站点击进入商家前台页面。

## 校验命令

```bash
npm run lint
npm test
npm run build
```

## 生产发布

常规网站代码更新使用[常规应用无维护发布](docs/ordinary-application-release.md)。推送到 `main` 或 CI 通过只完成源码验收，不会自动切换生产流量。

1. 确认实际在线基线，在 `release/application-release.json` 中逐项记录基线到候选的变更，并完成审查。数据库、依赖、环境或后台任务变更需使用相应的专用通道。
2. 验证候选精确提交的 PR 和正式 `main` 完整 CI，通过受审查的安装器安装独立源码。
3. 由 `scripts/application-release-maintenance-window.mjs start <候选SHA> <在线基线SHA>` 提交服务器持久任务。外层窗口协调已认证的存储维护定时器，内部仍由原发布器在原全局锁内完成历史和资源预检、构建、烟测、切换及收尾。
4. 确认维护调度已恢复，核对 `applicationCompletion`、发布完成凭证，并运行独立只读审核 `scripts/application-release-audit.mjs <候选SHA>`。任务提交回执、主页可访问或 CI 绿色均不能单独代表发布完成。

`.github/workflows/deploy.yml` 保留给普通账户切换的受限流程，仅在 `Ordinary Account Cutover Readiness` 工作流满足其准入条件后触发；它没有手动发布入口，也不是常规网站更新通道。历史预约切换和中断恢复见[发布工具链流程](docs/release-toolchain-runbook.md)，监控与备份见[生产运维手册](docs/production-operations-runbook.md)。
