# 智能课程表 (Smart Schedule)

## 项目概述

部署在主仓库 `/kcb/` 子路径的纯前端课程表应用。支持周课表、单双周、实时状态、下一节课、预选课程库、时间设置、配置备份恢复、分享链接和 ICS 日历导出。所有业务数据仅保存在浏览器 localStorage。

## 技术栈

- 原生 JavaScript ES Modules
- Bootstrap 5.3.0（仅用于弹窗组件）
- 自定义 CSS、CSS 变量、浅色/深色/跟随系统主题
- `CompressionStream` / `DecompressionStream` 实现 gzip 配置
- Node 内置测试器验证课程表纯逻辑

## 文件结构

```text
kcb/
├── index.html                 # 页面、弹窗与表单
├── style.css                  # 完整视觉与响应式样式
├── script.js                  # ScheduleManager、DOM 交互与数据持久化
├── schedule-core.js           # 可测试的纯逻辑
├── tests/
│   └── schedule-core.test.mjs # 核心逻辑测试
└── AGENTS.md
```

## 本地运行与测试

```bash
# 在仓库根目录执行
python3 -m http.server 8000
# 打开 http://localhost:8000/kcb/

npm run test:kcb
npm run build
```

不要直接用 `file://` 打开页面：ES Modules、分享链接和部分浏览器 API 需要 HTTP 环境。

## 数据结构

### settings

沿用旧字段：`startTime`、`endTime`、`classDuration`、`breakDuration`、`lunchStartTime`、`lunchEndTime`、`maxClasses`、`dinnerStartTime`、`dinnerEndTime`、`eveningStudyStartTime`、`eveningStudyEndTime`、`eveningStudyDuration`、`eveningStudyBreak`、`maxEveningClasses`。

新增：

- `semesterStartDate`：`YYYY-MM-DD`，学期第一周的周一；空值表示未设置。
- `totalWeeks`：`1–30`，默认 `20`。
- `customTimeSlots`：按节次索引保存的全局时间覆盖，例如 `{ "0": { startTime: "07:30", endTime: "08:20" } }`。每天同一节次共同使用；单门课的自定义时间优先。

### courses

键名继续使用 `day-timeIndex`，例如 `1-0` 表示星期一第 1 节。

```javascript
{
  name: '课程名称',
  teacher: '教师',
  location: '地点',
  color: '#b9d45b',
  description: '备注',
  weekMode: 'all', // all | odd | even
  customStartTime: '08:00', // 可选，自定义上课时间
  customEndTime: '08:30',   // 可选，自定义下课时间（可提前）
  presetId: '可选，预选课程稳定 ID'
}
```

旧课程没有 `weekMode` 时按 `all` 处理。`customStartTime` 与 `customEndTime` 必须成对且下课晚于上课；缺失或无效时回退到标准节次。自定义时间会影响课程卡片、统计、实时状态、下一节课、冲突检测和 ICS 导出，但不会改变课程所在的表格节次。修改时间设置不会删除超出当前节次的课程，而是进入“暂未排入课表”列表。

### presetCourses

```javascript
{
  id: '稳定 ID',
  name: '课程名称',
  teacher: '教师',
  location: '地点',
  color: '#b9d45b',
  description: '备注'
}
```

## 配置与兼容

- localStorage 键名保持不变：`scheduleSettings`、`courses`、`presetCourses`。
- 导出格式继续兼容 `{ s, c, p }` 和旧 `{ settings, courses, presetCourses }`。
- 分享链接继续支持 `?c=<gzip base64url>`，并兼容旧 `?config=<JSON>`。
- 导入前自动备份当前 JSON；配置校验成功后才会原子替换状态。
- 旧数据自动补齐新增默认字段，不清空课程或预选课程。

## 核心逻辑

`schedule-core.js` 导出：

- `validateSettings` / `normalizeSettings` / `normalizeConfig`
- `generateTimeSlots`：生成白天和晚自习节次，跳过午休、晚饭，并应用全局节次时间覆盖
- `getWeekInfo` / `courseMatchesWeek`：学期周次和单双周
- `getCurrentCourse` / `getNextCourse` / `getTimeStatus`：实时状态和跨天课程
- `getEffectiveCourseTime` / `validateCourseTime`：课程自定义上下课时间
- `detectConflict`：按有效时间检测占用与周次冲突
- `buildIcs`：生成带重复规则和提醒的日历文件
- `formatCountdown`：秒级倒计时

## 部署

主仓库通过 GitHub Actions 构建，`scripts/copy-legacy.mjs` 将整个 `kcb/` 复制到 `dist/kcb/`。线上地址：

- https://myweb.mczihan.link/kcb/

修改静态资源时同步更新 `index.html` 中的 `?v=` 版本号，避免 CDN 缓存旧文件。

## 开发注意事项

1. 所有用户内容必须通过 `textContent` 或 DOM API 渲染，不要直接拼接进 `innerHTML`。
2. 新增课程字段时同时更新 `normalizeConfig`、导入校验和核心测试。
3. 学期周次以周一为每周起点；未设置开学日期时单双周不参与过滤。
4. 保存流程先校验、再写入；失败时回滚内存状态和 localStorage。
5. 下载文件名使用 ASCII，避免部分浏览器对 Unicode 文件名处理异常。
6. 移动端使用按天课程卡片，桌面端使用可滚动周表；两者共用同一份状态。
7. 点击通用“添加课程”时自动选择当天第一个空节次；移动端每天都有独立添加按钮。新增到已占用节次必须明确确认替换，避免覆盖已有课程。
8. 全局节次时间与单门课自定义时间同时存在时，单门课优先；全局时间之间重叠或对应节次不存在时阻止保存。
