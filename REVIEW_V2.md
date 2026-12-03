# 独立审阅与修复：Earth Online Guide v0.2

验收范围：本地浏览器 + 真实运行库 + 拦截的模拟模型响应。真实模型、公开 HTTPS 部署、生产级全栈安全：NOT YET ACCEPTED。没有把上游回执当作验证结果。

## 发现与修复

| 严重程度 | 原版实际问题 | 修复与验证 |
|---|---|---|
| 阻断 | ZIP 没有 data/；原有测试 9 项中 7 项失败 | 从 index.html 内嵌原文重建七本书，附确定性构建脚本；中英文本和标题与页面逐项对照 |
| 高 | localhost 会把包含 API key 的完整配置镜像进 Cookie，静态请求可能携带密钥 | 关闭 cookie 读入/镜像、加载时清理旧镜像；浏览器保存假密钥后检查 cookie 和后续请求 |
| 高 | execute 接受真值字符串批准，确认期间计划可以改变 | 仅 true 批准；执行前验证注册项、复制参数并捕获处理函数；拒绝伪造执行器和非法参数 |
| 高 | 模型可直接触发页面 write，无需浏览器确认 | 本地 write 与 irreversible 均需确认；缺少回调则不可用；E2E 验证确认前不跳转、取消后不跳转 |
| 中 | 引文定位会忽略省略号后一个字，“上善若水…龘”可误判 | 新的核验函数保留全部片段；明确标注标点归一化/顺序片段匹配，返回出处摘录 |
| 中 | 直接调用导出的 action 可以绕开上层 schema 校验 | 读章、检索、核验、导航入口独立校验参数 |
| 中 | 旧 artifact Claude 调用仍可自动启用，形成第二模型路径 | 禁用 getSample 的隐式 provider；原阅读/本地搜索保留，AI 统一走显式 BYOK 抽屉 |
| 中 | 长章节首段超限可能得到空原文；截短段落没有标记 | 保留限额内部分文本；段落附 truncated；章节继续标注截断 |
| 工程 | 缺少独立安装、数据构建、完整包复测入口 | 添加 package/lock、README、build-data、verify、运行证据、文件哈希 |

## 本次独立运行证据

- `evidence/baseline-tests.txt`：原包 2 pass / 7 fail，缺数据的真实失败输出。
- `evidence/unit.txt`：15 项通过，覆盖正常工具、假引文、直接调用畸形参数、truthy approval、确认期间参数/处理函数替换、伪造执行器、旧 provider 路径检查。
- `evidence/parity.txt`：七本书全部章节中英数据及标题一致；105 次搜索 + 105 次排序 + 105 次原定位函数对照，无差异。新 verifyQuote 使用独立严格核验器，故不把旧定位器的错误作为兼容标准。
- `evidence/e2e.txt`：真实浏览器加载真实运行库；假 provider 经实际流式解析调用检索→核验→英译→跳章；确认前禁止跳转、确认后成功、取消第二次请求不跳转；模型收到取消回执；假密钥只发给所选 router；无页面异常。
- `evidence/adversarial.txt`：127.0.0.1 页面嵌入 localhost 的不同源桥接，真实 MessageChannel 通信；目录仅 4 个读操作，实际读到原文；重复 requestId、写操作、非法章节和伪造引文被拒绝；保存 key 不生成 cookie、不随静态请求发出。
- `evidence/package-verification.json`：最终分发结构从 ZIP 解压后重新跑整个 verify；不是仅校验文件存在。

浏览器：Playwright 1.62.1，Chromium 143.0.7499.0（通过 @sparticuz/chromium 143.0.4 的二进制运行；准确版本以 environment.json 为准）。默认浏览器下载在此环境返回 403，改用可取得的 Chromium 后完成实测。浏览器二进制不随代码包附送。环境和输入哈希见 evidence/environment.json；依赖锁文件随包。

## 边界与未验收项

1. 没有真实模型调用：E2E 的模型响应是脚本，不证明真实模型一定检索、一定拒绝恶意指令或每句引用都核验。工具核验可信度与模型答案是否遵循工具是两件事；宣传文案已改成“提供核验工具”。输出全文没有确定性事实审查器。
2. 七本书文本来自上传文件的内嵌数据；没有独立校勘、译者来源或 CC0 授权认证。原 AGENTIC.md 的比赛时间、规范合规、上游测试等声明保留为历史记录，不认定已验证。
3. 引文匹配忽略标点并允许省略号间隔，不能证明语境合理、引文连续、释义正确。跨段/超长引用的 source_excerpt 不保证覆盖整条引文；应打开章节复核。
4. API key 仍在同源 localStorage/sessionStorage，可被同源脚本读取。此修复不提供抵抗同源恶意代码/XSS 的加密保险库。旧版 cookie 必须在第一次打开新版前清除，加载后的清除不能撤回首次请求已发出的 cookie。
5. 动作注册表修补防御传入计划/确认期间数据变动，不把同源任意脚本视为已隔离敌手。公开桥接开放公共文本读操作，未增加服务端限流/审计设施。
6. 网站阅读和本地搜索可无 key 工作；agent/跨站桥接需 HTTP(S)，不能把双击 file:// 的部分阅读能力当成整站部署成功。公开部署、真实第三方站点互操作、音频/所有设备布局、真实 provider 错误/取消/超时矩阵未全面验收。
7. 运行库与生成源没有完整上游构建工程；修改在上传的分发模块中。未来升级/重新生成必须移植 runtime/actions.js、runner.js、byok.js 的补丁，不能用旧生成包覆盖。

## 复现

按 README：npm ci --ignore-scripts；安装 Chromium；python3 scripts/build-data.py；python3 scripts/verify.py。可通过 CHROMIUM_PATH 指定浏览器。verify 自动启动和停止自己的临时服务器，任一套检查失败返回非零。
