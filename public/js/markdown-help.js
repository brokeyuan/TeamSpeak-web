import { mountParsedTextInteractions } from "./parsed-text-interactions.js";
import {
  isTs3ImageSource,
  parseTs3ImageSource,
} from "./markdown-image-source.js";

const SYNTAX_IDS = Object.freeze([
  "heading",
  "setext_heading",
  "emphasis_italic",
  "strong_bold",
  "strikethrough",
  "underline",
  "highlight",
  "superscript",
  "subscript",
  "inline_code",
  "inline_math",
  "link",
  "reference_link",
  "link_reference_definition",
  "sized_image_pipe",
  "sized_image_equals",
  "autolink",
  "plain_url",
  "blockquote",
  "callout",
  "unordered_list",
  "ordered_list",
  "task_list_item",
  "fenced_code_block",
  "indented_code_block",
  "fenced_math_block",
  "mermaid_diagram",
  "table",
  "thematic_break",
  "details_summary",
  "align",
  "footnote_reference",
  "footnote_definition",
  "spoiler",
  "escape_sequence",
  "html_entity",
  "emoji"
]);

const COPY = Object.freeze({
  "en": {
    "title": "Markdown Help",
    "introTitle": "Chat Markdown Dialect",
    "introBody": "TeamSpeak chat markdown is close to CommonMark, but uses a chat-first dialect:\n\n- One physical line is one paragraph.\n- In general, no line-continuation, that means:\n  - Blockquotes require `>` on every quoted line.\n  - List items are single-line, so each line needs its own marker.\n  - etc...\n- Inline and block HTML are treated as plain text.\n- We still support `BBCode` tags as before, but we encourage using markdown syntax for new messages",
    "syntaxTitle": "Supported Syntax Reference",
    "syntaxLabel": "Syntax",
    "exampleLabel": "Rendered Example",
    "notesLabel": "Notes",
    "back": "Back",
    "copySyntax": "Copy to clipboard",
    "entries": [
      {
        "id": "heading",
        "name": "Heading",
        "syntax": "# Main Title\n## Section Title\n### Subsection Title",
        "example": "# Main Title\n## Section Title\n### Subsection Title"
      },
      {
        "id": "setext_heading",
        "name": "Setext Heading",
        "syntax": "Section Title\n---",
        "example": "Section Title\n---"
      },
      {
        "id": "emphasis_italic",
        "name": "Emphasis (Italic)",
        "syntax": "This is *italic* text.",
        "example": "This is *italic* text."
      },
      {
        "id": "strong_bold",
        "name": "Strong (Bold)",
        "syntax": "This is **bold** text.",
        "example": "This is **bold** text."
      },
      {
        "id": "strikethrough",
        "name": "Strikethrough",
        "syntax": "This is ~~no longer relevant~~.",
        "example": "This is ~~no longer relevant~~."
      },
      {
        "id": "underline",
        "name": "Underline",
        "syntax": "This is ++underlined++ text.",
        "example": "This is ++underlined++ text."
      },
      {
        "id": "highlight",
        "name": "Highlight",
        "syntax": "The rollout starts ==tomorrow at 19:00==.",
        "example": "The rollout starts ==tomorrow at 19:00==."
      },
      {
        "id": "superscript",
        "name": "Superscript",
        "syntax": "2^10^ equals 1024.",
        "example": "2^10^ equals 1024."
      },
      {
        "id": "subscript",
        "name": "Subscript",
        "syntax": "The formula for water is H~2~O.",
        "example": "The formula for water is H~2~O."
      },
      {
        "id": "inline_code",
        "name": "Inline Code",
        "syntax": "Run `npm install` to get started.",
        "example": "Run `npm install` to get started."
      },
      {
        "id": "inline_math",
        "name": "Inline Math",
        "syntax": "The equation $E = mc^2$ is well known.",
        "example": "The equation $E = mc^2$ is well known.",
        "notes": "Rendered with KaTeX."
      },
      {
        "id": "link",
        "name": "Link",
        "syntax": "[Visit our docs](https://teamspeak.com)",
        "example": "[Visit our docs](https://teamspeak.com)"
      },
      {
        "id": "reference_link",
        "name": "Reference Link",
        "syntax": "Read the [release notes][notes] or just [notes].\n\n[notes]: https://teamspeak.com/releases",
        "example": "Read the [release notes][notes] or just [notes].\n\n[notes]: https://teamspeak.com/releases"
      },
      {
        "id": "link_reference_definition",
        "name": "Link Reference Definition",
        "syntax": "[notes]: https://teamspeak.com/releases \"Our Notes, visible on Hover\"\n*Only rendered when [referenced][notes]*",
        "example": "[notes]: https://teamspeak.com/releases \"Our Notes, visible on Hover\"\n*Only rendered when [referenced][notes]*",
        "notes": "Definitions are metadata and are not rendered inline; they are referenced from link syntax elsewhere."
      },
      {
        "id": "sized_image_pipe",
        "name": "Sized Image (Pipe Syntax)",
        "syntax": "![Photo](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=300)\n![Banner](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=100% height=100)",
        "example": "![Photo](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=300)\n![Banner](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=100% height=100)"
      },
      {
        "id": "sized_image_equals",
        "name": "Sized Image (Equals Syntax)",
        "syntax": "![Avatar](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =80x80)\n![Thumbnail](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =200x)\n![Fit](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =100%x)",
        "example": "![Avatar](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =80x80)\n![Thumbnail](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =200x)\n![Fit](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =100%x)"
      },
      {
        "id": "autolink",
        "name": "Autolink",
        "syntax": "<https://teamspeak.com> or <support@teamspeak.com>",
        "example": "<https://teamspeak.com> or <support@teamspeak.com>"
      },
      {
        "id": "plain_url",
        "name": "Plain URL",
        "syntax": "Check out https://teamspeak.com for details.",
        "example": "Check out https://teamspeak.com for details."
      },
      {
        "id": "blockquote",
        "name": "Blockquote",
        "syntax": "> This is quoted text.\n> > Nested quote.",
        "example": "> This is quoted text.\n> > Nested quote."
      },
      {
        "id": "callout",
        "name": "Callout",
        "syntax": "> [!NOTE]\n> Remember to save your work.",
        "example": "> [!NOTE]\n> Remember to save your work.",
        "notes": "Supported types: NOTE, TIP, IMPORTANT, WARNING, CAUTION."
      },
      {
        "id": "unordered_list",
        "name": "Unordered List",
        "syntax": "- First item\n  - Nested item\n    - Deep nested item\n- Second item",
        "example": "- First item\n  - Nested item\n    - Deep nested item\n- Second item"
      },
      {
        "id": "ordered_list",
        "name": "Ordered List",
        "syntax": "1. First step\n   1. Nested step\n      1. Deep nested step\n2. Second step",
        "example": "1. First step\n   1. Nested step\n      1. Deep nested step\n2. Second step"
      },
      {
        "id": "task_list_item",
        "name": "Task List Item",
        "syntax": "- [x] Write the code\n  - [ ] Add nested task details\n- [ ] Ship it",
        "example": "- [x] Write the code\n  - [ ] Add nested task details\n- [ ] Ship it"
      },
      {
        "id": "fenced_code_block",
        "name": "Code Block",
        "syntax": "```javascript\nconst x = 42;\n```",
        "example": "```javascript\nconst x = 42;\n```"
      },
      {
        "id": "indented_code_block",
        "name": "Indented Code Block",
        "syntax": "    const x = 42;",
        "example": "    const x = 42;"
      },
      {
        "id": "fenced_math_block",
        "name": "Fenced Math Block",
        "syntax": "$$\na^2 + b^2 = c^2\n$$",
        "example": "$$\na^2 + b^2 = c^2\n$$",
        "notes": "Rendered with KaTeX."
      },
      {
        "id": "mermaid_diagram",
        "name": "Mermaid Diagram",
        "syntax": "```mermaid\nflowchart TD\n  A --> B\n```",
        "example": "```mermaid\nflowchart TD\n  A --> B\n```"
      },
      {
        "id": "table",
        "name": "Table",
        "syntax": "| Name | Role |\n|------|------|\n| Alice | Admin |",
        "example": "| Name | Role |\n|------|------|\n| Alice | Admin |"
      },
      {
        "id": "thematic_break",
        "name": "Thematic Break",
        "syntax": "---",
        "example": "---"
      },
      {
        "id": "details_summary",
        "name": "Details / Summary",
        "syntax": ":::details Click to expand\nHidden content here.\n:::",
        "example": ":::details Click to expand\nHidden content here.\n:::"
      },
      {
        "id": "align",
        "name": "Alignment Block",
        "syntax": ":::left\nStatus updates stay easy to scan.\n:::\n\n:::center\nMatch starts in 10 minutes.\n:::\n\n:::right\nETA 21:45\n:::\n\n:::justify\nPlease read the release notes before the maintenance window begins so everyone joins with the same context.\n:::",
        "example": ":::left\nStatus updates stay easy to scan.\n:::\n\n:::center\nMatch starts in 10 minutes.\n:::\n\n:::right\nETA 21:45\n:::\n\n:::justify\nPlease read the release notes before the maintenance window begins so everyone joins with the same context.\n:::",
        "notes": "Use `left`, `center`, `right`, or `justify` after the opening fence."
      },
      {
        "id": "footnote_reference",
        "name": "Footnote Reference",
        "syntax": "This claim needs a source[^1].\n\n[^1]: See the original paper for details.",
        "example": "This claim needs a source[^1].\n\n[^1]: See the original paper for details."
      },
      {
        "id": "footnote_definition",
        "name": "Footnote Definition",
        "syntax": "[^1]: See the original paper for details.",
        "example": "[^1]: See the original paper for details.",
        "notes": "Definitions are collected and rendered at the end of the document, ordered by first reference."
      },
      {
        "id": "spoiler",
        "name": "Spoiler",
        "syntax": "The answer is ||42||.",
        "example": "The answer is ||42||."
      },
      {
        "id": "escape_sequence",
        "name": "Escape Sequence",
        "syntax": "\\*this is not italic\\*",
        "example": "\\*this is not italic\\*"
      },
      {
        "id": "html_entity",
        "name": "HTML Entity",
        "syntax": "Tom &amp; Jerry",
        "example": "Tom &amp; Jerry"
      },
      {
        "id": "emoji",
        "name": "Emoji",
        "syntax": "That's great :thumbsup:!",
        "example": "That's great :thumbsup:!"
      }
    ]
  },
  "zh": {
    "title": "Markdown 帮助",
    "introTitle": "聊天 Markdown 方言",
    "introBody": "TeamSpeak 聊天 Markdown 接近 CommonMark，但采用以聊天为先的方言：\n\n- 一个物理行就是一个段落。\n- 通常不支持续行，这意味着：\n  - 引用块需要在每一行被引用的内容前加 `>`。\n  - 列表项为单行，因此每一行都需要各自的标记。\n  - 等等…\n- 行内和块级 HTML 均被视为纯文本。\n- 我们仍像以前一样支持 `BBCode` 标签，但建议新消息使用 Markdown 语法",
    "syntaxTitle": "支持的语法参考",
    "syntaxLabel": "语法",
    "exampleLabel": "渲染示例",
    "notesLabel": "说明",
    "back": "返回",
    "copySyntax": "复制到剪贴板",
    "entries": [
      {
        "id": "heading",
        "name": "标题",
        "syntax": "# 主标题\n## 章节标题\n### 小节标题",
        "example": "# 主标题\n## 章节标题\n### 小节标题"
      },
      {
        "id": "setext_heading",
        "name": "Setext 标题",
        "syntax": "章节标题\n---",
        "example": "章节标题\n---"
      },
      {
        "id": "emphasis_italic",
        "name": "强调（斜体）",
        "syntax": "这是*斜体*文本。",
        "example": "这是*斜体*文本。"
      },
      {
        "id": "strong_bold",
        "name": "加重（粗体）",
        "syntax": "这是**粗体**文本。",
        "example": "这是**粗体**文本。"
      },
      {
        "id": "strikethrough",
        "name": "删除线",
        "syntax": "这~~不再相关~~。",
        "example": "这~~不再相关~~。"
      },
      {
        "id": "underline",
        "name": "下划线",
        "syntax": "这是++带下划线++文本。",
        "example": "这是++带下划线++文本。"
      },
      {
        "id": "highlight",
        "name": "高亮",
        "syntax": "发布将于==明天 19:00==开始。",
        "example": "发布将于==明天 19:00==开始。"
      },
      {
        "id": "superscript",
        "name": "上标",
        "syntax": "2^10^ 等于 1024。",
        "example": "2^10^ 等于 1024。"
      },
      {
        "id": "subscript",
        "name": "下标",
        "syntax": "水的化学式是 H~2~O。",
        "example": "水的化学式是 H~2~O。"
      },
      {
        "id": "inline_code",
        "name": "行内代码",
        "syntax": "运行 `npm install` 开始。",
        "example": "运行 `npm install` 开始。"
      },
      {
        "id": "inline_math",
        "name": "行内数学",
        "syntax": "方程 $E = mc^2$ 很有名。",
        "example": "方程 $E = mc^2$ 很有名。",
        "notes": "使用 KaTeX 渲染。"
      },
      {
        "id": "link",
        "name": "链接",
        "syntax": "[访问我们的文档](https://teamspeak.com)",
        "example": "[访问我们的文档](https://teamspeak.com)"
      },
      {
        "id": "reference_link",
        "name": "引用式链接",
        "syntax": "阅读[发行说明][notes]，或直接查看 [notes]。\n\n[notes]: https://teamspeak.com/releases",
        "example": "阅读[发行说明][notes]，或直接查看 [notes]。\n\n[notes]: https://teamspeak.com/releases"
      },
      {
        "id": "link_reference_definition",
        "name": "链接引用定义",
        "syntax": "[notes]: https://teamspeak.com/releases \"我们的注释，悬停时可见\"\n*仅在被[引用][notes]时渲染*",
        "example": "[notes]: https://teamspeak.com/releases \"我们的注释，悬停时可见\"\n*仅在被[引用][notes]时渲染*",
        "notes": "定义是元数据，不会以内联方式渲染；它们由其他位置的链接语法引用。"
      },
      {
        "id": "sized_image_pipe",
        "name": "指定尺寸图片（管道语法）",
        "syntax": "![照片](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=300)\n![横幅](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=100% height=100)",
        "example": "![照片](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=300)\n![横幅](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg | width=100% height=100)"
      },
      {
        "id": "sized_image_equals",
        "name": "指定尺寸图片（等号语法）",
        "syntax": "![头像](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =80x80)\n![缩略图](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =200x)\n![适应](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =100%x)",
        "example": "![头像](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =80x80)\n![缩略图](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =200x)\n![适应](https://teamspeak.com/user/themes/teamspeak/images/logo_inverse.svg =100%x)"
      },
      {
        "id": "autolink",
        "name": "自动链接",
        "syntax": "<https://teamspeak.com> 或 <support@teamspeak.com>",
        "example": "<https://teamspeak.com> 或 <support@teamspeak.com>"
      },
      {
        "id": "plain_url",
        "name": "纯 URL",
        "syntax": "访问 https://teamspeak.com 查看详情。",
        "example": "访问 https://teamspeak.com 查看详情。"
      },
      {
        "id": "blockquote",
        "name": "块引用",
        "syntax": "> 这是引用文本。\n> > 嵌套引用。",
        "example": "> 这是引用文本。\n> > 嵌套引用。"
      },
      {
        "id": "callout",
        "name": "提示块",
        "syntax": "> [!NOTE]\n> 记得保存你的工作。",
        "example": "> [!NOTE]\n> 记得保存你的工作。",
        "notes": "支持的类型：NOTE、TIP、IMPORTANT、WARNING、CAUTION。"
      },
      {
        "id": "unordered_list",
        "name": "无序列表",
        "syntax": "- 第一项\n  - 嵌套项\n    - 深层嵌套项\n- 第二项",
        "example": "- 第一项\n  - 嵌套项\n    - 深层嵌套项\n- 第二项"
      },
      {
        "id": "ordered_list",
        "name": "有序列表",
        "syntax": "1. 第一步\n   1. 嵌套步骤\n      1. 深层嵌套步骤\n2. 第二步",
        "example": "1. 第一步\n   1. 嵌套步骤\n      1. 深层嵌套步骤\n2. 第二步"
      },
      {
        "id": "task_list_item",
        "name": "任务列表项",
        "syntax": "- [x] 编写代码\n  - [ ] 添加嵌套任务详情\n- [ ] 发布",
        "example": "- [x] 编写代码\n  - [ ] 添加嵌套任务详情\n- [ ] 发布"
      },
      {
        "id": "fenced_code_block",
        "name": "代码块",
        "syntax": "```javascript\nconst x = 42;\n```",
        "example": "```javascript\nconst x = 42;\n```"
      },
      {
        "id": "indented_code_block",
        "name": "缩进代码块",
        "syntax": "    const x = 42;",
        "example": "    const x = 42;"
      },
      {
        "id": "fenced_math_block",
        "name": "围栏数学块",
        "syntax": "$$\na^2 + b^2 = c^2\n$$",
        "example": "$$\na^2 + b^2 = c^2\n$$",
        "notes": "使用 KaTeX 渲染。"
      },
      {
        "id": "mermaid_diagram",
        "name": "Mermaid 图表",
        "syntax": "```mermaid\nflowchart TD\n  A --> B\n```",
        "example": "```mermaid\nflowchart TD\n  A --> B\n```"
      },
      {
        "id": "table",
        "name": "表格",
        "syntax": "| 名称 | 角色 |\n|------|------|\n| Alice | 管理员 |",
        "example": "| 名称 | 角色 |\n|------|------|\n| Alice | 管理员 |"
      },
      {
        "id": "thematic_break",
        "name": "主题分隔线",
        "syntax": "---",
        "example": "---"
      },
      {
        "id": "details_summary",
        "name": "详情 / 摘要",
        "syntax": ":::details 点击展开\n此处为隐藏内容。\n:::",
        "example": ":::details 点击展开\n此处为隐藏内容。\n:::"
      },
      {
        "id": "align",
        "name": "对齐块",
        "syntax": ":::left\n状态更新仍然易于浏览。\n:::\n\n:::center\n比赛将在 10 分钟后开始。\n:::\n\n:::right\nETA 21:45\n:::\n\n:::justify\n请在维护窗口开始前阅读发行说明，确保每个人加入时都有相同的上下文。\n:::",
        "example": ":::left\n状态更新仍然易于浏览。\n:::\n\n:::center\n比赛将在 10 分钟后开始。\n:::\n\n:::right\nETA 21:45\n:::\n\n:::justify\n请在维护窗口开始前阅读发行说明，确保每个人加入时都有相同的上下文。\n:::",
        "notes": "在开始围栏后使用 `left`、`center`、`right` 或 `justify`。"
      },
      {
        "id": "footnote_reference",
        "name": "脚注引用",
        "syntax": "此声明需要来源[^1]。\n\n[^1]: 详情请参阅原始论文。",
        "example": "此声明需要来源[^1]。\n\n[^1]: 详情请参阅原始论文。"
      },
      {
        "id": "footnote_definition",
        "name": "脚注定义",
        "syntax": "[^1]: 详情请参阅原始论文。",
        "example": "[^1]: 详情请参阅原始论文。",
        "notes": "定义会被收集并按首次引用的顺序在文档末尾渲染。"
      },
      {
        "id": "spoiler",
        "name": "剧透",
        "syntax": "答案是 ||42||。",
        "example": "答案是 ||42||。"
      },
      {
        "id": "escape_sequence",
        "name": "转义序列",
        "syntax": "\\*这不是斜体\\*",
        "example": "\\*这不是斜体\\*"
      },
      {
        "id": "html_entity",
        "name": "HTML 实体",
        "syntax": "Tom &amp; Jerry",
        "example": "Tom &amp; Jerry"
      },
      {
        "id": "emoji",
        "name": "Emoji",
        "syntax": "太棒了 :thumbsup:!",
        "example": "太棒了 :thumbsup:!"
      }
    ]
  }
});

const ICONS = Object.freeze({
  copy: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M16.177 9.059h-5.824a1.294 1.294 0 0 0-1.294 1.294v5.824c0 .715.58 1.294 1.294 1.294h5.824c.715 0 1.294-.58 1.294-1.294v-5.824c0-.715-.58-1.294-1.294-1.294Z"/><path d="M6.469 12.941h-.647a1.294 1.294 0 0 1-1.295-1.294V5.823c0-.343.137-.672.379-.915.243-.242.572-.379.916-.379h5.824c.343 0 .672.136.915.379.243.243.379.572.379.915v.647"/></svg>',
});

const MARKDOWN_THUMBSUP_PATHS = Object.freeze([
  Object.freeze({
    fill: "#FFDB5E",
    d: "M34.956 17.916c0-.503-.12-.975-.321-1.404-1.341-4.326-7.619-4.01-16.549-4.221-1.493-.035-.639-1.798-.115-5.668.341-2.517-1.282-6.382-4.01-6.382-4.498 0-.171 3.548-4.148 12.322-2.125 4.688-6.875 2.062-6.875 6.771v10.719c0 1.833.18 3.595 2.758 3.885C8.195 34.219 7.633 36 11.238 36h18.044c1.838 0 3.333-1.496 3.333-3.334 0-.762-.267-1.456-.698-2.018 1.02-.571 1.72-1.649 1.72-2.899 0-.76-.266-1.454-.696-2.015 1.023-.57 1.725-1.649 1.725-2.901 0-.909-.368-1.733-.961-2.336.757-.611 1.251-1.535 1.251-2.581z",
  }),
  Object.freeze({
    fill: "#EE9547",
    d: "M23.02 21.249h8.604c1.17 0 2.268-.626 2.866-1.633.246-.415.109-.952-.307-1.199-.415-.247-.952-.108-1.199.307-.283.479-.806.775-1.361.775h-8.81c-.873 0-1.583-.71-1.583-1.583s.71-1.583 1.583-1.583H28.7c.483 0 .875-.392.875-.875s-.392-.875-.875-.875h-5.888c-1.838 0-3.333 1.495-3.333 3.333 0 1.025.475 1.932 1.205 2.544-.615.605-.998 1.445-.998 2.373 0 1.028.478 1.938 1.212 2.549-.611.604-.99 1.441-.99 2.367 0 1.12.559 2.108 1.409 2.713-.524.589-.852 1.356-.852 2.204 0 1.838 1.495 3.333 3.333 3.333h5.484c1.17 0 2.269-.625 2.867-1.632.247-.415.11-.952-.305-1.199-.416-.245-.953-.11-1.199.305-.285.479-.808.776-1.363.776h-5.484c-.873 0-1.583-.71-1.583-1.583s.71-1.583 1.583-1.583h6.506c1.17 0 2.27-.626 2.867-1.633.247-.416.11-.953-.305-1.199-.419-.251-.954-.11-1.199.305-.289.487-.799.777-1.363.777h-7.063c-.873 0-1.583-.711-1.583-1.584s.71-1.583 1.583-1.583h8.091c1.17 0 2.269-.625 2.867-1.632.247-.415.11-.952-.305-1.199-.417-.246-.953-.11-1.199.305-.289.486-.799.776-1.363.776H23.02c-.873 0-1.583-.71-1.583-1.583s.709-1.584 1.583-1.584z",
  }),
]);

function normalizedLanguage(language) {
  return language === "zh" ? "zh" : "en";
}

function firstText(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function matrixHost(matrixId) {
  const value = firstText(matrixId);
  const separator = value.lastIndexOf(":");
  return separator >= 0 ? value.slice(separator + 1) : "";
}

function makeElement(documentRef, tagName, className = "", text = "") {
  const element = documentRef.createElement(tagName);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function buildWidget(documentRef, title) {
  const wrapper = makeElement(documentRef, "section", "tsv-widget-wrapper settings-widget ts-chat-markdown-help-widget");
  const heading = makeElement(documentRef, "div", "tsv-widget-section-header settings-widget-heading");
  heading.append(makeElement(documentRef, "div", "title", title));
  const card = makeElement(documentRef, "div", "ts-card ts-widget full");
  const content = makeElement(documentRef, "div", "ts-card-setting-container");
  card.append(content);
  wrapper.append(heading, card);
  return { wrapper, content };
}

const MARKDOWN_HELP_INLINE_MARKS = Object.freeze([
  Object.freeze({ marker: "**", tag: "strong" }),
  Object.freeze({ marker: "~~", tag: "del" }),
  Object.freeze({ marker: "++", tag: "u" }),
  Object.freeze({ marker: "==", tag: "mark", className: "md-highlight" }),
  Object.freeze({ marker: "||", tag: "span", className: "md-spoiler" }),
  Object.freeze({ marker: "^", tag: "sup" }),
  Object.freeze({ marker: "~", tag: "sub" }),
  Object.freeze({ marker: "*", tag: "em" }),
]);

const MARKDOWN_HELP_ENTITIES = Object.freeze({
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: "\u00a0",
  quot: '"',
});

const MARKDOWN_HELP_EMOJI = Object.freeze({
  "+1": "👍",
  "-1": "👎",
  clap: "👏",
  heart: "❤️",
  joy: "😂",
  smile: "😄",
  tada: "🎉",
  thinking: "🤔",
  thumbsdown: "👎",
  thumbsup: "👍",
  warning: "⚠️",
});

function appendMarkdownText(parent, text) {
  if (!text) return;
  const documentRef = parent.ownerDocument;
  if (documentRef?.createTextNode) {
    parent.append(documentRef.createTextNode(text));
    return;
  }
  parent.append({
    nodeValue: text,
    ownerDocument: documentRef,
    textContent: text,
  });
}

function markdownElement(documentRef, tagName, className = "") {
  const element = documentRef.createElement(tagName);
  if (className) element.className = className;
  return element;
}

function markdownSvgElement(documentRef, tagName, attributes = {}, className = "") {
  const element = documentRef.createElementNS?.( "http://www.w3.org/2000/svg", tagName )
    ?? documentRef.createElement(tagName);
  if (className) {
    try {
      element.className = className;
    } catch {
      element.setAttribute("class", className);
    }
  }
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

function markdownBase64(value) {
  if (typeof globalThis.btoa !== "function") return "";
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

function appendHighlightedCodeLine(code, body, language) {
  const documentRef = code.ownerDocument;
  const line = markdownElement(documentRef, "span", "md-code-line");
  const javascriptTokens = language === "javascript"
    ? body.match(/const|\b\d+\b|===|!==|=>|[^\w\s]+|[A-Za-z_$][\w$]*|\s+/g)
    : null;
  if (!javascriptTokens) {
    appendMarkdownText(line, body);
    code.append(line);
    return;
  }
  for (const token of javascriptTokens) {
    let className = "";
    if (/^const$/.test(token)) className = "tok-keyword";
    else if (/^\d+$/.test(token)) className = "tok-number";
    else if (/^[^\w\s]+$/.test(token)) className = token === "=" ? "tok-operator" : "tok-punctuation";
    else if (/^[A-Za-z_$]/.test(token)) className = "tok-variableName tok-definition";
    const span = markdownElement(documentRef, "span", className);
    appendMarkdownText(span, token);
    line.append(span);
  }
  code.append(line);
}

function appendMarkdownCopyButton(codeBlock) {
  const documentRef = codeBlock.ownerDocument;
  const button = markdownElement(
    documentRef,
    "div",
    "tsv-button tsv-button-plain tsv-button-has-image md-codeblock-copy-button",
  );
  const iconStack = markdownElement(documentRef, "div", "tsv-icon tsv-icon-stack");
  const itemStack = markdownElement(documentRef, "div", "tsv-icon tsv-item-icon-stack");
  const svg = markdownSvgElement(documentRef, "svg", {
    role: "presentation",
    width: "22",
    height: "22",
    viewBox: "0 0 22 22",
    name: "item-copy",
    "shape-rendering": "geometricPrecision",
    style: "fill:none;",
  }, "tsv-icon tsv-icon-item-copy");
  svg.append(
    markdownSvgElement(documentRef, "path", {
      d: "M16.1771 9.05884H10.3529C9.63806 9.05884 9.05859 9.63831 9.05859 10.3531V16.1774C9.05859 16.8922 9.63806 17.4717 10.3529 17.4717H16.1771C16.8919 17.4717 17.4714 16.8922 17.4714 16.1774V10.3531C17.4714 9.63831 16.8919 9.05884 16.1771 9.05884Z",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }, "tsv-icon-base-stroke"),
    markdownSvgElement(documentRef, "path", {
      d: "M6.46876 12.9411H5.82162C5.47836 12.9411 5.14915 12.8048 4.90643 12.5621C4.6637 12.3193 4.52734 11.9901 4.52734 11.6469V5.8226C4.52734 5.47934 4.6637 5.15013 4.90643 4.90741C5.14915 4.66468 5.47836 4.52832 5.82162 4.52832H11.6459C11.9891 4.52832 12.3184 4.66468 12.5611 4.90741C12.8038 5.15013 12.9402 5.47934 12.9402 5.8226V6.46974",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }, "tsv-icon-base-stroke"),
  );
  itemStack.append(svg);
  iconStack.append(itemStack);
  button.append(iconStack);
  codeBlock.append(button);
}

function setMarkdownAttributes(element, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    if (value != null && value !== "") element.setAttribute(name, String(value));
  }
}

function appendMarkdownEmoji(parent, name) {
  if (name !== "thumbsup" && name !== "+1") {
    const node = markdownElement(parent.ownerDocument, "span", "ts-chat-markdown-emoji");
    node.setAttribute("data-emoji", name);
    appendMarkdownText(node, MARKDOWN_HELP_EMOJI[name]);
    parent.append(node);
    return;
  }

  const svg = markdownSvgElement(
    parent.ownerDocument,
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 36 36",
    },
    "ts-chat-message-content-emoji ts-parsed-text-content-emoji",
  );
  for (const source of MARKDOWN_THUMBSUP_PATHS) {
    const path = markdownSvgElement(parent.ownerDocument, "path", {
      fill: source.fill,
      d: source.d,
    });
    svg.append(path);
  }
  parent.append(svg);
}

function markdownElementDepth(root) {
  let maximumDepth = 0;
  const visit = (element, depth) => {
    maximumDepth = Math.max(maximumDepth, depth);
    for (const child of element.children ?? []) visit(child, depth + 1);
  };
  for (const child of root.children ?? []) visit(child, 1);
  return maximumDepth;
}

function appendMarkdownMath(parent, source, { displayMode = false } = {}) {
  const block = markdownElement(
    parent.ownerDocument,
    displayMode ? "div" : "span",
    displayMode ? "md-offline-math-preview" : "md-inline-math",
  );
  block.setAttribute("data-math-source", source);
  const katex = globalThis.katex;
  if (typeof katex?.render === "function") {
    try {
      const options = {
        displayMode,
        throwOnError: true,
        output: "html",
        maxSize: 100,
        maxExpand: 100,
      };
      katex.render(source, block, options);
      if (markdownElementDepth(block) > 75 && typeof katex.renderToString === "function") {
        block.innerHTML = katex.renderToString(source, { ...options, output: "mathml" });
      }
      parent.append(block);
      return block;
    } catch (error) {
      block.replaceChildren();
      const message = markdownElement(parent.ownerDocument, "span", "math-error");
      appendMarkdownText(message, error instanceof Error ? error.message : String(error));
      block.append(message);
    }
  }
  parent.append(block);
  return block;
}

function decodeMarkdownEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : whole;
    }
    if (entity.startsWith("#")) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : whole;
    }
    return MARKDOWN_HELP_ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

function safeMarkdownLink(value, { image = false } = {}) {
  const candidate = String(value ?? "").trim();
  if (!candidate) return "";
  if (image) {
    if (/^ts3image:/i.test(candidate)) return candidate;
    try {
      const url = new URL(candidate);
      if (["http:", "https:", "blob:"].includes(url.protocol)) return candidate;
    } catch {}
    return /^\/(?!\/)/.test(candidate) ? candidate : "";
  }
  try {
    const url = new URL(candidate);
    if (["http:", "https:", "mailto:"].includes(url.protocol)) return candidate;
  } catch {}
  if (/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(candidate)) {
    return `mailto:${candidate}`;
  }
  const schema = candidate.match(/^([a-z][a-z0-9+.-]*):/i);
  return schema
    ? `https:${candidate.slice(schema[0].length)}`
    : `https:${candidate}`;
}

function safeMarkdownEmail(value) {
  const candidate = String(value ?? "").trim();
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(candidate)) return "";
  return safeMarkdownLink(`mailto:${candidate}`);
}

function appendMarkdownLink(parent, label, rawUrl, options, state, title = "") {
  if (!options.links) {
    appendMarkdownText(parent, label);
    return;
  }
  const href = safeMarkdownLink(rawUrl);
  if (!href) {
    appendMarkdownText(parent, label);
    return;
  }
  const anchor = markdownElement(parent.ownerDocument, "a", "ts-parsed-link");
  anchor.setAttribute("href", href);
  anchor.setAttribute("target", options.linkTarget || "_blank");
  anchor.setAttribute("rel", "noreferrer noopener");
  anchor.setAttribute("tabindex", "-1");
  if (title) anchor.setAttribute("data-title", title);
  appendMarkdownInline(anchor, label, { ...options, links: false }, state, 1);
  parent.append(anchor);
}

function appendMarkdownMention(parent, userId, fallbackName, type = "", options = {}) {
  const mention = markdownElement(parent.ownerDocument, "span", "md-mention");
  mention.setAttribute("data-userid", userId);
  if (type) mention.setAttribute("data-type", type);
  if (userId === "_") {
    mention.className += " md-mention-everyone";
  } else if (
    (type === "numeric" && String(options.selfClientId ?? "") === userId) ||
    (type === "userId" && String(options.selfUserId ?? "") === userId)
  ) {
    mention.className += " md-mention-self";
  }
  appendMarkdownText(mention, `@${fallbackName || userId}`);
  parent.append(mention);
}

function projectMentionAt(text, index) {
  if (!text.startsWith("<@", index)) return null;
  const separator = text.indexOf("|", index + 2);
  const close = separator >= 0 ? text.indexOf(">", separator + 1) : -1;
  if (separator <= index + 2 || close <= separator + 1) return null;
  const userId = text.slice(index + 2, separator);
  const fallbackName = text.slice(separator + 1, close);
  if (/[\r\n]/.test(userId) || /[\r\n]/.test(fallbackName)) return null;
  return {
    userId,
    fallbackName,
    type: /^\d+$/.test(userId) ? "numeric" : "userId",
    length: close - index + 1,
  };
}

function matrixMentionAt(text, index) {
  const match = text.slice(index).match(/^@[A-Za-z0-9._=/-]+:[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  if (!match) return null;
  return {
    userId: match[0].slice(1),
    fallbackName: match[0].slice(1),
    type: "userId",
    length: match[0].length,
  };
}

function splitMarkdownDestination(value) {
  const source = String(value ?? "").trim();
  if (!source) return { destination: "", title: "" };
  if (source.startsWith("<")) {
    const close = source.indexOf(">");
    if (close > 0) {
      const remainder = source.slice(close + 1).trim();
      const titleMatch = remainder.match(/^(?:"([^"]*)"|'([^']*)'|\(([^)]*)\))$/);
      return {
        destination: source.slice(1, close).trim(),
        title: titleMatch?.[1] ?? titleMatch?.[2] ?? titleMatch?.[3] ?? "",
      };
    }
  }
  const titleMatch = source.match(/^(.*?)\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\))$/);
  if (titleMatch) {
    return {
      destination: titleMatch[1].trim(),
      title: titleMatch[2] ?? titleMatch[3] ?? titleMatch[4] ?? "",
    };
  }
  return { destination: source, title: "" };
}

function safeImageSize(value, axis) {
  if (!value) return "";
  const pattern = axis === "width"
    ? /^(?:\d+(?:\.\d+)?(?:px|%)?|\d+(?:\.\d+)?)$/
    : /^(?:\d+(?:\.\d+)?(?:px|%)?|\d+(?:\.\d+)?)$/;
  const match = String(value).match(pattern);
  if (!match) return "";
  return /^\d+(?:\.\d+)?$/.test(match[0]) ? `${match[0]}px` : match[0];
}

function parseMarkdownImageTarget(value) {
  const source = String(value ?? "").trim();
  const pipeIndex = source.indexOf("|");
  let destination = source;
  let width = "";
  let height = "";
  if (pipeIndex >= 0) {
    destination = source.slice(0, pipeIndex).trim();
    const attributes = source.slice(pipeIndex + 1);
    const widthMatch = attributes.match(/(?:^|\s)width\s*=\s*([^\s]+)/i);
    const heightMatch = attributes.match(/(?:^|\s)height\s*=\s*([^\s]+)/i);
    width = safeImageSize(widthMatch?.[1], "width");
    height = safeImageSize(heightMatch?.[1], "height");
  } else {
    const sizeMatch = destination.match(/^(.*?)\s+=([^\s]+)$/);
    if (sizeMatch) {
      destination = sizeMatch[1].trim();
      const dimensions = sizeMatch[2].match(/^(\d+(?:\.\d+)?%?)?x(\d+(?:\.\d+)?%?)?$/i);
      width = safeImageSize(dimensions?.[1], "width");
      height = safeImageSize(dimensions?.[2], "height");
    }
  }
  const parsed = splitMarkdownDestination(destination);
  return {
    destination: parsed.destination,
    title: parsed.title,
    width,
    height,
  };
}

function setMarkdownImageState(wrapper, state, detail = {}) {
  wrapper.setAttribute("data-image-state", state);
  if (state === "loading") {
    wrapper.setAttribute("aria-busy", "true");
  } else {
    wrapper.removeAttribute("aria-busy");
  }
  if (detail.error) wrapper.setAttribute("data-image-error", String(detail.error));
  else wrapper.removeAttribute("data-image-error");
}

function appendMarkdownImage(parent, label, rawTarget, options = {}) {
  const target = parseMarkdownImageTarget(rawTarget);
  const src = safeMarkdownLink(target.destination, { image: true });
  if (!src || !isTs3ImageSource(src)) {
    appendMarkdownText(parent, `![${label}](${rawTarget})`);
    return;
  }
  const image = markdownElement(parent.ownerDocument, "img", "ts-chat-markdown-image");
  image.setAttribute("alt", label);
  image.setAttribute("loading", "lazy");
  image.setAttribute("referrerpolicy", "no-referrer");
  image.draggable = false;
  if (target.title) image.setAttribute("title", target.title);
  const style = [];
  if (target.width) style.push(`width:${target.width}`);
  if (target.height) style.push(`height:${target.height}`);
  if (style.length) image.setAttribute("style", style.join(";"));

  const wrapper = markdownElement(
    parent.ownerDocument,
    "div",
    "md-offline-image-preview",
  );
  wrapper.draggable = false;
  wrapper.append(image);
  wrapper.append(markdownMermaidRenderControls(wrapper));
  parent.append(wrapper);

  const reportImageError = error => {
    const normalized = error instanceof Error ? error : new Error(String(error));
    setMarkdownImageState(wrapper, "error", { error: normalized.message });
    options.onImageError?.({ error: normalized, source: src, wrapper });
  };
  image.addEventListener("load", () => {
    setMarkdownImageState(wrapper, "ready");
  });
  image.addEventListener("error", () => {
    reportImageError(new Error("image_load_failed"));
  });

  let disposed = false;
  let cancelResolvedImage = null;
  wrapper.markdownImageDispose = () => {
    if (disposed) return;
    disposed = true;
    cancelResolvedImage?.();
    cancelResolvedImage = null;
  };

  const setSource = value => {
    const resolved = safeMarkdownLink(value, { image: true });
    if (disposed || !resolved || isTs3ImageSource(resolved)) {
      setMarkdownImageState(wrapper, "error", { error: "unavailable" });
      return false;
    }
    setMarkdownImageState(wrapper, "loading");
    image.setAttribute("src", resolved);
    return true;
  };

  const resolver = options.imageResolver;
  if (typeof resolver !== "function") {
    reportImageError(new Error("resolver_unavailable"));
    return;
  }

  const parsed = parseTs3ImageSource(src);
  setMarkdownImageState(wrapper, "loading");
  const finish = result => {
    if (disposed) {
      result?.cancel?.();
      return;
    }
    cancelResolvedImage = typeof result?.cancel === "function" ? result.cancel : null;
    const resolved = typeof result === "string"
      ? result
      : result?.url || result?.src || "";
    if (!setSource(resolved)) {
      reportImageError(new Error("ts3image_resolution_failed"));
    }
  };
  let resolution;
  try {
    resolution = resolver({
      channelId: options.channelId,
      image,
      parsed,
      source: src,
      wrapper,
    });
  } catch (error) {
    reportImageError(error);
    return;
  }
  Promise.resolve(resolution).then(finish).catch(error => {
    if (disposed) return;
    reportImageError(error);
  });
}

function markdownFootnoteLabel(state, id) {
  const normalized = id.trim().toLowerCase();
  if (!state.footnoteNumber.has(normalized)) {
    state.footnoteNumber.set(normalized, state.footnoteOrder.length + 1);
    state.footnoteOrder.push(normalized);
  }
  return state.footnoteNumber.get(normalized);
}

function findClosingParenthesis(value, openIndex) {
  let depth = 1;
  for (let index = openIndex + 1; index < value.length; index += 1) {
    if (value[index] === "\\") {
      index += 1;
      continue;
    }
    if (value[index] === "(") depth += 1;
    if (value[index] === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function appendMarkdownInline(parent, value, options, state, depth = 0) {
  if (depth > 24) {
    appendMarkdownText(parent, value);
    return;
  }

  const text = String(value ?? "");
  let buffer = "";
  let index = 0;
  const flush = () => {
    if (buffer) appendMarkdownText(parent, decodeMarkdownEntities(buffer));
    buffer = "";
  };

  while (index < text.length) {
    if (text[index] === "\\" && index + 1 < text.length) {
      buffer += text[index + 1];
      index += 2;
      continue;
    }

    if (text[index] === "`") {
      const close = text.indexOf("`", index + 1);
      if (close > index + 1) {
        flush();
        const code = markdownElement(parent.ownerDocument, "code", "ts-chat-markdown-code");
        appendMarkdownText(code, text.slice(index + 1, close));
        parent.append(code);
        index = close + 1;
        continue;
      }
    }

    if (text[index] === "<" && text[index + 1] === "@") {
      const mention = projectMentionAt(text, index);
      if (mention) {
        flush();
        appendMarkdownMention(
          parent,
          mention.userId,
          mention.fallbackName,
          mention.type,
          options,
        );
        index += mention.length;
        continue;
      }
    }

    if (text[index] === "@") {
      const mention = matrixMentionAt(text, index);
      if (mention) {
        flush();
        appendMarkdownMention(
          parent,
          mention.userId,
          mention.fallbackName,
          mention.type,
          options,
        );
        index += mention.length;
        continue;
      }
    }

    if (options.links && text.startsWith("![", index)) {
      const labelEnd = text.indexOf("](", index + 2);
      const targetEnd = labelEnd >= 0 ? findClosingParenthesis(text, labelEnd + 1) : -1;
      if (labelEnd > index + 2 && targetEnd > labelEnd + 2) {
        flush();
        const label = text.slice(index + 2, labelEnd);
        const rawTarget = text.slice(labelEnd + 2, targetEnd).trim();
        if (!options.offlinePreview && isTs3ImageSource(rawTarget)) {
          appendMarkdownImage(parent, label, rawTarget, options);
        } else {
          appendMarkdownText(parent, `![${label}](${rawTarget})`);
        }
        index = targetEnd + 1;
        continue;
      }
    }

    if (text[index] === "[" && text[index + 1] === "^") {
      const close = text.indexOf("]", index + 2);
      if (close > index + 2) {
        const id = text.slice(index + 2, close).trim();
        const normalized = id.toLowerCase();
        const number = markdownFootnoteLabel(state, id);
        flush();
        const reference = markdownElement(parent.ownerDocument, "sup");
        appendMarkdownText(reference, String(number));
        parent.append(reference);
        index = close + 1;
        continue;
      }
    }

    if (options.links && text[index] === "[") {
      const labelEnd = text.indexOf("]", index + 1);
      if (labelEnd > index + 1) {
        const label = text.slice(index + 1, labelEnd);
        if (text[labelEnd + 1] === "(") {
          const targetEnd = findClosingParenthesis(text, labelEnd + 1);
          if (targetEnd > labelEnd + 2) {
            const target = splitMarkdownDestination(text.slice(labelEnd + 2, targetEnd));
            flush();
            appendMarkdownLink(parent, label, target.destination, options, state, target.title);
            index = targetEnd + 1;
            continue;
          }
        }
        let referenceId = "";
        let nextIndex = labelEnd + 1;
        if (text[labelEnd + 1] === "[") {
          const referenceEnd = text.indexOf("]", labelEnd + 2);
          if (referenceEnd > labelEnd + 2) {
            referenceId = text.slice(labelEnd + 2, referenceEnd).trim() || label;
            nextIndex = referenceEnd + 1;
          }
        } else {
          referenceId = label;
        }
        const reference = state.references.get(referenceId.trim().toLowerCase());
        if (reference) {
          flush();
          appendMarkdownLink(parent, label, reference.destination, options, state, reference.title);
          index = nextIndex;
          continue;
        }
      }
    }

    if (options.links && text[index] === "<") {
      const close = text.indexOf(">", index + 1);
      if (close > index + 1) {
        const candidate = text.slice(index + 1, close);
        const href = safeMarkdownLink(candidate) || safeMarkdownEmail(candidate);
        if (href) {
          flush();
          const anchor = markdownElement(parent.ownerDocument, "a", "ts-parsed-link");
          anchor.setAttribute("href", href);
          anchor.setAttribute("target", options.linkTarget || "_blank");
          anchor.setAttribute("rel", "noreferrer noopener");
          anchor.setAttribute("tabindex", "-1");
          appendMarkdownText(anchor, candidate);
          parent.append(anchor);
          index = close + 1;
          continue;
        }
      }
    }

    const mark = MARKDOWN_HELP_INLINE_MARKS.find(candidate => text.startsWith(candidate.marker, index));
    if (mark) {
      const contentStart = index + mark.marker.length;
      const close = text.indexOf(mark.marker, contentStart);
      if (close > contentStart) {
        flush();
        const node = markdownElement(parent.ownerDocument, mark.tag, mark.className);
        appendMarkdownInline(node, text.slice(contentStart, close), options, state, depth + 1);
        parent.append(node);
        index = close + mark.marker.length;
        continue;
      }
    }

    if (text[index] === "$") {
      const close = text.indexOf("$", index + 1);
      if (close > index + 1) {
        flush();
        appendMarkdownMath(parent, text.slice(index + 1, close));
        index = close + 1;
        continue;
      }
    }

    if (options.links && /^https?:\/\//i.test(text.slice(index))) {
      const match = text.slice(index).match(/^https?:\/\/[^\s<>()]+/i);
      if (match) {
        const candidate = match[0].replace(/[.,;:!?]+$/, "");
        const trailing = match[0].slice(candidate.length);
        flush();
        appendMarkdownLink(parent, candidate, candidate, options, state);
        if (trailing) buffer += trailing;
        index += match[0].length;
        continue;
      }
    }

    if (text[index] === ":") {
      const close = text.indexOf(":", index + 1);
      if (close > index + 1) {
        const name = text.slice(index + 1, close).toLowerCase();
        const emoji = MARKDOWN_HELP_EMOJI[name];
        if (emoji) {
          flush();
          appendMarkdownEmoji(parent, name);
          index = close + 1;
          continue;
        }
      }
    }

    if (text[index] === "&") {
      const match = text.slice(index).match(/^&(#x[\da-f]+|#\d+|[a-z]+);/i);
      if (match) {
        buffer += match[0];
        index += match[0].length;
        continue;
      }
    }

    buffer += text[index];
    index += 1;
  }
  flush();
}

function normalizeMarkdownLines(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n").split("\n");
}

function markdownReferenceId(value) {
  return String(value ?? "").trim().toLowerCase();
}

function collectMarkdownReferences(lines, state) {
  for (const line of lines) {
    const footnote = line.match(/^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/);
    if (footnote) {
      const id = markdownReferenceId(footnote[1]);
      state.footnotes.set(id, footnote[2]);
      if (!state.footnoteDefinitionOrder.includes(id)) state.footnoteDefinitionOrder.push(id);
      continue;
    }
    const reference = line.match(
      /^\s{0,3}\[([^\]]+)\]:\s*(\S+?)(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?\s*$/,
    );
    if (!reference || reference[1].startsWith("^")) continue;
    state.references.set(markdownReferenceId(reference[1]), {
      destination: reference[2],
      title: reference[3] ?? reference[4] ?? reference[5] ?? "",
    });
  }
}

function isMarkdownDefinition(line) {
  return /^\s{0,3}\[\^?[^\]]+\]:/.test(line);
}

function matchMarkdownList(line) {
  const match = line.match(/^(\s*)([-+*]|\d+[.)])\s+(.*)$/);
  if (!match) return null;
  return {
    indent: match[1].replace(/\t/g, "    ").length,
    ordered: /^\d/.test(match[2]),
    content: match[3],
  };
}

function splitMarkdownTableRow(line) {
  const source = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [];
  let cell = "";
  let escaped = false;
  for (const character of source) {
    if (escaped) {
      cell += character;
      escaped = false;
      continue;
    }
    if (character === "\\") {
      escaped = true;
      continue;
    }
    if (character === "|") {
      cells.push(cell.trim());
      cell = "";
      continue;
    }
    cell += character;
  }
  cells.push(cell.trim());
  return cells;
}

function markdownTableSeparator(line) {
  if (!line.includes("|")) return [];
  const cells = splitMarkdownTableRow(line);
  if (!cells.length || !cells.every(cell => /^:?-{3,}:?$/.test(cell))) return [];
  return cells.map(cell => {
    if (cell.startsWith(":") && cell.endsWith(":")) return "center";
    if (cell.startsWith(":")) return "left";
    if (cell.endsWith(":")) return "right";
    return "";
  });
}

function markdownUtf8Base64(value) {
  const source = String(value ?? "");
  if (typeof globalThis.btoa !== "function" || typeof TextEncoder !== "function") return "";
  const bytes = new TextEncoder().encode(source);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

function appendMarkdownHighlightedSource(parent, value, language) {
  const source = String(value ?? "");
  if (language !== "javascript" && language !== "js") {
    appendMarkdownText(parent, source);
    return;
  }
  const pattern = /(\b(?:const|let|var|function|return|if|else|for|while|new|class|import|from|export)\b)|(\b[A-Za-z_$][\w$]*(?=\s*=))|(=|===|!==|=>|[+\-*/<>])|(\b\d+(?:\.\d+)?\b)|([;,.()[\]{}:])/g;
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > cursor) appendMarkdownText(parent, source.slice(cursor, match.index));
    const token = markdownElement(parent.ownerDocument, "span");
    if (match[1]) token.className = "tok-keyword";
    else if (match[2]) token.className = "tok-variableName tok-definition";
    else if (match[3]) token.className = "tok-operator";
    else if (match[4]) token.className = "tok-number";
    else token.className = "tok-punctuation";
    appendMarkdownText(token, match[0]);
    parent.append(token);
    cursor = match.index + match[0].length;
  }
  if (cursor < source.length) appendMarkdownText(parent, source.slice(cursor));
}

function appendMarkdownCopyIcon(parent) {
  const wrapper = markdownElement(parent.ownerDocument, "div", "tsv-icon tsv-icon-stack");
  const icon = markdownElement(parent.ownerDocument, "div", "tsv-icon tsv-item-icon-stack");
  const svg = markdownElement(parent.ownerDocument, "svg", "tsv-icon tsv-icon-item-copy");
  setMarkdownAttributes(svg, {
    role: "presentation",
    width: "22",
    height: "22",
    viewBox: "0 0 22 22",
    name: "item-copy",
    "shape-rendering": "geometricPrecision",
    style: "fill: none;",
  });
  for (const source of [
    "M16.1771 9.05884H10.3529C9.63806 9.05884 9.05859 9.63831 9.05859 10.3531V16.1774C9.05859 16.8922 9.63806 17.4717 10.3529 17.4717H16.1771C16.8919 17.4717 17.4714 16.8922 17.4714 16.1774V10.3531C17.4714 9.63831 16.8919 9.05884 16.1771 9.05884Z",
    "M6.46876 12.9411H5.82162C5.47836 12.9411 5.14915 12.8048 4.90643 12.5621C4.6637 12.3193 4.52734 11.9901 4.52734 11.6469V5.8226C4.52734 5.47934 4.6637 5.15013 4.90643 4.90741C5.14915 4.66468 5.47836 4.52832 5.82162 4.52832H11.6459C11.9891 4.52832 12.3184 4.66468 12.5611 4.90741C12.8038 5.15013 12.9402 5.47934 12.9402 5.8226V6.46974",
  ]) {
    const path = markdownElement(parent.ownerDocument, "path", "tsv-icon-base-stroke");
    setMarkdownAttributes(path, {
      d: source,
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    svg.append(path);
  }
  icon.append(svg);
  wrapper.append(icon);
  parent.append(wrapper);
}

function createMarkdownCodeBlock(parent, value, language) {
  const wrapper = markdownElement(parent.ownerDocument, "div", "md-codeblock-with-copy");
  const pre = markdownElement(parent.ownerDocument, "pre");
  if (language) pre.setAttribute("data-code-lang", language);
  const code = markdownElement(
    parent.ownerDocument,
    "code",
    `${language ? `language-${language} ` : ""}cm-highlighted`,
  );
  const encoded = markdownUtf8Base64(value);
  if (encoded) code.setAttribute("data-code", encoded);
  const line = markdownElement(parent.ownerDocument, "span", "md-code-line");
  appendMarkdownHighlightedSource(line, value, language);
  code.append(line);
  pre.append(code);
  wrapper.append(pre);
  appendMarkdownCopyButton(wrapper);
  parent.append(wrapper);
  return wrapper;
}

function readMarkdownMermaidViewBox(svg) {
  let x = 0;
  let y = 0;
  let width = 0;
  let height = 0;
  const viewBox = svg.getAttribute("viewBox");
  if (viewBox) {
    const values = viewBox.trim().split(/[\s,]+/).map(Number);
    if (values.length === 4 && values.every(value => !Number.isNaN(value))) {
      [x, y, width, height] = values;
    }
  }
  if (!width || !height) {
    width = Number.parseFloat(svg.getAttribute("width") || "0") || svg.clientWidth || 300;
    height = Number.parseFloat(svg.getAttribute("height") || "0") || svg.clientHeight || 150;
  }
  return { x, y, w: width, h: height };
}

function fitMarkdownMermaidViewBox(containerWidth, containerHeight, viewBox) {
  let width = viewBox.w;
  let height = viewBox.h;
  let x = viewBox.x;
  let y = viewBox.y;
  let worldWidth = viewBox.w;
  let worldHeight = viewBox.h;
  let worldX = viewBox.x;
  let worldY = viewBox.y;
  if (containerWidth > 0 && containerHeight > 0) {
    const aspectRatio = containerWidth / containerHeight;
    const centerX = viewBox.x + viewBox.w / 2;
    const centerY = viewBox.y + viewBox.h / 2;
    width = Math.max(viewBox.w, viewBox.h * aspectRatio);
    height = width / aspectRatio;
    if (height < viewBox.h) {
      height = viewBox.h;
      width = height * aspectRatio;
    }
    const scale = Math.max(
      containerWidth / Math.max(width, 1),
      containerHeight / Math.max(height, 1),
      1,
    );
    width *= scale;
    height *= scale;
    x = centerX - width / 2;
    y = centerY - height / 2;
    worldX = Math.min(viewBox.x, x);
    worldY = Math.min(viewBox.y, y);
    worldWidth = Math.max(viewBox.x + viewBox.w, x + width) - worldX;
    worldHeight = Math.max(viewBox.y + viewBox.h, y + height) - worldY;
  }
  return { x, y, width, height, worldX, worldY, worldWidth, worldHeight };
}

function normalizeMarkdownMermaidSvg(container) {
  const svg = container.querySelector?.(":scope > svg");
  if (!svg || container.clientWidth <= 0 || container.clientHeight <= 0) return false;
  const original = readMarkdownMermaidViewBox(svg);
  svg.setAttribute("data-original-viewbox", `${original.x} ${original.y} ${original.w} ${original.h}`);
  const fitted = fitMarkdownMermaidViewBox(
    container.clientWidth,
    container.clientHeight,
    original,
  );
  svg.setAttribute("viewBox", `${fitted.x} ${fitted.y} ${fitted.width} ${fitted.height}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.style.width = "auto";
  svg.style.height = "100%";
  svg.style.maxWidth = "100%";
  return true;
}

function settleMarkdownMermaidSvg(container) {
  const view = container.ownerDocument.defaultView;
  let observer = null;
  const normalize = () => {
    if (!normalizeMarkdownMermaidSvg(container)) return;
    observer?.disconnect();
  };
  if (typeof view?.ResizeObserver === "function") {
    observer = new view.ResizeObserver(normalize);
    observer.observe(container);
  }
  if (typeof view?.requestAnimationFrame === "function") {
    view.requestAnimationFrame(normalize);
    view.setTimeout(normalize, 50);
  } else {
    normalize();
  }
}

const MARKDOWN_MERMAID_STATES = Object.freeze([
  "wait_for_user",
  "wait_for_rendering",
  "rendering",
  "success",
  "failure",
]);

const MARKDOWN_MERMAID_PLACEHOLDER_COPY = Object.freeze({
  en: Object.freeze({
    actionLoad: "Load Diagram",
    actionRetry: "Retry",
    empty: "Diagram source is empty",
    failure: "Diagram failed to render",
    hintManualAutoDisabled: "Auto-load is disabled. Load this diagram manually.",
    hintManualComplexity: "This diagram is too complex to auto-load and requires manual approval.",
    hintQueue: "Rendering starts when the queue reaches this diagram.",
    hintRendering: "Rendering is in progress.",
    rendering: "Rendering diagram...",
    waitForRendering: "Waiting in render queue...",
    waitForUser: "This diagram is not loaded yet.",
  }),
  zh: Object.freeze({
    actionLoad: "加载图表",
    actionRetry: "重试",
    empty: "图表源为空",
    failure: "图表渲染失败",
    hintManualAutoDisabled: "自动加载已禁用。请手动加载此图表。",
    hintManualComplexity: "此图表过于复杂，无法自动加载，需要手动批准。",
    hintQueue: "当队列到达此图表时开始渲染。",
    hintRendering: "正在渲染。",
    rendering: "正在渲染图表...",
    waitForRendering: "正在等待渲染队列...",
    waitForUser: "此图表尚未加载。",
  }),
});

function markdownMermaidDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

function markdownMermaidCacheEnvironment(environment) {
  return JSON.stringify([
    environment?.fontFamily || "",
    environment?.fontFamilyMono || "",
    Number(environment?.fontSize) || 0,
  ]);
}

function markdownMermaidSchedule(callback) {
  const view = globalThis.window;
  if (typeof view?.requestIdleCallback === "function") {
    view.requestIdleCallback(callback, { timeout: 300 });
    return;
  }
  if (typeof view?.requestAnimationFrame === "function") {
    view.requestAnimationFrame(callback);
    return;
  }
  setTimeout(callback, 0);
}

function markdownMermaidScheduleDelay(callback, delay) {
  const view = globalThis.window;
  if (typeof view?.setTimeout === "function") {
    view.setTimeout(callback, delay);
    return;
  }
  setTimeout(callback, delay);
}

const markdownMermaidLoadedFonts = new Set();

async function markdownMermaidLoadFont(environment) {
  const fontSet = globalThis.document?.fonts;
  const key = markdownMermaidCacheEnvironment(environment);
  if (!fontSet || markdownMermaidLoadedFonts.has(key)) return;
  try {
    await fontSet.load(`${environment.fontSize}px ${environment.fontFamily}`);
  } catch {
    // Font discovery is an optimization used by the native renderer.
  }
  markdownMermaidLoadedFonts.add(key);
}

export function markdownMermaidComplexity(source) {
  const text = String(source ?? "");
  return text
    .split(/\r?\n/)
    .filter(line => line.trim().length > 0).length
    + 3 * (text.match(/(-->|---|==>|-\.\->|==)/g) || []).length
    + 2 * (text.match(/\[[^\]]+\]|\([^)]+\)|\{[^}]+\}/g) || []).length;
}

export class MarkdownMermaidScheduler {
  static SIMPLE_THRESHOLD = 2000;

  static DEFAULT_MAX_CACHE_ENTRIES = 50;

  static DEFAULT_MIN_INTER_RENDER_DELAY_MS = 16;

  constructor({
    maxCacheEntries = MarkdownMermaidScheduler.DEFAULT_MAX_CACHE_ENTRIES,
    minInterRenderDelayMs = MarkdownMermaidScheduler.DEFAULT_MIN_INTER_RENDER_DELAY_MS,
    loadEnvironment = markdownMermaidLoadFont,
    now = () => Date.now(),
    render,
    schedule = markdownMermaidSchedule,
    scheduleDelay = markdownMermaidScheduleDelay,
  } = {}) {
    if (typeof render !== "function") {
      throw new TypeError("MarkdownMermaidScheduler requires a render function");
    }
    this.maxCacheEntries = Math.max(1, Math.floor(maxCacheEntries));
    this.minInterRenderDelayMs = Math.max(0, Math.floor(minInterRenderDelayMs));
    this.loadEnvironment = typeof loadEnvironment === "function"
      ? loadEnvironment
      : async () => {};
    this.loadedEnvironments = new Set();
    this.now = now;
    this.render = render;
    this.schedule = schedule;
    this.scheduleDelay = scheduleDelay;
    this.lastRenderStartedAt = 0;
    this.schedulerPending = false;
    this.inFlightKey = null;
    this.queue = [];
    this.jobsByKey = new Map();
    this.cache = new Map();
  }

  configure({
    maxCacheEntries,
    minInterRenderDelayMs,
  } = {}) {
    if (Number.isFinite(maxCacheEntries) && maxCacheEntries > 0) {
      this.maxCacheEntries = Math.floor(maxCacheEntries);
    }
    if (Number.isFinite(minInterRenderDelayMs) && minInterRenderDelayMs >= 0) {
      this.minInterRenderDelayMs = Math.floor(minInterRenderDelayMs);
    }
    this.evictCacheIfNeeded();
  }

  buildCacheKey(source, environment = {}) {
    return `${markdownMermaidCacheEnvironment(environment)}\n${String(source ?? "")}`;
  }

  computeComplexity(source) {
    return markdownMermaidComplexity(source);
  }

  shouldAutoQueue(mode, source) {
    return mode !== "never"
      && this.computeComplexity(source) < MarkdownMermaidScheduler.SIMPLE_THRESHOLD;
  }

  getCached(source, environment = {}) {
    return this.getCachedByKey(this.buildCacheKey(source, environment));
  }

  getCachedByKey(key) {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    entry.lastAccess = this.now();
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry;
  }

  queueRender(source, {
    environment = {},
    force = false,
    priority = "normal",
  } = {}) {
    const text = String(source ?? "");
    const key = this.buildCacheKey(text, environment);
    const normalizedPriority = priority === "high" ? "high" : "normal";
    const cachedEntry = force ? undefined : this.getCachedByKey(key);
    if (cachedEntry) {
      const started = Promise.resolve();
      if (cachedEntry.state === "success" && cachedEntry.result) {
        return {
          initialState: "success",
          key,
          result: Promise.resolve(cachedEntry.result),
          started,
        };
      }
      const error = cachedEntry.error || new Error("Invalid Mermaid cache entry.");
      return {
        initialState: "failure",
        key,
        result: Promise.reject(error),
        started,
      };
    }

    const existingJob = this.jobsByKey.get(key);
    if (existingJob) {
      if (normalizedPriority === "high" && existingJob.status === "wait_for_rendering") {
        const index = this.queue.findIndex(job => job.key === key);
        if (index > 0) {
          const [job] = this.queue.splice(index, 1);
          this.queue.unshift(job);
        }
      }
      return {
        initialState: existingJob.status,
        key,
        result: existingJob.result.promise,
        started: existingJob.started.promise,
      };
    }

    const job = {
      complexity: this.computeComplexity(text),
      environment,
      key,
      result: markdownMermaidDeferred(),
      source: text,
      started: markdownMermaidDeferred(),
      status: "wait_for_rendering",
    };
    if (normalizedPriority === "high") this.queue.unshift(job);
    else this.queue.push(job);
    this.jobsByKey.set(key, job);
    this.scheduleQueueProcessing();
    return {
      initialState: "wait_for_rendering",
      key,
      result: job.result.promise,
      started: job.started.promise,
    };
  }

  scheduleQueueProcessing() {
    if (this.schedulerPending || !this.queue.length || this.inFlightKey) return;
    this.schedulerPending = true;
    this.schedule(() => {
      this.schedulerPending = false;
      this.tryStartNextRender();
    });
  }

  tryStartNextRender() {
    if (this.inFlightKey || !this.queue.length) return;
    const elapsed = this.now() - this.lastRenderStartedAt;
    const remainingDelay = this.minInterRenderDelayMs - elapsed;
    if (remainingDelay > 0) {
      this.schedulerPending = true;
      this.scheduleDelay(() => {
        this.schedulerPending = false;
        this.scheduleQueueProcessing();
      }, remainingDelay);
      return;
    }

    const job = this.queue.shift();
    if (!job) return;
    this.inFlightKey = job.key;
    job.status = "rendering";
    job.started.resolve();
    this.lastRenderStartedAt = this.now();
    const idPrefix = `queued-mermaid-${markdownMermaidSequence++}`;

    Promise.resolve()
      .then(() => this.loadJobEnvironment(job.environment))
      .then(() => this.render(job.source, {
        ...job.environment,
        idPrefix,
      }))
      .then(result => {
        if (!result?.svg) throw new Error("Diagram renderer returned no SVG");
        const cachedResult = {
          complexity: Number.isFinite(result.complexity)
            ? result.complexity
            : job.complexity,
          diagramType: result.diagramType || result.type || "",
          renderedAt: this.now(),
          svg: addMarkdownMermaidComplexity(
            result.svg,
            Number.isFinite(result.complexity) ? result.complexity : job.complexity,
          ),
        };
        this.setCacheEntry({
          key: job.key,
          lastAccess: this.now(),
          result: cachedResult,
          source: job.source,
          state: "success",
        });
        job.result.resolve(cachedResult);
      })
      .catch(error => {
        const normalizedError = error instanceof Error ? error : new Error(String(error));
        this.setCacheEntry({
          error: normalizedError,
          key: job.key,
          lastAccess: this.now(),
          source: job.source,
          state: "failure",
        });
        job.result.reject(normalizedError);
      })
      .finally(() => {
        this.jobsByKey.delete(job.key);
        this.inFlightKey = null;
        this.scheduleQueueProcessing();
      });
  }

  async loadJobEnvironment(environment) {
    const key = markdownMermaidCacheEnvironment(environment);
    if (this.loadedEnvironments.has(key)) return;
    await this.loadEnvironment(environment);
    this.loadedEnvironments.add(key);
  }

  setCacheEntry(entry) {
    this.cache.delete(entry.key);
    this.cache.set(entry.key, entry);
    this.evictCacheIfNeeded();
  }

  evictCacheIfNeeded() {
    while (this.cache.size > this.maxCacheEntries) {
      const key = this.cache.keys().next().value;
      if (key == null) break;
      this.cache.delete(key);
    }
  }
}

let markdownMermaidSequence = 0;
let markdownMermaidRequestSequence = 0;

function markdownMermaidEnvironment(documentRef) {
  const rootStyle = documentRef.defaultView?.getComputedStyle?.(documentRef.documentElement);
  const read = name => rootStyle?.getPropertyValue(name).trim() || "";
  const fontSize = Number.parseFloat(read("--tsv-font-size-content"));
  return {
    fontFamily: read("--tsv-font-family") || "sans-serif",
    fontFamilyMono: read("--tsv-font-family-monospace") || "monospace",
    fontSize: fontSize > 0 ? fontSize : 14,
  };
}

function addMarkdownMermaidComplexity(svg, complexity) {
  const value = `data-mermaid-complexity="${complexity}"`;
  if (svg.includes('data-mermaid-complexity="')) {
    return svg.replace(/data-mermaid-complexity="[^"]*"/, value);
  }
  return svg.replace("<svg", `<svg ${value}`);
}

function renderMarkdownMermaidSvg(source, environment) {
  const pele = globalThis.pele;
  if (typeof pele?.render !== "function") {
    throw new Error("Diagram renderer unavailable");
  }
  const result = pele.render(source, {
    ...environment,
    autoDirection: false,
    images: false,
    links: false,
  });
  if (!result?.svg) throw new Error("Diagram renderer returned no SVG");
  const complexity = Number.isFinite(result.complexity)
    ? result.complexity
    : markdownMermaidComplexity(source);
  return {
    complexity,
    diagramType: result.type || "",
    svg: result.svg,
  };
}

const sharedMarkdownMermaidScheduler = new MarkdownMermaidScheduler({
  render: renderMarkdownMermaidSvg,
});

function markdownMermaidPlaceholderCopy(documentRef) {
  const language = normalizedLanguage(
    documentRef?.documentElement?.dataset?.language
      || documentRef?.documentElement?.lang,
  );
  return MARKDOWN_MERMAID_PLACEHOLDER_COPY[language];
}

function markdownMermaidAutoloadMode(documentRef, options = {}) {
  if (options.autoloadMode === "never" || options.autoloadMode === "only-simple") {
    return options.autoloadMode;
  }
  const configured = options.autoloadMode
    || documentRef?.querySelector?.("#chat-form")?.dataset?.mermaidAutoload
    || "simple";
  return configured === "never" ? "never" : "only-simple";
}

function removeMarkdownElement(parent, element) {
  if (!parent || !element) return;
  if (typeof element.remove === "function") {
    element.remove();
    return;
  }
  if (Array.isArray(parent.children)) {
    parent.children = parent.children.filter(child => child !== element);
  }
}

function setMarkdownMermaidState(block, state, {
  error = "",
  reason = "",
} = {}) {
  const classes = new Set(String(block.className || "").split(/\s+/).filter(Boolean));
  for (const candidate of MARKDOWN_MERMAID_STATES) {
    classes.delete(`md-mermaid-state-${candidate}`);
  }
  classes.add(`md-mermaid-state-${state}`);
  if (state === "success") classes.add("md-mermaid-has-rendered");
  else classes.delete("md-mermaid-has-rendered");
  block.className = [...classes].join(" ");
  block.dataset.mermaidState = state;
  if (state === "wait_for_user" && reason) {
    block.dataset.mermaidManualReason = reason;
  } else {
    delete block.dataset.mermaidManualReason;
  }
  if (error) block.setAttribute("data-mermaid-error", error);
  else block.removeAttribute?.("data-mermaid-error");
}

function markdownMermaidPlaceholderIcon(documentRef, state) {
  const symbol = state === "failure"
    ? "item_leave"
    : state === "wait_for_user"
      ? "stream_maximize"
      : "delay_high";
  const svg = markdownSvgElement(documentRef, "svg", {
    "aria-hidden": "true",
    focusable: "false",
    viewBox: "0 0 22 22",
  });
  svg.append(markdownSvgElement(documentRef, "use", {
    href: `/ts-icons.svg#${symbol}`,
  }));
  return svg;
}

function markdownMermaidPlaceholder(block, state, {
  error = "",
  onAction,
  reason = "",
} = {}) {
  const documentRef = block.ownerDocument;
  const copy = markdownMermaidPlaceholderCopy(documentRef);
  const shell = markdownElement(
    documentRef,
    "div",
    `md-mermaid-placeholder-shell is-${state}`,
  );
  const card = markdownElement(documentRef, "div", "md-mermaid-placeholder-card");
  const header = markdownElement(documentRef, "div", "md-mermaid-placeholder-header");
  const icon = markdownElement(documentRef, "span", "md-mermaid-placeholder-icon");
  icon.append(markdownMermaidPlaceholderIcon(documentRef, state));
  const texts = markdownElement(documentRef, "div", "md-mermaid-placeholder-texts");
  const titleText = state === "wait_for_user"
    ? copy.waitForUser
    : state === "wait_for_rendering"
      ? copy.waitForRendering
      : state === "rendering"
        ? copy.rendering
        : copy.failure;
  const subtitleText = state === "wait_for_user"
    ? reason === "complexity"
      ? copy.hintManualComplexity
      : copy.hintManualAutoDisabled
    : state === "wait_for_rendering"
      ? copy.hintQueue
      : state === "rendering"
        ? copy.hintRendering
        : error || copy.failure;
  const title = markdownElement(documentRef, "div", "md-mermaid-placeholder-title");
  appendMarkdownText(title, titleText);
  const subtitle = markdownElement(documentRef, "div", "md-mermaid-placeholder-subtitle");
  appendMarkdownText(subtitle, subtitleText);
  texts.append(title, subtitle);
  header.append(icon, texts);
  card.append(header);

  if (state === "wait_for_rendering" || state === "rendering") {
    const loader = markdownElement(
      documentRef,
      "div",
      "md-mermaid-placeholder-loader-row",
    );
    const loaderVisual = markdownElement(documentRef, "span", "md-mermaid-placeholder-loader");
    loader.append(loaderVisual);
    const skeleton = markdownElement(
      documentRef,
      "div",
      "md-mermaid-placeholder-skeleton",
    );
    skeleton.append(
      markdownElement(documentRef, "div", "md-mermaid-placeholder-skeleton-line long"),
      markdownElement(documentRef, "div", "md-mermaid-placeholder-skeleton-line short"),
    );
    card.append(loader, skeleton);
  }

  if (state === "wait_for_user" || state === "failure") {
    const row = markdownElement(
      documentRef,
      "div",
      "md-mermaid-placeholder-action-row",
    );
    const action = markdownElement(
      documentRef,
      "button",
      "md-mermaid-load-action",
    );
    action.type = "button";
    action.setAttribute(
      "data-force-retry",
      state === "failure" ? "true" : "false",
    );
    appendMarkdownText(
      action,
      state === "failure" ? copy.actionRetry : copy.actionLoad,
    );
    if (typeof action.addEventListener === "function") {
      action.addEventListener("click", event => {
        event.preventDefault?.();
        event.stopPropagation?.();
        onAction?.(state === "failure");
      });
    }
    row.append(action);
    card.append(row);
  }

  shell.append(card);
  return shell;
}

function markdownMermaidRenderControls(block) {
  const existing = Array.from(block.children || []).find(
    child => String(child.className || "").split(/\s+/).includes("md-mermaid-controls"),
  );
  if (existing) return existing;
  const controls = markdownElement(block.ownerDocument, "div", "md-mermaid-controls");
  const addControl = (action, controlLabel, symbol) => {
    const button = markdownElement(block.ownerDocument, "button", "md-mermaid-controls__btn");
    button.type = "button";
    setMarkdownAttributes(button, { "data-mermaid-action": action, "aria-label": controlLabel });
    const svg = markdownSvgElement(block.ownerDocument, "svg", {
      viewBox: "0 0 22 22",
      "aria-hidden": "true",
      focusable: "false",
    });
    const use = markdownSvgElement(block.ownerDocument, "use", {
      href: `/ts-icons.svg#${symbol}`,
    });
    svg.append(use);
    button.append(svg);
    controls.append(button);
  };
  for (const [action, controlLabel, symbol] of [
    ["zoom-in", "Zoom in", "add"],
    ["zoom-out", "Zoom out", "remove"],
  ]) {
    addControl(action, controlLabel, symbol);
  }
  const level = markdownElement(
    block.ownerDocument,
    "span",
    "md-mermaid-controls__level",
  );
  appendMarkdownText(level, "100%");
  controls.append(level);
  for (const [action, controlLabel, symbol] of [
    ["reset", "Reset zoom", "reset"],
    ["fullscreen", "Open fullscreen preview", "stream_maximize"],
  ]) {
    addControl(action, controlLabel, symbol);
  }
  return controls;
}

function applyMarkdownMermaidSuccess(block, result) {
  const meta = Array.from(block.children || []).find(
    child => String(child.className || "").split(/\s+/).includes("md-mermaid-meta-bar"),
  );
  const placeholder = Array.from(block.children || []).find(
    child => String(child.className || "").split(/\s+/).includes("md-mermaid-placeholder-shell"),
  );
  const controls = markdownMermaidRenderControls(block);
  removeMarkdownElement(block, placeholder);
  for (const child of [...(block.children || [])]) {
    if (child !== meta) removeMarkdownElement(block, child);
  }
  const template = block.ownerDocument.createElement("template");
  template.innerHTML = result.svg;
  if (template.content?.children?.length) {
    block.append(...template.content.children);
  }
  if (meta) block.append(meta);
  block.append(controls);
  setMarkdownMermaidState(block, "success");
  settleMarkdownMermaidSvg(block);
}

function prepareMarkdownMermaid(block, source, scheduler, options = {}) {
  const environment = markdownMermaidEnvironment(block.ownerDocument);
  const normalizedSource = String(source ?? "");
  let requestToken = "";
  const transition = (state, detail = {}) => {
    setMarkdownMermaidState(block, state, detail);
    if (state === "success") return;
    const controls = Array.from(block.children || []).find(
      child => String(child.className || "").split(/\s+/).includes("md-mermaid-controls"),
    );
    removeMarkdownElement(block, controls);
    const existing = Array.from(block.children || []).find(
      child => String(child.className || "").split(/\s+/).includes("md-mermaid-placeholder-shell"),
    );
    removeMarkdownElement(block, existing);
    block.append(markdownMermaidPlaceholder(block, state, {
      ...detail,
      onAction: forceRetry => requestRender("high", forceRetry),
    }));
  };
  const requestRender = (priority, force) => {
    if (!normalizedSource.trim()) {
      transition("failure", {
        error: markdownMermaidPlaceholderCopy(block.ownerDocument).empty,
      });
      return;
    }
    const token = `mermaid-request-${++markdownMermaidRequestSequence}`;
    requestToken = token;
    block.dataset.mermaidRequestToken = token;
    const request = scheduler.queueRender(normalizedSource, {
      environment,
      force,
      priority,
    });
    block.dataset.mermaidRequestKey = request.key;
    if (request.initialState !== "success" && request.initialState !== "failure") {
      transition("wait_for_rendering");
      request.started.then(() => {
        if (block.isConnected === false || requestToken !== token) return;
        transition("rendering");
      });
    }
    request.result.then(result => {
      if (block.isConnected === false || requestToken !== token) return;
      applyMarkdownMermaidSuccess(block, result);
    }).catch(error => {
      if (block.isConnected === false || requestToken !== token) return;
      transition("failure", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  };

  const cached = scheduler.getCached(normalizedSource, environment);
  if (cached?.state === "success" && cached.result) {
    applyMarkdownMermaidSuccess(block, cached.result);
    return;
  }
  if (cached?.state === "failure" && cached.error) {
    transition("failure", { error: cached.error.message });
    return;
  }
  const mode = markdownMermaidAutoloadMode(block.ownerDocument, options);
  if (!scheduler.shouldAutoQueue(mode, normalizedSource)) {
    transition("wait_for_user", {
      reason: mode === "never" ? "auto_disabled" : "complexity",
    });
    return;
  }
  requestRender("normal", false);
}

export function createMarkdownMermaid(parent, source, options = {}) {
  const label = normalizedLanguage(
    parent.ownerDocument.documentElement?.dataset?.language,
  ) === "zh" ? "图表" : "Diagram";
  const block = markdownElement(
    parent.ownerDocument,
    "div",
    "md-offline-mermaid-preview md-mermaid-state-wait_for_rendering",
  );
  setMarkdownAttributes(block, {
    "data-mermaid-source": source,
    "data-mermaid-type-label": label,
    "data-mermaid-state": "wait_for_rendering",
  });
  const meta = markdownElement(parent.ownerDocument, "div", "md-mermaid-meta-bar");
  appendMarkdownText(meta, label);
  block.append(meta);
  parent.append(block);
  prepareMarkdownMermaid(
    block,
    source,
    options.mermaidScheduler || sharedMarkdownMermaidScheduler,
    options,
  );
  return block;
}

function createMarkdownFence(parent, lines, start, marker, info, state, options) {
  const closing = new RegExp(`^\\s{0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`);
  const body = [];
  let index = start + 1;
  while (index < lines.length && !closing.test(lines[index])) {
    body.push(lines[index]);
    index += 1;
  }
  const language = String(info ?? "").trim().split(/\s+/)[0].replace(/[^\w+-]/g, "");
  const source = body.join("\n");
  if (language.toLowerCase() === "mermaid") createMarkdownMermaid(parent, source, options);
  else createMarkdownCodeBlock(parent, source, language);
  return Math.min(index + 1, lines.length);
}

function createMarkdownMathBlock(parent, lines, start) {
  const body = [];
  let index = start + 1;
  while (index < lines.length && !/^\s*\$\$\s*$/.test(lines[index])) {
    body.push(lines[index]);
    index += 1;
  }
  appendMarkdownMath(parent, body.join("\n"), { displayMode: true });
  return Math.min(index + 1, lines.length);
}

function appendMarkdownTaskCheckbox(parent, checked) {
  const checkbox = markdownElement(parent.ownerDocument, "div", "ts-checkbox inline");
  checkbox.setAttribute("data-checked", checked ? "true" : "false");
  const inner = markdownElement(parent.ownerDocument, "div", "ts-checkbox-inner");
  const background = markdownElement(
    parent.ownerDocument,
    "div",
    checked ? "ts-checkbox-background checked" : "ts-checkbox-background",
  );
  const svg = markdownSvgElement(
    parent.ownerDocument,
    "svg",
    {
      viewBox: "0 0 16 16",
      style: "fill-rule:evenodd;clip-rule:evenodd;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:1.5;",
    },
    "ts-checkbox-checkmark",
  );
  const path = markdownSvgElement(
    parent.ownerDocument,
    "path",
    {
      d: "M4.989,6.839L8.075,10.182L13.193,3.376",
      style: "fill:none;stroke:var(--tsv-icon-base);stroke-width:2.18px;",
    },
    "ts-checkbox-checkmark-path",
  );
  svg.append(path);
  background.append(svg);
  inner.append(background);
  checkbox.append(inner);
  parent.append(checkbox);
}

function createMarkdownList(parent, lines, start, state, options, depth = 0) {
  const first = matchMarkdownList(lines[start]);
  const list = markdownElement(parent.ownerDocument, first.ordered ? "ol" : "ul");
  const unorderedStyles = ["disc", "circle", "square"];
  const orderedStyles = ["decimal", "lower-alpha", "lower-roman"];
  const markerStyle = first.ordered
    ? orderedStyles[depth % orderedStyles.length]
    : unorderedStyles[depth % unorderedStyles.length];
  list.setAttribute(
    "style",
    first.ordered
      ? `list-style-type:${markerStyle};padding-inline-start:calc(1ch + 1.5ch)`
      : `list-style-type:${markerStyle}`,
  );
  const baseIndent = first.indent;
  const ordered = first.ordered;
  let index = start;

  while (index < lines.length) {
    const current = matchMarkdownList(lines[index]);
    if (!current || current.indent !== baseIndent || current.ordered !== ordered) break;

    const item = markdownElement(parent.ownerDocument, "li");
    let content = current.content;
    const task = content.match(/^\[([ xX])\]\s+(.*)$/);
    if (task) {
      appendMarkdownTaskCheckbox(item, task[1].toLowerCase() === "x");
      content = task[2];
    }
    const contentNode = markdownElement(parent.ownerDocument, "p");
    appendMarkdownInline(contentNode, content, options, state);
    item.append(contentNode);
    index += 1;

    while (index < lines.length) {
      if (!lines[index].trim()) break;
      const nested = matchMarkdownList(lines[index]);
      if (!nested || nested.indent <= baseIndent) break;
      const child = createMarkdownList(item, lines, index, state, options, depth + 1);
      item.append(child.element);
      index = child.index;
    }
    list.append(item);
  }
  return { element: list, index };
}

function renderMarkdownBlocks(parent, lines, state, options, depth = 0) {
  if (depth > 12) {
    appendMarkdownText(parent, lines.join("\n"));
    return;
  }

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      const blankStart = index;
      while (index < lines.length && !lines[index].trim()) index += 1;
      const hasContentBefore = blankStart > 0 && Boolean(lines[blankStart - 1].trim());
      const hasContentAfter = lines.slice(index).some(candidate => candidate.trim());
      if (options.preserveEmptyParagraphs && hasContentBefore && hasContentAfter) {
        const blankCount = index - blankStart;
        for (let blankIndex = 0; blankIndex < blankCount; blankIndex += 1) {
          const paragraph = markdownElement(
            parent.ownerDocument,
            "p",
            "ts-chat-markdown-paragraph ts-chat-markdown-empty-paragraph",
          );
          paragraph.append(markdownElement(parent.ownerDocument, "br"));
          parent.append(paragraph);
        }
      }
      continue;
    }
    if (isMarkdownDefinition(line)) {
      index += 1;
      continue;
    }

    const fenced = line.match(/^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/);
    if (fenced) {
      index = createMarkdownFence(parent, lines, index, fenced[1], fenced[2], state, options);
      continue;
    }

    if (/^\s*\$\$\s*$/.test(line)) {
      index = createMarkdownMathBlock(parent, lines, index);
      continue;
    }

    const align = line.match(/^\s{0,3}:::(left|center|right|justify)\s*$/i);
    if (align) {
      const kind = align[1].toLowerCase();
      const inner = [];
      index += 1;
      while (index < lines.length && !/^\s{0,3}:::\s*$/.test(lines[index])) {
        inner.push(lines[index]);
        index += 1;
      }
      const block = markdownElement(
        parent.ownerDocument,
        kind === "center" ? "center" : "div",
        kind === "right" ? "md-align-block md-align-right" : "md-align-block",
      );
      if (kind === "left") block.setAttribute("style", "text-align: left");
      if (kind === "justify") block.setAttribute("style", "text-align: justify");
      renderMarkdownBlocks(block, inner, state, options, depth + 1);
      parent.append(block);
      index += 1;
      continue;
    }

    const details = line.match(/^\s{0,3}:::details(?:\s+(.*?))?\s*$/i);
    if (details) {
      const inner = [];
      index += 1;
      while (index < lines.length && !/^\s{0,3}:::\s*$/.test(lines[index])) {
        inner.push(lines[index]);
        index += 1;
      }
      const block = markdownElement(parent.ownerDocument, "details", "md-details-preview");
      const summary = markdownElement(parent.ownerDocument, "summary");
      appendMarkdownText(summary, details[1] || "Details");
      block.append(summary);
      const content = markdownElement(parent.ownerDocument, "div", "md-details-content");
      renderMarkdownBlocks(content, inner, state, options, depth + 1);
      block.append(content);
      parent.append(block);
      index += 1;
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      const node = markdownElement(parent.ownerDocument, `h${level}`, `ts-chat-markdown-heading is-${level}`);
      appendMarkdownInline(node, heading[2], options, state);
      parent.append(node);
      index += 1;
      continue;
    }

    if (index + 1 < lines.length) {
      const setext = lines[index + 1].match(/^\s{0,3}(=+|-+)\s*$/);
      if (setext && line.trim() && !matchMarkdownList(line)) {
        const level = setext[1].startsWith("=") ? 1 : 2;
        const node = markdownElement(parent.ownerDocument, `h${level}`, `ts-chat-markdown-heading is-${level}`);
        appendMarkdownInline(node, line.trim(), options, state);
        parent.append(node);
        index += 2;
        continue;
      }
    }

    if (/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
      parent.append(markdownElement(parent.ownerDocument, "hr", "ts-chat-markdown-thematic-break"));
      index += 1;
      continue;
    }

    if (index + 1 < lines.length && markdownTableSeparator(lines[index + 1]).length) {
      const alignments = markdownTableSeparator(lines[index + 1]);
      const table = markdownElement(parent.ownerDocument, "table", "md-table");
      const firstRow = markdownElement(parent.ownerDocument, "tr");
      for (const [cellIndex, cellText] of splitMarkdownTableRow(line).entries()) {
        const cell = markdownElement(parent.ownerDocument, "td");
        if (alignments[cellIndex]) {
          cell.setAttribute("style", `text-align:${alignments[cellIndex]}`);
        }
        appendMarkdownInline(cell, cellText, options, state);
        firstRow.append(cell);
      }
      table.append(firstRow);
      index += 2;
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
        const row = markdownElement(parent.ownerDocument, "tr");
        for (const [cellIndex, cellText] of splitMarkdownTableRow(lines[index]).entries()) {
          const cell = markdownElement(parent.ownerDocument, "td");
          if (alignments[cellIndex]) {
            cell.setAttribute("style", `text-align:${alignments[cellIndex]}`);
          }
          appendMarkdownInline(cell, cellText, options, state);
          row.append(cell);
        }
        table.append(row);
        index += 1;
      }
      parent.append(table);
      continue;
    }

    if (/^\s{0,3}>/.test(line)) {
      const quoted = [];
      while (index < lines.length && /^\s{0,3}>/.test(lines[index])) {
        quoted.push(lines[index].replace(/^\s{0,3}>\s?/, ""));
        index += 1;
      }
      const callout = quoted[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);
      if (callout) {
        const kind = callout[1].toLowerCase();
        const box = markdownElement(
          parent.ownerDocument,
          "blockquote",
          `md-callout md-callout-${kind}`,
        );
        box.setAttribute("data-callout", kind);
        const label = markdownElement(parent.ownerDocument, "div", "md-callout-title");
        const title = kind.charAt(0).toUpperCase() + kind.slice(1);
        appendMarkdownText(label, title);
        box.append(label);
        renderMarkdownBlocks(box, quoted.slice(1), state, options, depth + 1);
        parent.append(box);
      } else {
        const quote = markdownElement(parent.ownerDocument, "blockquote", "ts-chat-markdown-blockquote");
        renderMarkdownBlocks(quote, quoted, state, options, depth + 1);
        parent.append(quote);
      }
      continue;
    }

    const list = matchMarkdownList(line);
    if (list) {
      const rendered = createMarkdownList(parent, lines, index, state, options);
      parent.append(rendered.element);
      index = rendered.index;
      continue;
    }

    if (/^ {4}/.test(line)) {
      const body = [];
      while (index < lines.length && (/^ {4}/.test(lines[index]) || !lines[index].trim())) {
        body.push(lines[index].replace(/^ {4}/, ""));
        index += 1;
      }
      if (options.offlinePreview) {
        for (const source of body) {
          const paragraph = markdownElement(
            parent.ownerDocument,
            "p",
            "ts-chat-markdown-paragraph",
          );
          appendMarkdownInline(paragraph, source, options, state);
          parent.append(paragraph);
        }
        continue;
      }
      const pre = markdownElement(parent.ownerDocument, "pre", "ts-chat-markdown-code-block");
      const code = markdownElement(parent.ownerDocument, "code");
      appendMarkdownText(code, body.join("\n").replace(/\n+$/, ""));
      pre.append(code);
      parent.append(pre);
      continue;
    }

    const paragraph = markdownElement(parent.ownerDocument, "p", "ts-chat-markdown-paragraph");
    appendMarkdownInline(paragraph, line, options, state);
    parent.append(paragraph);
    index += 1;
  }
}

function appendMarkdownFootnotes(parent, state, options) {
  const order = state.footnoteOrder.length
    ? state.footnoteOrder
    : state.footnoteDefinitionOrder;
  if (!order.length) return;
  const section = markdownElement(parent.ownerDocument, "section", "md-footnotes");
  const list = markdownElement(parent.ownerDocument, "ol");
  for (const id of order) {
    const definition = state.footnotes.get(id);
    if (definition == null) continue;
    const item = markdownElement(parent.ownerDocument, "li");
    appendMarkdownInline(item, definition, { ...options, links: true }, state);
    list.append(item);
  }
  section.append(list);
  parent.append(section);
}

function disposeMarkdownImagePreviews(root) {
  const pending = [...(root.children || [])];
  while (pending.length) {
    const node = pending.pop();
    if (node?.markdownImageDispose) node.markdownImageDispose();
    if (node?.children?.length) pending.push(...node.children);
  }
}

function renderParsedTextMarkdown(target, value, options = {}) {
  const node = typeof target === "string" ? globalThis.document?.querySelector(target) : target;
  if (!node?.ownerDocument) {
    throw new TypeError("renderMarkdownHelpMarkdown target must be an Element or selector");
  }
  const lines = normalizeMarkdownLines(value);
  const state = {
    footnoteDefinitionOrder: [],
    footnoteNumber: new Map(),
    footnoteOrder: [],
    footnotes: new Map(),
    references: new Map(),
  };
  collectMarkdownReferences(lines, state);
  disposeMarkdownImagePreviews(node);
  node.replaceChildren();
  const content = markdownElement(
    node.ownerDocument,
    "span",
    "ts-chat-message-content ts-parsed-text-content offline-preview md-dark",
  );
  node.append(content);
  renderMarkdownBlocks(content, lines, state, {
    ...options,
    language: normalizedLanguage(options.language || node.ownerDocument.documentElement?.dataset?.language),
    links: options.links !== false,
    linkTarget: options.linkTarget || "_blank",
    offlinePreview: options.offlinePreview !== false,
    preserveEmptyParagraphs: options.preserveEmptyParagraphs !== false,
  });
  appendMarkdownFootnotes(content, state, {
    ...options,
    language: normalizedLanguage(options.language || node.ownerDocument.documentElement?.dataset?.language),
    links: options.links !== false,
    linkTarget: options.linkTarget || "_blank",
  });
  if (typeof node.addEventListener === "function") {
    mountParsedTextInteractions(node, options);
  }
  return node;
}

export function renderParsedText(target, value, options = {}) {
  const node = typeof target === "string" ? globalThis.document?.querySelector(target) : target;
  if (!node?.ownerDocument) {
    throw new TypeError("renderParsedText target must be an Element or selector");
  }
  if (typeof node.classList?.add === "function") {
    node.classList.add("ts-parsed-text-host", "ts-chat-markdown-help");
  } else {
    const classes = new Set(String(node.className || "").split(/\s+/).filter(Boolean));
    classes.add("ts-parsed-text-host");
    classes.add("ts-chat-markdown-help");
    node.className = [...classes].join(" ");
  }
  return renderParsedTextMarkdown(node, value, options);
}

export function renderMarkdownHelpMarkdown(target, value, options = {}) {
  return renderParsedTextMarkdown(target, value, options);
}

export const MARKDOWN_HELP_SYNTAX_IDS = SYNTAX_IDS;

export function markdownHelpCopy(language) {
  return COPY[normalizedLanguage(language)];
}

export function markdownHelpSyntax(language, syntaxId) {
  return markdownHelpCopy(language).entries.find(entry => entry.id === syntaxId)?.syntax || "";
}

export function normalizeIgnoredUsers(value, {
  fallbackName = "<Unknown>",
} = {}) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 128).map((item, sourceIndex) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const matrixId = firstText(item.matrixId, item.userId, item.id, item.name, item.nickname);
    const displayName = firstText(item.displayName, item.displayname, item.name, item.nickname) || fallbackName;
    const server = firstText(item.server, item.address, item.host, matrixHost(matrixId));
    if (!matrixId && !item.name && !item.nickname && !item.displayname && !item.displayName) return null;
    return { id: item.id || matrixId || 'ignored-' + sourceIndex, matrixId, displayName, server, sourceIndex };
  }).filter(Boolean);
}

export function renderMarkdownHelpPage(root, language, renderMarkdown = renderMarkdownHelpMarkdown) {
  const pack = markdownHelpCopy(language);
  const documentRef = root.ownerDocument;
  root.replaceChildren();
  root.dataset.markdownHelpLanguage = normalizedLanguage(language);

  const page = makeElement(documentRef, "div", "ts-chat-markdown-help tsv-view");
  const body = makeElement(documentRef, "div", "tsv-body tsv-view tsv-scroll-area tsv-clearance");
  page.setAttribute("aria-label", pack.title);

  const container = makeElement(documentRef, "div", "tsv-readability ts-widget-container");
  const intro = buildWidget(documentRef, pack.introTitle);
  const introBody = makeElement(documentRef, "div", "parsed-text-render settings-markdown-help-intro");
  renderMarkdown(introBody, pack.introBody, { language: normalizedLanguage(language), links: true });
  intro.content.append(introBody);

  const reference = buildWidget(documentRef, pack.syntaxTitle);
  const grid = makeElement(documentRef, "div", "ts-chat-markdown-help-grid");
  for (const entry of pack.entries) {
    const card = makeElement(documentRef, "article", "ts-chat-markdown-help-card");
    card.dataset.syntaxId = entry.id;
    card.append(makeElement(documentRef, "h4", "ts-chat-markdown-help-card-title ts-font-large ts-font-semibold", entry.name));
    if (entry.notes) card.append(makeElement(documentRef, "p", "ts-card-subtitle ts-chat-markdown-help-notes", entry.notes));

    const columns = makeElement(documentRef, "div", "ts-chat-markdown-help-columns");
    const syntaxColumn = makeElement(documentRef, "div", "ts-chat-markdown-help-column");
    const syntaxLabel = makeElement(documentRef, "div", "ts-chat-markdown-help-label ts-style-caption ts-font-semibold ts-font-monospace", pack.syntaxLabel);
    const copyButton = makeElement(documentRef, "button", "tsv-button ts-chat-markdown-help-copy-button");
    copyButton.type = "button";
    copyButton.dataset.markdownCopyId = entry.id;
    copyButton.title = pack.copySyntax;
    copyButton.setAttribute("aria-label", pack.copySyntax);
    copyButton.innerHTML = ICONS.copy;
    syntaxLabel.append(copyButton);
    const wrapper = makeElement(documentRef, "div", "ts-chat-markdown-help-syntax-wrapper");
    const pre = makeElement(documentRef, "pre", "ts-chat-markdown-help-syntax ts-font-small");
    pre.append(makeElement(documentRef, "code", "", entry.syntax));
    wrapper.append(pre);
    syntaxColumn.append(syntaxLabel, wrapper);

    const exampleColumn = makeElement(documentRef, "div", "ts-chat-markdown-help-column");
    exampleColumn.append(makeElement(documentRef, "div", "ts-chat-markdown-help-label ts-style-caption ts-font-semibold ts-font-monospace", pack.exampleLabel));
    const example = makeElement(documentRef, "div", "ts-chat-markdown-help-example");
    renderMarkdown(example, entry.example, { language: normalizedLanguage(language), links: true });
    exampleColumn.append(example);
    columns.append(syntaxColumn, exampleColumn);
    card.append(columns);
    grid.append(card);
  }
  reference.content.append(grid);
  container.append(intro.wrapper, reference.wrapper);
  body.append(container);
  page.append(body);
  root.append(page);
  return page;
}
