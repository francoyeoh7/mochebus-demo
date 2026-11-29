/* 《末班地铁》互动短剧 · 剧情数据（6 章 · 24 个场景 · 12 个结局）
 * 剧情是一棵树：节点 = 一段戏，子节点 = 选择后的走向。
 * lines: [说话人, 台词, 持续秒数]；节点时长由台词累加得出。
 * scenes: 画面镜头列表，from = 从第几句台词开始切换；cues: 把“画面事件”绑定到第几句台词。 */
(function () {
  'use strict';
  const nodes = {}, order = [];
  function def(id, parent, o) {
    const L = []; let at = 0;
    o.lines.forEach(a => { L.push({ at, who: a[0], text: a[1] }); at += a[2]; });
    const n = Object.assign({ id, parent }, o);
    n.lines = L; n.dur = Math.round((at + .6) * 10) / 10; n.col = parent ? nodes[parent].col + 1 : 0;
    nodes[id] = n; order.push(id);
  }
  const LU = { k: 'lu', coat: 1 }, LIN = { k: 'lin' };

  /* ---------------- 序章 / 第一章 ---------------- */
  def('open', null, {
    title: '末班车', label: '序章',
    lines: [['', '23:52。末班地铁。', 3.6], ['', '车厢里，只剩林夏一个人。', 3.8], ['', '她已经连续加班第九天。', 3.8], ['短信', '不要在下一站下车。', 4.2], ['林夏', '……谁？', 3.2]],
    scenes: [{ k: 'train', speed: 1, light: 1, flick: 1, lin: { x: .5, pose: 'sit' }, phone: 1 }]
  });
  def('ride', 'open', {
    title: '下一站', label: '下一站',
    ask: { q: '下一站，要下车吗？', say: ['我想下去看看', '我留在车上'] },
    lines: [['广播', '下一站：无名站。', 3.6], ['', '这条线路上，从来没有这一站。', 4.2], ['', '车门开了。站台尽头，有个人朝她挥手。', 4.6], ['陆沉', '下来！快——趁车还没走！', 4], ['短信', '别信他。他在撒谎。', 4.2]],
    scenes: [{ k: 'train', speed: [1, 0, .5], light: 1, flick: 1, out: 'station', lin: { x: .3, pose: 'sit' }, phone: 1 }],
    cues: { door: 2 }
  });

  /* ---------------- 第二章 ---------------- */
  def('down', 'ride', {
    title: '无名站', label: '无名站', edge: '下车', hint: '站台尽头的人在喊你', memo: '她记住了：你走下了那趟车', pct: 58,
    ask: { q: '他的话，你信吗？', say: ['我信你', '你在骗我'] },
    lines: [['', '林夏踏上站台。车门在她身后合拢。', 4.2], ['陆沉', '别信那些短信。那是“它”发的。', 4.2], ['陆沉', '这趟车每晚少一个人。今晚，轮到你了。', 4.8], ['林夏', '……你怎么知道？', 3.6], ['陆沉', '因为三年前，我就是那个人。', 4.8]],
    scenes: [{ k: 'platform', fog: .8, sign: '无名站', train: { mode: 'leave' }, chars: [{ k: 'lu', x: .7, h: .5, coat: 1 }, { k: 'lin', x: .3, h: .42 }] }]
  });
  def('stay', 'ride', {
    title: '熄灯的车厢', label: '熄灯', edge: '留在车上', hint: '手机上的短信说：别动', memo: '她记住了：你选择留在车上', pct: 42,
    ask: { q: '车厢已经熄灯，你要——', say: ['接起电话', '砸开车窗'] },
    lines: [['', '车门关上。车厢里的灯，一盏接一盏灭了。', 4.6], ['', '黑暗里，座位上的乘客慢慢转过头。', 4.2], ['', '他们，没有脸。', 3.6], ['短信', '对。就这样坐着。别出声。', 4.2], ['', '手机又亮了。来电显示——是她自己的号码。', 4.8]],
    scenes: [{ k: 'train', speed: .7, light: [1, .06, .25], out: 'dark', lin: { x: .5, pose: 'sit', h: .36 }, pass: [.1, .27, .73, .9], phone: 1 }],
    cues: { turn: 1, faces: 2, ring: 4 }
  });

  /* ---------------- 第三章 ---------------- */
  def('trust', 'down', {
    title: '值班室', label: '值班室', edge: '相信他', hint: '跟他走，听他把话说完', memo: '信任 +1：他带你进了值班室', pct: 61,
    ask: { q: '桌上，日志静静躺着。', say: ['我来翻', '先告诉我你是谁'] },
    lines: [['', '陆沉带她穿过站台，推开一扇锈蚀的铁门。', 4.6], ['', '值班室里，一台老旧的显示器还亮着。', 4.2], ['陆沉', '这里是唯一没被“它”盯上的地方。', 4.4], ['陆沉', '但桌上这本日志，我不敢翻第二遍。', 4.6], ['林夏', '为什么？', 3.2]],
    scenes: [{ k: 'platform', fog: .5, sign: '无名站', chars: [{ k: 'lu', x: .62, h: .5, coat: 1 }, { k: 'lin', x: .36, h: .42 }] }, { from: 1, k: 'office', mood: 'cool', desk: 'monitor', chars: [{ k: 'lu', x: .66, h: .56, coat: 1 }, { k: 'lin', x: .28, h: .44 }] }]
  });
  def('run', 'down', {
    title: '循环楼梯', label: '循环', edge: '转身就跑', hint: '谁都不信', memo: '她记住了：你谁也不信', pct: 54,
    ask: { q: '楼梯没有尽头。', say: ['跟着广播走', '原地等天亮'] },
    lines: [['', '林夏朝出口狂奔。楼梯、闸机、又是楼梯。', 4.6], ['', '每一层，都写着同样的站名。', 3.8], ['', '她跑了十分钟，头顶的灯一次也没有变。', 4.6], ['广播', '请乘客不要慌张。出口在您的左手边。', 4.6], ['', '……可左手边，只有一面墙。', 4]],
    scenes: [{ k: 'stairs', red: [.1, .7] }]
  });
  def('call', 'stay', {
    title: '回铃', label: '回铃', edge: '接起电话', hint: '看看是谁在打', memo: '真相 +1：你接起了电话', pct: 39,
    ask: { q: '电话那头，是你自己。', say: ['你是谁？', '我不信你'] },
    lines: [['林夏', '……喂？', 3.2], ['声音', '别说话。听我说。', 3.6], ['', '那声音沙哑、疲惫——和她一模一样。', 4.6], ['声音', '别下车。别信陆沉。他不是来救你的。', 5], ['声音', '你已经坐了很多个晚上了。', 4.2]],
    scenes: [{ k: 'phone', name: '林夏（我的号码）', sub: '通话中', rgb: '185,156,245', wave: 1 }]
  });
  def('smash', 'stay', {
    title: '铁轨旁', label: '铁轨', edge: '砸开车窗', hint: '不坐以待毙', memo: '勇气 +1：玻璃碎了一地', pct: 63,
    ask: { q: '该往哪走？', say: ['向着光走', '回去救人'] },
    lines: [['林夏', '都给我让开！', 3.2], ['', '灭火锤砸碎了车窗。风灌进来，带着雨。', 4.6], ['', '她翻出窗外，摔在铁轨旁的碎石上。', 4.2], ['', '列车没有停，缓缓驶进隧道深处。', 4.2], ['', '隧道尽头有一点微光。可车厢里，还有人在拍玻璃。', 5.6]],
    scenes: [{ k: 'train', speed: 1, light: .35, tint: 'red', flick: 1, out: 'dark', lin: { x: .5, pose: 'stand', h: .5 } }, { from: 2, k: 'tunnel', rain: 1, light: .5, train: 'recede', lin: { x: .5, h: .3 } }]
  });

  /* ---------------- 第四章 ---------------- */
  def('log', 'trust', {
    title: '值班日志', label: '日志', edge: '翻开日志', hint: '看看他不敢看的东西', memo: '真相 +1：你看见了自己的名字', pct: 37,
    ask: { q: '最后一行，还没有结果。', say: ['撕掉它', '提笔填上'] },
    lines: [['', '日志写得密密麻麻。每晚一行：时间、姓名、“已带走”。', 5], ['', '字迹相同，姓名不同。一共一千零九十五行。', 4.6], ['', '最后一页的日期，是今天。', 3.6], ['', '姓名栏写着：林夏。后面空着——“结果”。', 5], ['陆沉', '……对不起。我想等你自己看见。', 4.2]],
    scenes: [{ k: 'book' }], cues: { hl: 3 }
  });
  def('ask', 'trust', {
    title: '他的真名', label: '真名', edge: '先问清楚他', hint: '他还有话没说完', memo: '信任 +1：他对你说了实话', pct: 49,
    ask: { q: '他把选择交给了你。', say: ['我来替你', '谁也别替谁'] },
    lines: [['林夏', '你到底是谁？', 3.4], ['陆沉', '我不是被困的人。我是上一个“被带走”的人。', 5.2], ['陆沉', '每一个新人上车，我就能多活一晚。', 4.6], ['陆沉', '这一次，我不想再这样了。', 4], ['陆沉', '你替我，或者我替你。选一个。', 4.6]],
    scenes: [{ k: 'office', mood: 'warm', desk: 'monitor', chars: [{ k: 'lu', x: .66, h: .6, coat: 1 }, { k: 'lin', x: .28, h: .44 }] }]
  });
  def('radio', 'run', {
    title: '广播室', label: '广播室', end: true, tag: '真相', edge: '跟着广播走', hint: '它说出口在左边', memo: '她记住了：你信了那个声音', pct: 33,
    lines: [['', '林夏顺着声音，推开了左手边那面“墙”。', 4.6], ['', '墙是一扇门。门后是广播室，坐着一位白发老人。', 5], ['老周', '三年了。终于有人找到这里。', 4.4], ['老周', '这趟车，是我造的。为了留住一个人。', 4.8], ['老周', '现在，换你来按下停止键。', 4.4]],
    scenes: [{ k: 'stairs', red: .5 }, { from: 1, k: 'office', mood: 'warm', desk: 'radio', chars: [{ k: 'zhou', x: .64, h: .4, sit: 1 }, { k: 'lin', x: .24, h: .46 }] }]
  });
  def('wait', 'run', {
    title: '永夜', label: '永夜', end: true, tag: '循环', edge: '坐下，等天亮', hint: '至少不会再迷路', memo: '她记住了：你选择了等待', pct: 46,
    lines: [['', '林夏靠着墙坐下，抱紧了膝盖。', 4.4], ['', '手机显示：23:52。', 3.4], ['', '一小时后，还是 23:52。一天后，还是。', 4.6], ['广播', '下一站，无名站。', 3.8], ['', '列车进站。车门打开，里面坐满了她自己。', 5.4]],
    scenes: [{ k: 'platform', fog: 1, sign: '无名站', train: { mode: 'arrive', selves: 1 }, chars: [{ k: 'lin', x: .5, h: .36, sit: 1 }] }],
    cues: { train: 3 }
  });
  def('who', 'call', {
    title: '另一个我', label: '另一个我', edge: '追问：你是谁', hint: '问到最后一个问题', memo: '真相 +2：她等了你三年', pct: 44,
    ask: { q: '她只给你一次机会。', say: ['照她说的做', '我自己决定'] },
    lines: [['林夏', '你是谁？', 3], ['声音', '我是三年后的你。', 4], ['声音', '我每晚都打给过去的自己。可从来没人接。', 5], ['声音', '这是第一次。你听我说——', 4], ['声音', '天亮前，车会再停一次。到时候，别下车，也别留下。', 5.6]],
    scenes: [{ k: 'phone', name: '三年后的我', sub: '通话中 · 02:47', rgb: '143,211,200', wave: 1 }]
  });
  def('hang', 'call', {
    title: '未接来电', label: '未接来电', end: true, tag: '坏结局', edge: '挂断电话', hint: '这不可能是真的', memo: '她记住了：你不敢听下去', pct: 51,
    lines: [['林夏', '这不可能……', 3], ['', '她挂断了电话。车厢里，所有乘客同时回过头。', 5], ['', '他们没有脸，却都在看着她。', 4], ['短信', '1 个未接来电：林夏（我的号码）', 4], ['', '下一秒，车厢的灯全灭了。', 4]],
    scenes: [{ k: 'train', speed: .8, light: 1, flick: 1, out: 'dark', lin: { x: .5, pose: 'sit', h: .36 }, pass: [.1, .27, .73, .9], phone: 1 }],
    cues: { turn: 1, out: 4 }
  });
  def('follow', 'smash', {
    title: '隧道尽头', label: '隧道', edge: '向着光走', hint: '先逃出去再说', memo: '勇气 +1：你一直往前走', pct: 57,
    ask: { q: '穿制服的陆沉拦在前面。', say: ['径直走过去', '叫住他'] },
    lines: [['', '林夏沿着铁轨走。脚下的碎石一直在响。', 4.6], ['', '光越来越近，却始终不变大。', 4], ['', '她回头——来时的路，已经看不见了。', 4.2], ['', '前方站着一个人，背对着她。', 4.2], ['', '那人慢慢转过身。是陆沉——他穿着检修员的制服。', 5.2]],
    scenes: [{ k: 'tunnel', light: [.4, .7], lin: { x: .5, h: .3 }, lu: { x: .5, h: .16 } }], cues: { lu: 3 }
  });
  def('back', 'smash', {
    title: '回头', label: '回头', end: true, tag: '救赎', edge: '回头去救人', hint: '有人在拍玻璃', memo: '勇气 +2：你没有丢下任何人', pct: 41,
    lines: [['林夏', '抓住我的手！', 3.4], ['', '她爬回车厢边，用灭火锤砸开了最后一扇窗。', 5], ['', '车厢里，一张张“没有脸”的脸，慢慢清晰起来。', 5.2], ['', '他们沉默着，向她鞠了一躬。', 4], ['', '隧道那头，天亮了。', 4]],
    scenes: [{ k: 'tunnel', rain: 1, train: 'stopped', light: [.3, .6], flood: [0, 1, 1], lin: { x: .55, h: .32 } }]
  });

  /* ---------------- 终章 ---------------- */
  def('tear', 'log', {
    title: '撕页', label: '撕页', end: true, tag: '破局', edge: '撕掉这一页', hint: '就当没写过', memo: '你改写了规则', pct: 52,
    lines: [['', '林夏撕下了最后一页。纸页在她掌心化成灰。', 5], ['陆沉', '……你改变了规则。', 4], ['', '墙上的钟，终于开始走动。', 4], ['', '天亮了。值班室里，只剩一本空白的日志。', 5.2]],
    scenes: [{ k: 'office', mood: 'warm', desk: 'book', ash: 1, chars: [{ k: 'lin', x: .3, h: .46 }, { k: 'lu', x: .66, h: .56, coat: 1 }] }, { from: 2, k: 'office', mood: 'dawn', desk: 'book', ash: 1, chars: [{ k: 'lin', x: .3, h: .46 }, { k: 'lu', x: .66, h: .56, coat: 1 }] }]
  });
  def('fill', 'log', {
    title: '落笔', label: '落笔', end: true, tag: '牺牲', edge: '提笔填上', hint: '由你来决定结果', memo: '你写下了“自愿”', pct: 21,
    lines: [['', '林夏拿起笔，在“结果”一栏写下：自愿。', 5], ['陆沉', '不——！', 2.8], ['', '她的名字，变成了日志的第一千零九十六行。', 5], ['', '而陆沉，在晨光里，第一次有了影子。', 5.2]],
    scenes: [{ k: 'office', mood: 'warm', desk: 'book', chars: [{ k: 'lin', x: .3, h: .46 }, { k: 'lu', x: .66, h: .56, coat: 1, shadow: 1 }] }, { from: 2, k: 'office', mood: 'dawn', desk: 'book', chars: [{ k: 'lin', x: .3, h: .46 }, { k: 'lu', x: .66, h: .56, coat: 1, shadow: 1 }] }],
    cues: { shadow: 3 }
  });
  def('swap', 'ask', {
    title: '替身', label: '替身', end: true, tag: '遗憾', edge: '我来替你', hint: '让他离开', memo: '你替他留了下来', pct: 36,
    lines: [['林夏', '我替你。', 3], ['', '陆沉怔住，慢慢松开了她的手。', 4.4], ['', '他走出站台，天光落在他身上。', 4.4], ['', '林夏坐回车厢。末班车缓缓开动。', 4.6], ['', '车窗外，一个男人在站台上，久久没有离开。', 5.2]],
    scenes: [{ k: 'platform', fog: .5, sign: '无名站', chars: [{ k: 'lu', x: .32, h: .52, coat: 1 }, { k: 'lin', x: .62, h: .44 }] }, { from: 2, k: 'platform', dawn: [.3, 1], fog: .3, sign: '无名站', train: { mode: 'leave', selves: 1 }, chars: [{ k: 'lu', x: .7, h: .52, coat: 1 }] }],
    cues: { train: 3 }
  });
  def('refuse', 'ask', {
    title: '第三条路', label: '第三条路', end: true, tag: '破局', edge: '谁也别替谁', hint: '找第三条路', memo: '你拒绝了这场交换', pct: 64,
    lines: [['林夏', '谁也别替谁。', 3.4], ['', '她拽着陆沉，冲向站台尽头的车头。', 4.6], ['', '驾驶室的门，没有锁。', 4], ['', '她按下了紧急制动。整座车站发出一声长长的叹息。', 5.4], ['', '天，亮了。', 3.4]],
    scenes: [{ k: 'platform', fog: .5, sign: '无名站', chars: [{ k: 'lu', x: .5, h: .5, coat: 1 }, { k: 'lin', x: .3, h: .44 }] }, { from: 2, k: 'cab' }],
    cues: { brake: 3, dawn: 4 }
  });
  def('trustSelf', 'who', {
    title: '照做', label: '照做', end: true, tag: '隐藏', edge: '照她说的做', hint: '听三年后的自己', memo: '你信了未来的自己', pct: 18,
    lines: [['', '天亮前，列车再次靠站。林夏没有下车，也没有留下。', 5.6], ['', '她站在两节车厢之间的连接处。', 4], ['', '车门开了又合上。一次，两次，三次。', 4.6], ['', '第四次，门外是真正的清晨。', 4.6], ['声音', '谢谢你，终于听了我一次。', 4.6]],
    scenes: [{ k: 'train', speed: .9, light: .9, out: 'dawn', dawnAmt: [0, 1], lin: { x: .5, pose: 'stand', h: .56 } }]
  });
  def('decide', 'who', {
    title: '自己的决定', label: '自己决定', end: true, tag: '反转', edge: '我自己决定', hint: '不按任何人的剧本', memo: '你谁的话都没听', pct: 27,
    lines: [['林夏', '我谁的话都不听。', 3.6], ['', '她把手机扔出了窗外。', 4], ['', '列车猛地一震，像被谁掐住了喉咙。', 4.2], ['', '所有乘客的脸，同时浮现——全都是她自己。', 5.2], ['', '她们对她微笑：欢迎回来。', 4.2]],
    scenes: [{ k: 'train', speed: 1, light: .55, flick: 1, out: 'dark', lin: { x: .5, pose: 'sit', h: .36 }, pass: [.1, .27, .73, .9] }],
    cues: { turn: 2, faces: 3 }
  });
  def('pass', 'follow', {
    title: '穿过去', label: '穿过去', end: true, tag: '逃离', edge: '径直走过去', hint: '别停', memo: '你没有回头', pct: 48,
    lines: [['', '林夏没有停步，径直从他身边走过。', 4.6], ['陆沉', '……你不问我为什么？', 3.6], ['林夏', '你想说的话，我已经听够了。', 4.2], ['', '光吞没了她。身后，隧道无声地塌陷。', 5], ['', '清晨六点，她在终点站的长椅上醒来。', 5.2]],
    scenes: [{ k: 'tunnel', light: [.5, 1], flood: [0, 1, .8], lin: { x: .5, h: .32 }, lu: { x: .5, h: .16 } }, { from: 4, k: 'dawn', lin: { x: .5, pose: 'bench' } }], cues: { lu: 0 }
  });
  def('confront', 'follow', {
    title: '叫住他', label: '叫住他', end: true, tag: '新生', edge: '叫住他', hint: '他欲言又止', memo: '你给了他开口的机会', pct: 52,
    lines: [['林夏', '陆沉！', 2.6], ['陆沉', '我是这条线的检修员。三年前，我没能把你拉出来。', 5.6], ['', '他递来一把钥匙。“最后一道闸门。”', 4.6], ['', '林夏转动钥匙。闸门之后，是一个有名字的站台。', 5.2], ['', '站名牌上写着：新生路。', 4]],
    scenes: [{ k: 'tunnel', light: .7, lin: { x: .5, h: .32 }, lu: { x: .5, h: .2 } }, { from: 3, k: 'dawn', sign: '新生路', lin: { x: .3, pose: 'stand', h: .46 } }], cues: { lu: 0 }
  });

  const children = {};
  order.forEach(id => { const n = nodes[id]; if (n.parent) (children[n.parent] = children[n.parent] || []).push(id); });
  const endings = order.filter(id => nodes[id].end);
  const chapters = ['序章', '第一章', '第二章', '第三章', '第四章', '终章'];

  const pathOf = id => { const p = []; for (let n = id; n; n = nodes[n].parent) p.unshift(n); return p; };
  const lineIdx = (id, t) => { const L = nodes[id].lines; let k = 0; for (let i = 0; i < L.length; i++) if (L[i].at <= t + 1e-6) k = i; return k; };

  /* 自由输入 → 走向。真实产品这里是大模型；Demo 用关键词兜底。 */
  const rules = {
    ride: { down: /下|出去|开门|看看|站台|去|走/, stay: /留|别|不|坐|等|怕|关|躲|短信/ },
    down: { trust: /信|跟|好|听|帮|赌|拉|说/, run: /跑|逃|骗|滚|报警|不信|假/ },
    stay: { call: /接|电话|号码|回|拨|听|谁/, smash: /砸|窗|跑|逃|踢|离开|冲|锤/ },
    trust: { log: /翻|日志|看|读|本/, ask: /问|谁|名字|身份|你是/ },
    run: { radio: /广播|听|左|声音|跟|走/, wait: /等|坐|歇|天亮|不动|停/ },
    call: { who: /谁|问|你是|为什么|怎么|说/, hang: /挂|断|不信|关|假/ },
    smash: { follow: /光|走|往前|出去|逃|跑|前/, back: /救|回|人|玻璃|帮/ },
    log: { tear: /撕|毁|烧|扔|不|改/, fill: /写|填|笔|签|自愿|名字/ },
    ask: { swap: /我替|我来|替你|我留|换/, refuse: /不|别|第三|拒|一起|跑/ },
    who: { trustSelf: /听|信|照|好|嗯|做/, decide: /自己|不听|我决定|不信|不要|不/ },
    follow: { pass: /走|过|无视|继续|不理|冲/, confront: /叫|喊|问|停|说|陆沉/ }
  };
  function interpret(gate, text) {
    const kids = children[gate], r = rules[gate]; let best = null, score = 0;
    for (const id of kids) { const m = text.match(new RegExp(r[id].source, 'g')); const s = m ? m.length : 0; if (s > score) { score = s; best = id; } }
    return best || kids[text.length % kids.length];
  }

  window.Story = { title: '末班地铁', nodes, order, children, endings, chapters, pathOf, lineIdx, interpret, siblings: id => { const p = nodes[id].parent; return p ? children[p] : []; } };
})();
