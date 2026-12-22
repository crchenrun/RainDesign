const designGuide = (()=>{
  const examplesWithDemos=[
    ['031','agent-loaders','动效','设计 AI 助手的状态反馈','用不同的加载动画区分思考、执行、等待、完成和出错。'],
    ['033','crowded-layouts','布局','整理信息密集的页面','给设置页、任务卡和详情面板重新安排分组与层级。'],
    ['','gestures','交互','让底部抽屉跟随手势','结合拖动距离和松手速度，决定抽屉回弹还是关闭。'],
    ['022','empty-states','组件','设计列表空状态','区分首次使用和筛选无结果，给出合适的下一步。'],
    ['010','liquid-glass','视觉效果','让玻璃面板看起来有厚度','观察背景折射和边缘高光怎样改变透明材质。'],
    ['030','streaming-text','动效','让 AI 回复逐段显示','比较五种流式文字效果，观察生成时的阅读节奏。'],
    ['','break-ui','评审','用极端内容测试界面','把超长人名、大数字和空数据放进同一张卡片检查布局。'],
    ['020','choice-controls','组件','为设置项选择开关或单选框','根据是否立即生效、能选几项和可用空间挑选控件。'],
    ['005','drag-ripple','交互','拖动排序时让相邻项让位','拖动一张卡片，观察其他卡片何时移动、在哪里落位。'],
    ['024','image-loading','动效','衔接生图等待动画和最终画面','把点阵占位和图片揭示衔接起来，减少完成时的突变。'],
    ['029','text-overflow','字体','处理窄屏上的长标题','对比换行、截断等处理方式，检查窄屏下的可读性。'],
    ['','choreograph','动效','安排多个元素的动效顺序','把展开过程拆成旧内容退场、容器变化和新内容进场。'],
    ['026','overlay-avoidance','交互','避免提示气泡超出窗口','检查触发点周围的空间，调整浮层位置或展开方向。'],
    ['018','holo-card','视觉效果','让镭射卡片跟随指针转动','把卡片倾斜、翻面和表面反光关联起来。'],
    ['017','loading-states','组件','选择骨架屏或进度条','按等待时间和进度是否可知，选择合适的反馈。'],
    ['007','type-switches','字体','对齐中英文和数字','检查正文里汉字、英文和数字的字体、间距与行高。'],
    ['025','hover-timing','交互','减少悬停误触','调整悬停进入、移出和相邻菜单切换的等待时间。'],
    ['','prototype','组件','并排验证一个组件的不同方案','为同一需求做可切换的原型，比较布局和操作路径。'],
    ['027','elastic-entrances','动效','让弹出的元素自然停下','对比入场节奏与回弹幅度，避免过度晃动。'],
    ['021','ring-cards','视觉效果','用景深突出环形卡片的焦点','让前后卡片的清晰度和流动背景随位置变化。'],
    ['009','overlays','组件','按任务选择浮层','比较气泡、抽屉和对话框，判断用户是否需要停下来操作。'],
    ['028','layout-shift','布局','避免图片加载时按钮跳动','找出异步内容挤动已有界面的位置，提前保留空间。'],
    ['','animation-performance','动效','定位动画卡顿的原因','找出掉帧的交互，检查动画期间的布局与绘制开销。'],
    ['032','scrollbars','组件','用滚动条提示剩余内容','检查滚动区域、滑块可见性及滚动条占用的空间。'],
    ['019','scroll-cards','交互','设计滚动切换卡片的交互','对比五种滚动驱动的卡片交互，选择合适的阅读顺序。'],
    ['003','ascii-dither','视觉效果','用字符和像素重新表现图像','调节字符密度和抖色效果，观察图像明暗与轮廓。'],
    ['016','toast-or-notification','组件','选择轻提示或通知','保存成功可以短暂提示，任务失败要让用户能回看原因。'],
    ['011','easing-curves','动效','为弹出和收起选择缓动曲线','比较不同加减速方式，观察界面响应和停止的时机。'],
    ['','mobile-native','交互','修正手机网页的触控细节','检查触摸后的悬停残留、输入框缩放和安全区域。'],
    ['008','wiki-layout','布局','调整手机端知识库目录','在桌面和窄屏之间重新安排侧栏、正文与页内导航。'],
    ['015','ui-continuity','动效','页面切换时保留视觉线索','让用户能跟踪同一元素在切换前后的位置变化。'],
    ['002','cascade-menu','交互','斜向移动时，别让子菜单消失','检查指针移向下一级菜单时的安全区域和关闭延时。'],
    ['012','message-bubbles','组件','让消息气泡出现得更自然','把消息的材质、轮廓和出现动效放在一起调整。'],
    ['023','mobile-web','交互','手机浏览器里的页面适配','检查移动端网页的显示范围和触控体验。'],
    ['014','card-delete','动效','设计列表删除后的补位动画','对比四种离场效果，保持剩余卡片的位置变化可追踪。'],
    ['004','continuous-corners','视觉效果','统一嵌套卡片的圆角','核对内外圆角和间距，让转角处的轮廓自然衔接。'],
    ['001','skeuomorphic-buttons','组件','给按钮明确的按压反馈','用阴影与位移区分静止、按下和释放。'],
    ['006','book-cards','交互','悬停卡片时预览下一层内容','用翻书式展开呈现封面和内页的关系。'],
    ['013','shockwave-glow','视觉效果','让光环从操作位置向外扩散','用波纹的扩张与衰减表现一次触发。']
  ].map(([issue,slug,category,title,note])=>{
    const repo=issue?'kubai087/vibedesign-skills':'emilkowalski/skills';
    const author=issue?'Kubai':'Emil Kowalski';
    const name=issue?'kubai-'+slug:slug;
    const demo=issue?'https://vibedesign.tips/zh/'+issue+'-'+slug+'/':'https://aiforui.dev/skills/'+slug;
    return {name,category,title,note,repo,author,demo,issue,
      source:'https://github.com/'+repo+'/blob/main/skills/'+name+'/SKILL.md',
      type:'GitHub · '+author,href:'/skills#'+name,keywords:[name,category,repo,issue,'Skill 技能'].join(' ')};
  });
  const directory=[
    ["frontend-design","审美","Anthropic","anthropics/skills/blob/main/skills/frontend-design","确定页面的视觉方向","先定页面风格，再用字体、配色和留白拉开层次。"],
    ["better-typography","字体","Jakub Krehel","jakubkrehel/skills/blob/main/skills/better-typography","梳理正文排版","用真实段落检查断行、引号和数字，让标题与正文读起来更顺。"],
    ["theme-factory","配色","Anthropic","anthropics/skills/blob/main/skills/theme-factory","统一讲义、演示稿和网页的风格","为同一场活动选一套字体和配色，让不同材料看起来像一组。"],
    ["responsive-design","布局","Seth Hobson","wshobson/agents/blob/main/plugins/ui-design/skills/responsive-design","让页面适应不同宽度","调整窗口宽度，检查何时改为单列、何时收起次要操作。"],
    ["animate","动效","Emil Kowalski","emilkowalski/skills/blob/main/skills/animate","判断哪些变化需要动效","先确定要提醒用户注意什么，再选过渡方式和时长。"],
    ["algorithmic-art","视觉效果","Anthropic","anthropics/skills/blob/main/skills/algorithmic-art","用代码生成图形纹理","把线条密度、颜色和随机种子做成可调参数，比较不同版本。"],
    ["accessibility-compliance","无障碍","Seth Hobson","wshobson/agents/blob/main/plugins/ui-design/skills/accessibility-compliance","检查无障碍交互","从键盘操作、焦点顺序和辅助技术三个角度走一遍核心流程。"],
    ["ui-ux-pro-max","审美","Next Level Builder","nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max","为产品选择视觉方案","按产品类型比较风格、字体和配色，把选择理由写进设计说明。"],
    ["kubai-icons","视觉效果","Kubai","kubai087/kubai-icons/blob/master","为图标设计悬停反馈","让同组图标遵循一致的线条规则，用小幅动作提示操作含义。"],
    ["web-design-guidelines","评审","Vercel Labs","vercel-labs/agent-skills/blob/main/skills/web-design-guidelines","按界面规范复查页面","逐项检查界面代码，记录不符合规范的位置和修改建议。"],
    ["web-typography","字体","wondelai","wondelai/skills/blob/main/web-typography","为网页选择字体组合","对比不同字号下的标题与正文，检验字形、行宽和阅读节奏。"],
    ["better-colors","配色","Jakub Krehel","jakubkrehel/skills/blob/main/skills/better-colors","建立配色变量","把品牌色扩展成有明确用途的色值，检查文字和底色的对比度。"],
    ["interaction-design","动效","Seth Hobson","wshobson/agents/blob/main/plugins/ui-design/skills/interaction-design","补齐操作反馈","把按下、等待、完成和出错串起来，检查每次状态变化是否可见。"],
    ["better-layout","布局","Jakub Krehel","jakubkrehel/skills/blob/main/skills/better-layout","修正布局的分组与对齐","拖窄窗口，检查相关字段是否仍靠近，操作按钮是否留在对应内容旁。"],
    ["anatomy","视觉效果","Ryan","wheresryan22/anatomy/blob/main","把技术概念画成结构图","拆出主体、内部部件与连接关系，用等距视角组织 SVG 示意图。"],
    ["fixing-accessibility","无障碍","Julien Thibeaut","ibelick/skills/blob/main/skills/fixing-accessibility","修复键盘与读屏障碍","检查按钮命名、表单标签和弹窗焦点，给出可复测的修复点。"],
    ["design-taste-frontend","审美","Leon Lin","Leonxlnx/taste-skill/blob/main/skills/taste-skill","减少页面的模板感","找出重复的卡片结构和空泛文案，围绕实际内容重新安排视觉重点。"],
    ["interface-review","评审","Jakub Krehel","jakubkrehel/skills/blob/main/skills/interface-review","对比改版前后的界面","对照改动前后的代码和页面，找出间距、交互和响应式布局的变化。"],
    ["make-font","字体","Arlan Marat","arla6ka/design.how/blob/main/skills/make-font","用参考字形定制字体","用少量参考字形明确笔画、字面与风格，再看新字形能否保持一致。"],
    ["color-palette","配色","Jeremy Dawes","jezweb/claude-skills/blob/main/plugins/design-assets/skills/color-palette","从一个品牌色扩展色板","为主操作、背景和文本配色，同时比较浅色和深色下的可读性。"],
    ["visual-design-foundations","布局","Seth Hobson","wshobson/agents/blob/main/plugins/ui-design/skills/visual-design-foundations","建立基础视觉规范","把字号、空间、颜色和图标规则放到一张页面里检验。"],
    ["apple-design","动效","Emil Kowalski","emilkowalski/skills/blob/main/skills/apple-design","设计有惯性的转场","观察手指离开后界面如何减速、停下或返回，避免生硬的起落。"],
    ["canvas-design","视觉效果","Anthropic","anthropics/skills/blob/main/skills/canvas-design","制作一张主题海报","先明确画面的核心概念，再安排形状、文字和留白，输出平面作品。"],
    ["wcag-audit-patterns","无障碍","Seth Hobson","wshobson/agents/blob/main/plugins/accessibility-compliance/skills/wcag-audit-patterns","制定无障碍验收清单","把自动检查和真人走查分开，记录问题位置、影响和复测方式。"],
    ["impeccable","审美","Paul Bakaus","pbakaus/impeccable/blob/main/.claude/skills/impeccable","精修页面初稿","先评价设计方向，再有选择地调整排版、色彩与动效。"],
    ["improve-ui","评审","Julien Thibeaut","ibelick/skills/blob/main/skills/improve-ui","改进现有产品界面","保留现有产品风格，按用户任务列出具体问题和修改顺序。"],
    ["typography-audit","字体","Matthew Blode","mblode/agent-skills/blob/main/skills/typography-audit","检查页面的字体系统","找出字体加载、字号层级、行长和标点处理中的不一致。"],
    ["color-expert","配色","David Aerne","meodai/skill.color-expert/blob/main","解释颜色偏差","辨别色彩空间与颜色表示方式的差异，排查同一色值显示不一致的原因。"],
    ["antislop-layoutmobile","布局","Miqdad Badjuber","miqdadbadjuber/anti-slop/blob/main/skills/antislop-layoutmobile","检查手机栅格和触控区域","用窄屏和较长文案验证卡片换行、内容溢出与按钮热区。"],
    ["vercel-react-view-transitions","动效","Vercel Labs","vercel-labs/agent-skills/blob/main/skills/react-view-transitions","为 React 页面添加转场","用前后视图的共同元素提示位置变化，检查返回时的方向感。"],
    ["shader-dev","视觉效果","MiniMax","MiniMax-AI/skills/blob/main/skills/shader-dev","用着色器做视觉实验","从简单材质开始，逐步引入粒子、流体或光照变化。"],
    ["accessibility","无障碍","Addy Osmani","addyosmani/web-quality-skills/blob/main/skills/accessibility","检查网页的无障碍问题","从具体页面找出对比度、语义和键盘问题，逐条复查修复结果。"],
    ["emil-design-eng","审美","Emil Kowalski","emilkowalski/skills/blob/main/skills/emil-design-eng","打磨控件与动效细节","从一个按钮或浮层入手，检查触发、反馈、打断和结束的手感。"],
    ["audit-ai-design-slop","评审","Meng To","MengTo/Skills/blob/main/agent-skills/ui/audit-ai-design-slop","识别常见 AI 设计问题","找出没有信息作用的装饰、重复分区和空泛标题，并给出删改理由。"],
    ["kinetic-typography","字体","Arlan Marat","arla6ka/design.how/blob/main/vault/kinetic-typography/skill","制作动态标题","把大字拆成可独立运动的图块，比较重组过程中的字形辨识度。"],
    ["algorithmic-color-palette","配色","Dembrandt","dembrandt/dembrandt-skills/blob/main/skills/algorithmic-color-palette","生成界面中性色阶","根据主色推导中性色与功能色，在表格和表单中检查层级。"],
    ["alignment","布局","Raphael Salaja","raphaelsalaja/skills/blob/main/skills/alignment","校准细小的错位","对照文本基线、图标中心和组件边缘，定位看似对齐却不平衡的位置。"],
    ["add-shader-cursor-trail","视觉效果","Meng To","MengTo/Skills/blob/main/agent-skills/web-design/add-shader-cursor-trail","制作跟随指针的光点","在首屏试验光点轨迹，检查标题和主操作是否仍然清晰。"],
    ["accessibility-lead","无障碍","Community Access","Community-Access/accessibility-agents/blob/main/skills/accessibility-lead","规划无障碍评审","在开发前按界面类型列出检查项，为设计、开发与测试划分任务。"],
    ["hallmark","审美","Hassan El Mghari","Nutlope/hallmark/blob/main/skills/hallmark","为页面建立鲜明风格","从产品定位提取一条视觉主线，减少跟内容无关的固定套路。"],
    ["web-quality-audit","评审","Addy Osmani","addyosmani/web-quality-skills/blob/main/skills/web-quality-audit","评估网页整体质量","从加载体验、无障碍和可发现性等方面排查问题，给出优先级。"],
    ["modular-scale-typography","字体","Dembrandt","dembrandt/dembrandt-skills/blob/main/skills/modular-scale-typography","用比例建立字号阶梯","从正文基准字号推导各级标题，再用真实内容检查层级。"],
    ["tailwind-theme-builder","配色","Jeremy Dawes","jezweb/claude-skills/blob/main/plugins/frontend/skills/tailwind-theme-builder","配置 Tailwind 主题","把品牌配色映射到组件语义变量，核对暗色下的边框与文本。"],
    ["agency-grid-layout-minimal","布局","Meng To","MengTo/Skills/blob/main/agent-skills/web-design/agency-grid-layout-minimal","设计编辑式网格","用列宽、留白和少量大标题组织作品集或工作室介绍页。"],
    ["gsap-scrolltrigger","动效","GreenSock","greensock/gsap-skills/blob/main/skills/gsap-scrolltrigger","把动画绑定到滚动位置","用 GSAP 规划触发区间、固定段落和滚动进度之间的关系。"],
    ["threejs-shaders","视觉效果","CloudAI-X","CloudAI-X/threejs-skills/blob/main/skills/threejs-shaders","给三维物体写自定义材质","在 Three.js 中比较顶点形变、表面纹理和光照的影响。"],
    ["keyboard","无障碍","Raphael Salaja","raphaelsalaja/skills/blob/main/skills/keyboard","只用键盘走一遍流程","记录 Tab 无法到达、焦点丢失或无法退出的控件。"],
    ["baseline-ui","审美","Julien Thibeaut","ibelick/skills/blob/main/skills/baseline-ui","统一初稿的界面细节","核对常见间距、文字层级和交互状态，再决定哪些部分需要重做。"],
    ["refactoring-ui","评审","wondelai","wondelai/skills/blob/main/refactoring-ui","重排页面的视觉层级","用字号、字重和间距分清主次，让信息密集的页面更容易扫读。"],
    ["color-mode-and-theme","配色","Dembrandt","dembrandt/dembrandt-skills/blob/main/skills/color-mode-and-theme","规划深浅色模式","明确系统偏好、手动切换和默认主题的关系，再核对各状态颜色。"],
    ["viewports","布局","Raphael Salaja","raphaelsalaja/skills/blob/main/skills/viewports","检查不同尺寸与缩放比例","在手机、桌面和放大后的页面中寻找遮挡、截断和横向溢出。"],
    ["fixing-motion-performance","动效","Julien Thibeaut","ibelick/skills/blob/main/skills/fixing-motion-performance","排查动画掉帧","逐项检查布局重排、模糊和绘制开销，缩小卡顿的原因范围。"],
    ["build-threejs-scroll-worlds","视觉效果","Meng To","MengTo/Skills/blob/main/agent-skills/web-design/build-threejs-scroll-worlds","用滚动串联三维场景","把内容节点对应到镜头位置，让用户滚动时能理解空间变化。"],
    ["alt-text-headings","无障碍","Community Access","Community-Access/accessibility-agents/blob/main/skills/alt-text-headings","整理图片替代文本和标题","区分装饰图与信息图，检查页面标题、章节和地标的阅读次序。"],
    ["antislop-ui","审美","Miqdad Badjuber","miqdadbadjuber/anti-slop/blob/main/skills/antislop-ui","删去千篇一律的界面元素","检查颜色、布局和重复组件，留下真正帮助理解内容的设计。"],
    ["ux-audit","评审","Jeremy Dawes","jezweb/claude-skills/blob/main/plugins/dev-tools/skills/ux-audit","按用户任务走查产品","从真实入口完成一件事，记录每个容易误解或中断的步骤。"],
    ["gsap-core","动效","GreenSock","greensock/gsap-skills/blob/main/skills/gsap-core","组织 GSAP 动画时间线","规划多个元素的先后次序，检查重复播放和减少动态效果的情况。"],
    ["threejs-postprocessing","视觉效果","CloudAI-X","CloudAI-X/threejs-skills/blob/main/skills/threejs-postprocessing","调整三维画面的后期效果","分别测试辉光、景深和色彩处理，观察主体清晰度与渲染开销。"],
    ["no-ai-design-slop","审美","Meng To","MengTo/Skills/blob/main/agent-skills/ui/no-ai-design-slop","删掉无意义的视觉装饰","判断每个渐变、标签与图标承担的作用，删除分散注意力的部分。"],
    ["ux-heuristics","评审","wondelai","wondelai/skills/blob/main/ux-heuristics","用可用性原则评审界面","把问题关联到具体操作，说明影响程度与修改优先级。"],
    ["scroll-craft","动效","Nate Herk","nateherkai/scroll-craft/blob/main/plugins/nateherk-design/skills/scroll-craft","设计滚动叙事页","选一个重点段落安排滚动节奏，其他部分优先保证顺畅阅读。"],
    ["shaders-cursor-ripples","视觉效果","Meng To","MengTo/Skills/blob/main/agent-skills/web-design/shaders-cursor-ripples","制作图片水波反馈","在指针经过图像时控制波纹范围、衰减和恢复速度。"],
    ["interface-design","审美","Oyindamola Akinleye","Dammyjay93/interface-design/blob/main/.claude/skills/interface-design","组织复杂的后台界面","围绕筛选、比较和处理任务，规划仪表盘与设置页的信息密度。"],
    ["userinterface-wiki","评审","Raphael Salaja","raphaelsalaja/userinterface-wiki/blob/main/skills","系统检查 Web 界面细节","沿着控件、图标、动画和声音逐项检查交互的一致性。"],
    ["animation-principles","动效","iart-ai","iart-ai/motion-design-skills/blob/main/skills/animation-principles","用动画原则解释运动","通过预备动作、加速和跟随，检查一次转场为何显得突然。"],
    ["pixel2motion","视觉效果","NolanLai","nolangz/pixel2motion/blob/main","让静态标志动起来","先把位图轮廓整理为矢量路径，再安排标志出现的顺序。"],
    ["make-interfaces-feel-better","审美","Jakub Krehel","jakubkrehel/make-interfaces-feel-better/blob/main/skills/make-interfaces-feel-better","改善操作的细微手感","检查点击区域、状态切换和视觉反馈是否与用户操作同步。"],
    ["design-everyday-things","评审","wondelai","wondelai/skills/blob/main/design-everyday-things","解释用户为什么点错","从操作线索、控件与结果的对应关系找出误解发生的位置。"],
    ["gsap-plugins","动效","GreenSock","greensock/gsap-skills/blob/main/skills/gsap-plugins","为动效选择 GSAP 插件","比较布局变换、文字拆分和拖动需求，选择对应的实现方式。"],
    ["holo","视觉效果","Arlan Marat","arla6ka/design.how/blob/main/vault/holo/skill","设计镭射卡片","让反光位置随倾斜角度变化，检查高光有没有遮住卡片文字。"],
    ["hue","审美","Dominik Martin","dominikmartn/hue/blob/main","把品牌参考整理成设计说明","从参考图提取颜色、字形和形状特征，形成下次可复用的风格描述。"],
    ["ui-review","评审","Arlan Marat","arla6ka/design.how/blob/main/skills/ui-review","评估交付前的关键页面","按问题对核心流程的影响排序，明确哪些必须先修。"],
    ["motion-art-direction","动效","iart-ai","iart-ai/motion-design-skills/blob/main/skills/motion-art-direction","确定视频的运动风格","用一小段镜头定义节奏、转场和元素运动方式，供后续片段复用。"],
    ["ambient-section-particles","视觉效果","Meng To","MengTo/Skills/blob/main/agent-skills/web-design/ambient-section-particles","为局部画面加入环境粒子","控制光点或飘落元素的密度，避免影响阅读和点击。"],
    ["brand-visual-language","审美","Dembrandt","dembrandt/dembrandt-skills/blob/main/skills/brand-visual-language","定义品牌的形状语言","把品牌气质落实到图标轮廓、转角和组件几何形状上。"],
    ["motion-design","动效","LottieFiles","LottieFiles/motion-design-skill/blob/main/skills/motion-design","建立产品动效规范","对照不同场景定义时长、缓动和编排原则，保持操作反馈一致。"],
    ["visual-emphasis-and-hierarchy","评审","Dembrandt","dembrandt/dembrandt-skills/blob/main/skills/visual-emphasis-and-hierarchy","让主操作更容易被看见","调整尺寸、色彩、位置和留白，检验用户第一眼会注意哪里。"],
    ["liquid-metal","视觉效果","Arlan Marat","arla6ka/design.how/blob/main/vault/liquid-metal/skill","让标题呈现液态金属质感","在 WebGL 中调节字形边缘和高光流动，保持小屏文字清晰。"],
    ["anti-slop","评审","Gesso Build","Gesso-Build/skills/blob/main/skills/anti-slop","按固定清单复查页面","用可重复的 HTML 与 CSS 检查找出多页共有的设计问题。"],
    ["micro-interaction","动效","iart-ai","iart-ai/web-animation-skills/blob/main/skills/micro-interaction","设计按钮与提示的微交互","逐一说明悬停、按压、切换和轻提示出现时的状态变化。"],
    ["icon-set-generator","视觉效果","Jeremy Dawes","jezweb/claude-skills/blob/main/plugins/design-assets/skills/icon-set-generator","生成同一套风格的 SVG 图标","统一画布、描边与转角，比较一组图标在小尺寸下的视觉重量。"],
    ["make-motion","动效","Arlan Marat","arla6ka/design.how/blob/main/skills/make-motion","制作产品功能演示视频","把用户路径拆成简短镜头，突出操作前后的结果变化。"],
    ["svg-animation","动效","iart-ai","iart-ai/web-animation-skills/blob/main/skills/svg-animation","编排 SVG 路径动画","按图形结构选择描边、变形或分组运动，检查结束时的轮廓。"],
    ["ai-lights","视觉效果","Arlan Marat","arla6ka/design.how/blob/main/vault/ai-lights/skill","用光带表达 AI 工作状态","比较待命、处理和结束时的边缘光效，配合文字说明当前进度。"],
    ["ui-animation","动效","Matthew Blode","mblode/agent-skills/blob/main/skills/ui-animation","复查界面动画的节奏","从触发到收尾检查时长、缓动和多个元素的同步关系。"],
    ["page-transition-animation","动效","iart-ai","iart-ai/web-animation-skills/blob/main/skills/page-transition-animation","规划页面之间的过渡","标出前后页面保留的元素，设计进入、返回与切换的连贯变化。"],
  ].map(([name,category,author,path,title,note])=>{
    const repo=path.split('/blob/')[0];
    return {name,category,title,note,repo,author,source:'https://github.com/'+path+'/SKILL.md',
      type:'GitHub · '+author,href:'/skills#'+name,keywords:[name,category,repo,author,note,'Skill 技能'].join(' ')};
  });
  const skills=[...directory,...examplesWithDemos];
  const firstPicks=['frontend-design','break-ui','better-typography','theme-factory','responsive-design','animate','kubai-liquid-glass','gestures','accessibility-compliance','kubai-empty-states'];
  const priority=new Map(firstPicks.map((name,index)=>[name,index]));
  skills.sort((left,right)=>(priority.get(left.name)??priority.size)-(priority.get(right.name)??priority.size));
  const titles=[
    '老板说“做个看板”，先问哪几个问题？','怎么问出用户平时是怎么做的？','开始画页面前，给 AI 哪些资料？','两条用户反馈，能说明什么？',
    '怎么把一句需求写成 AI 能用的提示词？','画草图还是做原型，工具怎么选？','看参考图时，哪些地方值得学？',
    '表格太挤，哪几列放在最前面？','提交超时了，能直接让用户重试吗？','怎样让 AI 沿用已有的按钮和表格？','怎么用 AI 画一张课程封面？',
    '怎么让 AI 先做出能点的第一版？','点了确认，怎么知道操作真的成功了？','只想改一个侧栏，怎么让 AI 别动其他地方？',
    '怎样发现“提示成功，数据没变”？','只用键盘能完成操作吗？','原型做完了，交给开发时要说清什么？','AI 给的结论，怎么查证？',
    '怎么把常用的检查步骤做成 Skill？','换一个项目，同一个 Skill 还能用吗？',
  ];
  const intros=[
    '先问三件事：谁来看？他要找出什么问题？找到之后要做什么？比如主管要给客户安排负责人，第一屏就得看出哪些客户还没人跟进。',
    '试着问“上次发现客户没人跟进时，你先点了哪里？”让对方讲一次亲身经历，再追问哪一步最费劲。',
    '给 AI 一份简短说明，写清谁能操作、有哪些规则、页面长什么样。再附上几条去掉个人信息的样例数据。',
    '“提交后又点了一次”可能是没看见提示，也可能是等得太久。让 AI 列出几种解释，再想办法逐个核实。',
    '比如做一个报名页。告诉 AI 谁来报名、要完成什么、希望它画出什么，再补上满员或超时时该怎么办。',
    '想知道页面怎么排，画个草图就够了。想知道提交超时后会不会重复报名，就做个能点的原型试一遍。',
    '找两张客户列表，试着从里面找出负责人。哪一张能一眼看到？哪一张要再点一下？这就是可以借鉴的差别。',
    '把主管做决定时先看的内容放在左边，比如客户、风险原因和负责人。详细记录可以点开再看。',
    '先让用户查结果。超时只说明还没收到回复，这次操作可能已经成功了。确认没有生效，再让用户重试。',
    '把现成的按钮和表格给 AI 看，再让它逐个说清哪些能直接用，哪种情况还缺一个样式。',
    '先想好缩成小图后，读者还能看懂什么。比如用三张客户卡和一个头像表现“分配客户”，左边留给课程标题。',
    '先给 AI 三条模拟数据，只做筛选、列表和详情。亲手点通这三处，再加提交按钮。',
    '回到客户列表看一眼。把客户交给小林后，列表里能看到“小林”，重新打开详情也应该是他。',
    '圈出要改的地方，再写清哪些地方要保留。比如只改侧栏标题，关掉侧栏后，列表还要保留刚才的筛选条件。',
    '先记下客户原来的负责人，再提交一次，重新打开页面核对。把实际看到的名字和预期的名字放在一起比较。',
    '放下鼠标，按 Tab 找到客户，打开详情，再退出。每一步都要看得出下一次按键会操作哪里。',
    '让接手的同事照着说明走一遍。写清从哪里开始、怎么操作、应该看到什么，以及哪些地方还只能模拟。',
    '看到“效率翻倍”，先问用了哪些数据、和哪次结果比。找不到依据，就把这句话标成待验证。',
    '把你每次都会问的问题写下来，比如“按钮能连点吗？超时后怎么查结果？”再告诉 AI 什么时候用这份清单。',
    '把检查客户指派的清单拿来检查课程报名。防止重复提交这条还能用，但最后一个名额给谁，需要重新确认。',
  ];
  const stages=['弄清谁要做什么','准备资料和提示词','安排页面内容','做出能点的原型','检查结果，交给同事','把常用步骤留给下次'];
  const tools=[
    ['理清需求','ChatGPT','把会议记录拆成已定需求和待确认的问题。','chatgpt.com',1],
    ['整理反馈','Claude','按主题整理用户原话，单独列出待验证的推测。','claude.ai',4],
    ['找界面参考','Mobbin','对比同类产品的操作入口和完成后的去向。','mobbin.com',7],
    ['看交互动效','60fps','逐帧看按钮从点击到完成的状态变化。','60fps.design',9],
    ['画界面','Figma','用同一组组件排两版页面，比较主按钮是否醒目。','figma.com',10],
    ['做网页原型','v0','用字段清单和三条示例数据生成可筛选的列表。','v0.app',12],
    ['改已有页面','Cursor','只改指定区域，保留已有筛选和操作。','cursor.com',14],
    ['做封面','Recraft','生成封面底图，提前为标题留出位置。','recraft.ai',11],
    ['试不同画面','Ideogram','用同一份内容试两种构图，缩小后比较可读性。','ideogram.ai',11],
  ];
  const coverDraft=`<div class="draft-frame with-title" role="img" aria-label="构图示意，左侧预留标题，右侧三张客户卡片中，带橙色标记的一张连向负责人头像">
    <svg viewBox="0 0 640 360" aria-hidden="true">
      <g fill="#fff" stroke="#cbd3dd">
        <rect x="314" y="60" width="154" height="67" rx="10" transform="rotate(-8 391 93)"/>
        <rect x="314" y="233" width="154" height="67" rx="10" transform="rotate(8 391 266)"/>
      </g>
      <g fill="#b6c6db"><circle cx="347" cy="99" r="12"/><circle cx="347" cy="260" r="12"/></g>
      <path d="M375 90l53 -7M375 101l30 -4M375 256l53 7M375 267l30 4" stroke="#c8d3e2" stroke-width="5" stroke-linecap="round"/>
      <path d="M465 180h71m-11 -11l11 11 -11 11" fill="none" stroke="#244697" stroke-linecap="round" stroke-width="4"/>
      <rect x="290" y="133" width="188" height="94" rx="14" fill="#113375"/>
      <circle cx="331" cy="180" r="19" fill="#ff883e"/>
      <path d="M331 171v10m0 7v1" stroke="white" stroke-width="4" stroke-linecap="round"/>
      <path d="M368 172h78m-78 17h43" stroke="#f5f6fe" stroke-width="7" stroke-linecap="round"/>
      <circle cx="579" cy="180" r="30" fill="#dce6f8" stroke="#234783" stroke-width="2"/>
      <circle cx="579" cy="172" r="9" fill="#113375"/>
      <path d="M562 196a17 13 0 0 1 34 0q-17 15 -34 0" fill="#113375"/>
    </svg>
    <div class="draft-type"><small>产品设计课　/　01</small><strong>高风险客户<br>该交给谁？</strong></div>
  </div>`;
  const visuals={
    revision:'<div class="tiny-results"><b>怎么看点评效果</b><span>作品质量 → 辅导投入 → 交付周期</span><strong>作品质量　/　辅导投入　/　交付周期</strong></div>',
    visual:gardenArt(0,true)+gardenArt(5,true),
    cover:coverDraft,
    prototype:'<div class="tiny-results"><b>客户跟进　 <em>只看高风险 ✓</em></b><span>客户 A　 高风险 <em>查看详情 ↗</em></span><span>客户 B　 高风险 <em>查看详情 ↗</em></span></div>',
    table:'<div class="tiny-results"><b>客户　　 风险原因 <em>负责人</em></b><span>客户 A　 未处理投诉 <em>待分配</em></span><span>客户 B　 14 天未跟进 <em>待分配</em></span></div>',
    timeout:'<div class="tiny-results"><b>暂时没收到分配结果</b><span>客户 A → 小林</span><strong>查询负责人 →</strong></div>',
    prompt:'<div class="chat-paper"><b>帮我设计一个报名页</b><span>用户是谁？满员了怎么办？</span><i>↑</i></div>',
    tools:'<div class="tool-icons"><b>✳</b><b>✦</b><b>F<span>.</span></b></div>',
    enroll:'<div class="tiny-phone"><div>DESIGN STUDIO<br><b>界面动效工作坊</b></div><strong>选择场次</strong><span>上午场　10:00 <em>余 1 位</em></span><span>下午场　14:00 <em>已满</em></span><i>确认报名</i></div>',
    skill:'<div class="skill-file"><small>✓　成功后显示结果</small><small>✓　失败后保留输入</small><small>？　超时后能重试吗</small><b>SKILL.md</b></div>',
    search:'<div class="tiny-results"><b>⌕　加载失败</b><span>Motion Desk　 <em>3 条出处</em></span><small>帖子　 <mark>加载失败</mark>后如何恢复按钮</small></div>',
    assign:'<div class="tiny-results"><b>客户跟进</b><span>客户 A　 未处理投诉 <em>指派给小林</em></span><span>客户 B　 14 天未跟进</span></div>',
    workflow:'<div class="tiny-flow"><b>需求</b><i>→</i><b>草图</b><i>→</i><b>原型</b></div>',
  };
  const visual=key=>'<div class="guide-art art-'+key+'" aria-hidden="true">'+
    (visuals[key] || '<img alt="" src="/prompt-examples/'+key+'.svg">')+'</div>';
  const lesson=id=>'/learn?path=workflow&lesson='+id;
  const cards=[
    ['理清需求','提示词','一句话，怎么变成好用的提示词？','填四个空，复制一条适合自己项目的指令。','prompt','/learn?path=prompt&lesson=5','输入 写法 提示语 prompt'],
    ['设计界面','提示词画廊','看着效果图，学写网页提示词','对照页面和原文，替换方括号里的内容。','landing','/prompts','生图 登录页 官网 首页 灵感'],
    ['做原型','实战案例','报名只剩一个名额，按钮怎么设计？','切换两版手机界面，试试满员、候补和超时。','enroll','/practice?case=enroll','工作坊 报名 交互'],
    ['理清需求','设计工作流','拿到一个需求，第一步做什么？','从“做个看板”开始，走到可以操作的原型。','workflow','/learn?path=workflow','入门 步骤 新手'],
    ['设计界面','AI 工具','做设计的每一步，可以用什么工具？','按眼前的任务选工具，看看第一步怎么做。','tools','/learn?path=tools','AI 工具'],
    ['检查交付','Skills','让 AI 每次都帮你检查遗漏','拿一份现成的 Skill，检查提交失败后怎么办。','skill','/learn?path=skill','技能 SKILL.md 复用'],
    ['找灵感','设计灵感','做后台，参考哪些表格和筛选方式？','看一遍从发现异常到找到具体订单的过程。','dashboard','/studies?id=dashboard&step=3','参考图 案例'],
    ['做原型','实战案例','同一条收藏，怎么保留三份推荐理由？','体验按资源归组、找出处和清除筛选。','search','/practice?case=search','搜索 整理'],
    ['找灵感','找参考','找一组适合自己项目的设计参考','输入设计任务，一起找截图、案例和收藏网站。','portfolio','/tasks','检索 灵感 资料'],
    ['设计界面','视觉设计','一张课程封面，怎么告诉 AI 画什么？','给草图加上标题，缩成小图看看重点还在不在。','cover',lesson(11),'海报 视觉 生图'],
    ['做原型','设计工作流','先做出能点的第一版','筛选客户、查看详情，再关掉详情看看筛选还在不在。','prototype',lesson(12),'交互 原型 HTML'],
    ['检查交付','实战案例','提交超时，还要再点一次吗？','模拟一次客户指派，看看结果该怎么查。','assign','/practice','确认 提交 失败'],
  ];
  function home(course) {
    const filters=['全部','理清需求','找灵感','设计界面','做原型','检查交付','动手试试'];
    const extraCards=[
      ['设计界面','对比表格','表格太挤，哪几列放在最前面？','切换两版列表，找出还没人跟进的客户。','table',lesson(8),'客户表格 列表 对比'],
      ['检查交付','按钮设计','提交失败和超时，按钮有什么不同？','切换四种情况，看看什么时候可以重新提交。','timeout',lesson(9),'重试 交互 状态'],
    ];
    const visibleCards=showcaseMode?cards.map(row=>{
      if (row[5]==='/tasks') return ['找灵感','视觉拆解','同一门课能有几种画法？','翻看一周来信，对照图例读出每天的咨询量。','portfolio','/#dear-data','手绘 明信片 设计师'];
      if (row[5].startsWith('/studies')) return [...row.slice(0,5),'/#dashboard-design',row[6]];
      return row;
    }):cards;
    const allCards=[...visibleCards,...extraCards];
    const demos=[cards[0],...extraCards,...cards.filter(row=>[lesson(11),lesson(12)].includes(row[5]))];
    const grid=$('#guide-grid');
    const input=$('#guide-query');
    let active='全部';
    $('#guide').hidden=false;
    $('#guide-topics').innerHTML=filters.map(name=>'<button>'+name+'</button>').join('');
    const extras=[
      ...course.cards.map(item=>[item.stage,titles[item.id-1],item.id===5?cards[0][5]:lesson(item.id),[item.title,item.tools,item.output,intros[item.id-1]].join(' ')]),
      ...tools.map(([job,name,description,domain])=>['工具',name+' · '+job,'/learn?path=tools#'+domain,description+' '+domain]),
      ['设计灵感','参考图',showcaseMode?'/discover?issue=all':'/gallery','截图 灵感'],
      ['设计灵感','交互动效示例','/motion','动画 motion'],
      ['图文改稿','封面通过了，为什么正文还要重画？','/practice?case=revision','信息图 改图 局部修改 连接线 参考 评审'],
      ['视觉设计','纸上花园 · 从海报到报名页','/practice?case=visual','品牌 配色 插画 生图 提示词 UI 风格提取 视觉审美 评审'],
      ['实战案例','浏览所有实战案例','/learn?path=examples','客户指派 收藏搜索 工作坊报名 纸上花园'],
    ];
    function render() {
      input.dispatchEvent(new Event('rd:sync'));
      const terms=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matches=value=>terms.every(term=>value.toLowerCase().includes(term));
      for (const button of $('#guide-topics').children) button.setAttribute('aria-pressed',button.textContent===active);
      const demoMode=active==='动手试试';
      const selection=demoMode?demos:active==='全部' && !terms.length?visibleCards:allCards;
      const items=selection.filter(([topic,type,title,tip,art,url,keywords])=>(demoMode||active==='全部'||active===topic) &&
        matches([topic,type,title,tip,keywords,demos.some(row=>row[5]===url)?'动手试试 演示':''].join(' ')));
      const others=terms.length && active==='全部' ? extras.filter(([type,title,url,keywords])=>
        matches(type+' '+title+' '+keywords) && !items.some(row=>row[5]===url)) : [];
      grid.innerHTML=items.map(([,type,title,tip,art,url])=>'<a class="guide-card" href="'+url+'">'+visual(art)+
        '<span>'+type+'</span><h2>'+title+'</h2><p>'+tip+'</p></a>').join('')+
        (others.length?'<div id="guide-matches">'+others.map(([type,title,url])=>'<a href="'+url+'"><span>'+html(type)+'</span>'+html(title)+' ↗</a>').join('')+'</div>':'');
      $('#guide-empty').hidden=Boolean(items.length || others.length);
    }
    function chooseTopic(topic) {
      active=topic;
      const hash=active==='动手试试'?'#demos':'';
      history.replaceState({topic},'',location.pathname+location.search+hash);
      render();
    }
    $('#guide-topics').onclick=event=>{
      const button=event.target.closest('button');
      if (button) {
        input.value='';
        chooseTopic(button.textContent);
      }
    };
    input.oninput=()=>active==='全部'?render():chooseTopic('全部');
    $('#guide-empty button').onclick=()=>{input.value='';chooseTopic('全部');($('#board-guide-query input') || input).focus();};
    window.addEventListener('hashchange',()=>{
      input.value='';
      active=location.hash==='#demos'?'动手试试':'全部';
      render();
    });
    if (location.hash==='#demos') active='动手试试';
    else if (filters.includes(history.state?.topic)) active=history.state.topic;
    render();
  }

  function examples(course) {
    $('#examples').hidden=false;
    const projects=[
      ['客户指派','assign','/practice','超时后，应该再点一次吗？','切换主管和只读成员，试一次失败，再试一次超时。'],
      ['收藏搜索','search','/practice?case=search',course.project.title,course.project.brief,course.project.steps],
      ['工作坊报名','enroll','/practice?case=enroll',course.enrollment.title,course.enrollment.brief,course.enrollment.steps],
      ['视觉设计','visual','/practice?case=visual',course.visual.title,course.visual.brief,course.visual.steps],
      ['图文改稿','revision','/practice?case=revision',course.revision.title,course.revision.brief,course.revision.steps],
    ];
    $('#example-list').innerHTML=projects.map(([name,key,url,title,brief,steps],index)=>
      '<section id="'+key+'-project"><a class="guide-card" href="'+url+'">'+visual(key)+'<span>0'+(index+1)+'　'+name+'</span>'+
      '<h2>'+html(title)+'</h2><p>'+html(brief)+'</p></a>'+
      (steps?'<details><summary>查看 '+steps.length+' 个步骤</summary><ol>'+steps.map((step,position)=>
        '<li><a href="'+url+'&step='+(position+1)+'">'+html(step.output)+' ↗</a></li>').join('')+'</ol></details>':'')+
      '<a class="button secondary" href="'+url+'">试一试 →</a></section>').join('');
  }

  function feature(key,course) {
    const area=$('#feature');
    area.hidden=false;
    if (key==='tools') {
      area.innerHTML='<h1>这一步，用什么工具？</h1><p>从你要做的事开始选。点工具名查看'+(showcaseMode?'官网':'本机收藏')+'，点「看做法」看具体例子。</p>'+
        '<div class="tool-list">'+tools.map(([job,name,description,domain,id])=>
          '<section id="'+domain+'"><small>'+job+'</small><h2><a href="'+(showcaseMode?'https://':'/?collection=library&q=')+domain+'">'+name+' ↗</a></h2>'+
          '<p>'+description+'</p><a href="'+lesson(id)+'">看做法 →</a></section>').join('')+'</div>'+
        (showcaseMode?'':'<a class="button secondary" href="/?collection=library&group=AI%20创作">浏览 AI 创作收藏 ↗</a>');
    } else if (key==='skill') {
      area.innerHTML='<h1>写一个 Skill · 站内练习</h1><p>用报名按钮练习写检查步骤。想找现成的动效、组件或排版方法？</p><a class="button secondary" href="/skills">浏览 GitHub 设计 Skills →</a>'+
        '<div class="skill-demo">'+visual('skill')+'<div><h2>检查提交按钮有没有漏掉的情况</h2>'+
        '<p>复制示例到 AI 对话框。看看它能否指出，超时后直接重试可能会提交两次。换成自己的需求时，替换开头的示例即可。</p>'+
        '<div class="line"><button class="button primary" id="copy-skill" aria-live="polite">复制示例和 Skill</button><a href="/example-skill.md" download="SKILL.md">下载 SKILL.md ↓</a></div>'+
        '<details><summary>查看将复制的内容</summary><pre></pre></details></div></div>'+
        '<details><summary>怎么长期使用？</summary><p>如果助手支持本地 Skill，把下载的文件放入名为 review-action-states 的文件夹，按助手的说明导入。确认助手能找到它，再请它检查一个报名流程。普通对话框直接粘贴全文也能试用。</p></details>'+
        (showcaseMode?'':'<a class="button secondary" href="/?collection=library&q=skill">查看收藏里的 Skills ↗</a>');
      const content='示例需求\n用户提交工作坊报名后，网络超时。页面只有一个“重新报名”按钮。请用下面的方法检查这个设计。\n\n'+course.skill;
      $('#feature pre').textContent=content;
      $('#copy-skill').onclick=async()=>{
        try {await navigator.clipboard.writeText(content);$('#copy-skill').textContent='已复制';}
        catch {
          $('#feature details').open=true;
          window.getSelection().selectAllChildren($('#feature pre'));
          $('#copy-skill').textContent='已选中，请手动复制';
        }
      };
    } else if (key==='prompt') {
      area.innerHTML='<h1>怎么向 AI 说清设计需求？</h1><p>说清谁来用、想完成什么、希望 AI 给你什么，以及有哪些限制。</p>'+
        '<a class="button primary" href="/learn?path=prompt&lesson=5">填四个空，写一条提示词 →</a>';
    }
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'center'});
  }
  return {home,examples,feature,titles,intros,stages,coverDraft,tools,skills};
})();
