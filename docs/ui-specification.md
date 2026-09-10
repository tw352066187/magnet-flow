# MagnetFlow UI 设计与交互规范

## 1. 核心视觉风格

MagnetFlow 采用 **1930s 橡胶管动画与墨水手绘漫画 / 胶片档案复古风格（Ink & Paper Aesthetic）**。
界面传达温润、厚重、质朴的手工绘卷质感，避免冷峻扁平或浮夸的现代拟态。

---

## 2. 交互动效规范（核心原则）

### 2.1 悬停交互：原地扎实沉静，禁止位移

- **严格禁止悬停平移**：`:hover`、`:focus`、`:active` 等任何交互状态下，**严禁使用 `transform: translateY(...)` 或 `translateX(...)`** 使卡片、按钮产生浮动、跳跃或抖动。
- **纯原地属性过渡**：所有元素悬停反馈必须在原地完成，仅通过：
  1. `box-shadow` 阴影加深（例如从 `--shadow-comic-sm` 渐变至 `--shadow-comic` 或 `--shadow-comic-hover`）；
  2. `border-color` 边框色微调（例如从 `--border-ink` 过渡到 `--ink-black`）；
  3. `background` 背景色微调（例如从画纸底色过渡到微亮的高光卡片白）。
- **动效时长**：边框与阴影过渡推荐 `transition: border-color var(--transition-fast), box-shadow 180ms ease;`。

```css
/* ❌ 错误示范：带有位移飘动感 */
.card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-comic);
}

/* ✅ 正确规范：原地扎实加深阴影与边框（参考播放任务卡片 .task_card） */
.card {
  transition: border-color var(--transition-fast), box-shadow 180ms ease;
}
.card:hover {
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-hover);
}
```

---

## 3. 字体与排版规范（严禁小数字号）

### 3.1 纯整数像素字号

- **禁止浮点数**：CSS 中的 `font-size` **必须且只能使用纯整数像素**（如 `10px`, `11px`, `12px`, `13px`, `14px`, `15px`, `16px`, `18px`, `20px`, `24px` 等）。
- **严禁使用 `.5px`**：严禁出现 `10.5px`, `11.5px`, `12.5px`, `13.5px`, `14.5px`, `16.5px` 等小数字号，避免不同渲染引擎在次像素对齐时出现模糊或锯齿。

### 3.2 常用字号阶梯推荐

| 字号 | 适用场景 | 示例 |
| :--- | :--- | :--- |
| `10px` / `11px` | 角标、极小元数据徽章、版权或时间戳 | 封印标签、做种数角标 |
| `12px` | 次要描述、标签文字、单集副标题、提示文案 | 播出日期、时长、题材标签 |
| `13px` / `14px` | 正文字体、按钮文本、选项卡标签、表单输入 | 卡片正文、按钮、筛选胶囊 |
| `15px` / `16px` | 列表单集标题、小节标题、副标题 | 单集名称、小节 Head |
| `18px` / `20px` | 模块级标题、卡片大标题 | 弹窗中影视主标题、抽屉主名片 |
| `24px`+ | 页面大标题、Hero 首屏主标题 | 影视大标题、应用名 |

---

## 4. 色彩与阴影体系

### 4.1 核心色彩变量

- **石墨炭黑（主墨色）**：`--ink-black: #252830`（沉稳温润的石墨炭墨色，取代刺眼死黑）。
- **深炭灰**：`--ink-dark: #3a3e4a`。
- **中阶铅印灰**：`--ink-medium: #5c6270`。
- **弱化灰**：`--ink-dim: #848a97`。
- **画纸底色（米灰）**：`--paper-base: #f6f4ee`。
- **次级画纸底色**：`--paper-warm: #ede9df`。
- **高光卡片白**：`--paper-card: #ffffff`。

### 4.2 边框与复古漫画阴影

- **石墨边框**：`--border-ink: 1.5px solid var(--ink-black)`，加粗使用 `--border-ink-thick: 2px solid var(--ink-black)`。
- **硬质胶印阴影**：
  - 微型阴影：`--shadow-comic-xs: 1.5px 1.5px 0 var(--shadow-color)`
  - 小型阴影：`--shadow-comic-sm: 2.5px 2.5px 0 var(--shadow-color)`
  - 标准阴影：`--shadow-comic: 3.5px 3.5px 0 var(--shadow-color)`
  - 悬停阴影：`--shadow-comic-hover: 4px 4px 0 var(--shadow-color)`

---

## 5. 组件与类名规范

- **类名命名**：HTML class 必须统一使用 **`snake_case`**（如下划线命名的 `.torrent_card`、`.season_nav_btn`、`.hero_poster_box`）。
- **组件结构**：Vue 3 Composition API，优先使用 `defineModel` 进行双向绑定，遵循单向数据流与清晰的职责拆分。
