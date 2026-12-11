# 存储清理器第 1 代升级

这是独立工具升级，不发布应用。新工具必须通过完整 PR 和正式 main CI、按精确 Git 源码安装，并由原 `assertUnchangedApplicationSource` 确认相对 `77000cad451d89399136cc96378cb053573e3a3c` 没有应用、依赖或迁移变化。保留原应用 manifest，不为工具修复伪造新的业务差异。旧存储初始化器不得重跑。

在已安装的新工具源码目录，使用绝对入口：

```sh
cd /var/lib/faolla-online-code/<已审核工具SHA>
/usr/bin/node /var/lib/faolla-online-code/<已审核工具SHA>/scripts/release-toolchain-storage-host.mjs inspect
/usr/bin/node /var/lib/faolla-online-code/<已审核工具SHA>/scripts/release-toolchain-storage-generation.mjs start
```

先完成原 `inspect` 只读候选预检，确认当前保留链、进程、引用及两次稳定快照均能通过，再升级。升级后等待定时器自然 poll，不手工触发 poll，也不把只读预检当成自然清理验收。

`start` 核对正式 CI、完整新旧源码、原安装收据及四个磁盘和已载入 unit 定义。在原发布窗口准入锁内，它要求所有旧窗口已恢复，窗口和发布器的主进程、恢复进程及排队 job 均已结束；再取得原部署 flock，保存完整意图、原两份 service 字节/元数据和两个 timer 原状态。新发布窗口在同一准入锁内重读存储绑定，不能沿用锁外的旧观察。

准备材料先写入固定私有目录 `/var/lib/faolla-storage-lifecycle-generations.preparing`，逐文件和目录 fsync 完成后，整体原子发布为 `/var/lib/faolla-storage-lifecycle-generations/000001`。正式目录发布前不操作定时器。只有准备目录的中断保留原件；`recover` 可只读核对旧定义并返回 `preparation-only-review-required`，不将其当成安装成功，也不自动重试。没有正式 generation 时发布窗口仍走原安装绑定。

随后启动独立 transient oneshot `faolla-storage-upgrade-<工具SHA>.service`。启动客户端退出或 SSH 断开不终止它。任务只暂停两个已验证的 storage timer，等待现有 storage service 自然结束；不 stop service，不 disable/mask timer，也不控制网站、worker、数据库或 PM2。原子替换两个同名 service 的源码路径和本代超时预算，timer 原字节和元数据保留。每一步先保存受意图绑定的记录；daemon-reload 后核对载入命令、环境、路径、原状态和业务保护文件。

原 timer 状态恢复并完成核验后，先封存 `completed.json`，最后写入 `/var/lib/faolla-storage-lifecycle-generations/current.json`。后者是唯一提交点。尚未提交的 generation、损坏记录、未知字段或混合绑定均拒绝，不能退回旧配置继续清理。新 service 在提交前被 timer 提前触发也只能拒绝。

原 `installed.json`、四个 unit 备份、旧源码和所有旧事件记录均保留。固定事件 `171a70b1fedc2a262a1b7efe845b44fec1c1fdc5e92e1f72c714c48b6747485e` 的原三件记录和两处计划 cache 根由独立只读 reader 精确核验；新的 `reconciliation.json` 只记录 `abandoned-no-replay`、历史结果 `unknown`，不伪造旧 `completed.json`，不声称本次删除过内容。

每次新 poll 都在原部署锁内取得完整、最新的 generation 和新旧源码证明；单次同步调用中以私有活动见证复查原三件记录、目录、缺失 cache、sidecar/current/terminal 和 unit 绑定，finally 释放，不跨 poll 缓存。只有这个固定旧事件可被明确搁置；它自身不得重跑，其他未完成或失败事件仍阻断。所有新事件仍执行原完整清理资格、引用、快照和持久记录流程。结束时的完整 source/generation 复核在原最终保护状态检查及完成封印之前。

提交前中断由同源 `ExecStopPost` 调用固定 `recover`，重新验证原意图和完整新旧源码，取得原部署锁，恢复原两个 service 及原 timer 状态。恢复不依赖新的 CI 或 current main；不清除旧事件、失败文件、部分写入临时文件或历史记录。等值但可能尚未持久化的文件仍需同 FD fsync、目录 fsync 和身份/字节读回。完成的 `restored` 终态明确选择旧绑定并拒绝自动再次升级；已经提交的 generation 只核验，不回滚或重放。手动入口也固定为同源绝对路径的 `recover`，且原升级主体必须已停止。

旧安装的 `storageUnitFiles` 保留原 600 秒定义及原字节。新 generation 单独生成两份 service：post-release 的 Start 预算为 3600 秒，daily 为 1800 秒，两者显式 Stop 预算为 90 秒；两份 timer、20% CPU、Nice=19、idle I/O、内存等资源约束不变。载入命令和 Start/Stop 预算从同一份 systemd show 响应验证；旧配置和 restored 仍严格绑定旧值，新配置不能混用旧超时。

升级和独立恢复各有 5400 秒有界预算，自然 drain 最多等待 4200 秒。发布窗口 preparation 规划额度为 5400 秒，总 runtime 为 25800 秒，独立 restore 保持 19800 秒；所有等待仍以真实进程和完整 job 表终止为准，到期拒绝并保留现场。

只读测量中，100 份证书的完整历史读取约消耗 44 秒 Node 自身 CPU。单次受原 deploy flock 保护的 poll 以私有活动见证复用冻结历史，每次仍逐字复核原始证明；收尾完成原语义验证后，最后一轮动态观察仍走完整磁盘 reader。14 个非空候选的流程保留 20 轮动态观察，将完整磁盘历史读取由 60 次降至 5 次；逐轮 live-window 语义及删除前缓存内容、进程、引用检查均保留。空缓存先 capture 后排除。固定阶段日志记录墙钟和 Node 自身 CPU（不含子进程 CPU），不记录路径、环境或私密内容。上述预算是基于测量的规划额度，尚未证明整个实际自然 poll 的完成时间；不得以此跳过首次自然执行结果验收。

Safety CI 的真实 systemd fixture 覆盖正常提交、首次 service 替换后抛错及真实 SIGKILL，再由 ExecStopPost 恢复、实际原定时器重新执行、重复恢复不重放。它只使用独立 synthetic unit，不执行生产入口；生产文件写入的耐久性还由真实 Linux 文件/目录 fsync 与错误注入测试覆盖，不能将 fixture 的同 inode 替换称为生产原子写入验收。
