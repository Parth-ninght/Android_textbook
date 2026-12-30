# 随手记

随手记是一款支持离线编辑的记事、日记和长篇写作应用，使用 React 和 TypeScript 开发，通过 Capacitor 打包为 Android 应用。

- **记事**　用文件夹整理笔记，支持 Markdown、图片和可勾选的待办清单。
- **日记**　按月浏览记录，添加心情、天气、图片和音频。计划支持 ZIP、MD、TXT 导入，统一用 Markdown 编辑。纯文字可导出 TXT，无附件可导出 MD，含附件仅导出 ZIP。还可按需扩展时段总结、收支统计、心情指数和带原文引用的问答。
- **作家**　管理分卷、章节、大纲、角色和设定，支持沉浸写作、全书搜索、阅读和作品导入导出。后续计划根据本书资料和前文提供 AI 剧情建议。

具体需求见 [PRD.md](PRD.md)。

## 备份与同步

内容默认保存在本机。可在各模块多选内容导出 ZIP 备份，书架支持导入作品备份。当前本地和网盘 ZIP 均未加密，请妥善保管。

在「设置 → 坚果云同步 → 配置」填写 WebDAV 地址、账号和第三方应用密码，测试连接后选择同步模块。首次合并两台设备的数据时，先分别备份，再按 A → B → A 的顺序执行「双向同步」。

「仅下载合并」只读取网盘，找回本机误删但云端仍有的记录，保留本机独有的内容。它不会同步删除，也不会创建网盘目录或上传文件。两端同时修改同一篇正文时会保留两份，标记为「冲突副本」的是本机版本。

「双向同步」会更新本机和网盘，同步删除前会要求确认。若先用「仅下载合并」保留了云端已删的记录，之后双向同步会将这些记录重新上传。

## 本地开发

使用 Node.js 22 和 npm，在项目根目录运行以下命令。

```bash
npm ci
npm run dev
```

默认访问 [http://localhost:3000](http://localhost:3000)。网页端同步依赖同源的 `/api/webdav` 代理，静态预览不支持同步。Android 通过 WriterDav 插件直连网盘。

- `npm test` 运行自动化测试，`npm run test:sync` 只运行同步测试。
- `npm run lint` 执行 TypeScript 类型检查。
- `npm run build` 构建前端和服务端，`npm start` 启动构建后的应用。

构建 Android 应用需安装 JDK 21 和 Android SDK。依次执行 `npm run build`、`npx cap copy android`，再用 Android Studio 打开 `android/` 构建，或进入该目录运行 `.\gradlew.bat :app:assembleDebug`。
