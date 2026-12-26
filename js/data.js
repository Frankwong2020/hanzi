// 字库：每个主题一组汉字。c=汉字 py=拼音 pic=图画 words=组词
// 新增汉字后需运行 `node tools/fetch-strokes.mjs` 更新笔画数据。
// 笔画数不超过这个数的字才要求“会写”（写星计入满星和等级）；笔画更多的字只要求会认，
// 写字是可选的挑战。依据：低年级“多认少写”，孩子手部精细动作跟不上笔画多的字。
window.HANZI_WRITE_MAX = 7;
// 个别字不按笔画数算：字条目里写 write: true（笔画多但课本要求会写，如 雨、是）或 write: false。
// core.js 和 profiles.js 都用这个函数，保证星星口径一致。
window.hanziMustWrite = function (c) {
  if (!window.hanziMustWrite.map) {
    window.hanziMustWrite.map = {};
    window.HANZI_THEMES.forEach(t => t.chars.forEach(x => { window.hanziMustWrite.map[x.c] = x; }));
  }
  const x = window.hanziMustWrite.map[c];
  if (x && typeof x.write === 'boolean') return x.write;
  const d = (window.HANZI_STROKES || {})[c];
  return !!(d && Array.isArray(d.strokes) && d.strokes.length <= window.HANZI_WRITE_MAX);
};

// 形近字分组：挑战模式里用来出更难的干扰项
window.HANZI_LOOKALIKE = [
  '日目田口', '大天人', '土十上', '木米果', '小少水', '月目耳', '石右左',
  '鸟马', '牛羊', '一二三', '八人', '云雨', '刀九', '七十', '山上', '火水',
  '爸爷', '妈奶姐妹', '哥歌', '红虹绿纸', '白日目', '跑跳路', '吃喝听',
  '春早星', '菜茶花草', '笔字学', '猫狗猴', '鸡鸭鸟', '雪雷电雨', '冰水沙海汤',
  '灯火', '钟锁', '床店病', '晚碗', '想怕', '睡看', '园包',
  '他你', '有右', '在左', '来米', '去云土', '不下', '好妈奶',
  '这还进', '那哪都', '个人今', '们门他你', '和秋', '也他', '都那', '会今个', '能熊', '可哥',
  '什十们', '么云', '谁说请谢', '哪那', '几九风', '怎想', '吗妈马呢', '呢吗', '对时', '起走',
  '叫听吃', '名多外', '明月日昨', '昨明时', '时明昨对', '候猴们', '点熊黑', '分刀八', '半羊', '后石右',
  '里田果黑', '中口虫', '出山', '回口四', '子字了', '朋月', '友有右发', '校桥', '课果',
  '本木米', '读卖话', '写字', '问门同', '开关', '关天开', '给纸红绿', '用月同', '买卖头', '卖买头读',
  '钱钟锁', '国园圆', '美羊', '英花草', '语话课读', '华花', '眼睡目', '嘴喝吃', '脸腿脚', '发友',
  '福礼', '饺饭饼校', '饼饭饺', '筷笔笑',
  '她他也', '自白目', '把爸', '从人', '因困回', '如好', '又文友', '太大天', '常带', '每海',
  '知和', '道这进', '欢对', '觉学', '得很', '诉话', '找我', '送关这', '低纸', '快慢',
  '旧日', '冷冰', '饿饭饺饼', '渴喝', '累男', '疼病', '困因回国', '间问门', '桌果', '椅桥',
  '窗穿空', '脱说', '醒酸', '裤裙袜', '毛手', '巾中', '布市右有', '线红绿给', '甜话', '苦草茶',
  '香春', '盐盘盒', '锅钟锁钱', '勺的', '树对', '林木森', '河可', '江红', '地他也', '晒西',
  '阳阴院', '气汽', '晴请', '市布', '场汤', '街行', '馆饭饺饼', '银钱锅锁', '机几', '骑椅',
  '百白', '千十', '零雷雪雨', '第弟', '双友对', '只口', '元云儿', '块筷', '岁多名', '周同用',
  '期棋明朋', '层云', '数教', '减冰', '算笔筷', '题是', '答合', '错钱针钟', '合答会个', '记话讲',
  '练红给', '考老', '试话讲', '唱喝吃', '棋期校', '诗时话', '讲进话', '故做', '运云这进', '动云运',
  '游泳', '泳游冰', '踢跑跳路', '打护指', '体本', '肚脸腿', '背肩', '生牛', '药花草茶', '工土上',
  '作做昨', '员圆', '界男', '东车乐', '西四', '向同问回', '京就', '省看', '村校对', '镇钱钟锁',
  '洲州', '欧歌', '网刚同', '脑脸腿脚', '视礼见福', '照点熊黑', '相想眼', '象兔', '狮师猫狗', '豹的',
  '鹰鹅鸭鸡', '鹅鸭鸡我', '蜂蝶蛇', '远近这还', '近远进这', '经红绿给', '正五', '刚网', '祝福礼视', '平半',
  '安字家', '祥羊祝福'
];

// 出题时不能和答案同时出现的字：填进组词的空格里也说得通，会造成一题两解
window.HANZI_AVOID = {
  '少': '小多大好', '多': '大少小好', '大': '小', '小': '少',
  '田': '土', '土': '水田', '人': '头', '目': '日月白眼', '眼': '目', '月': '明', '上': '下', '下': '上',
  '水': '茶汤', '雨': '雪', '雪': '雨', '鸟': '鸡鸭', '海': '水',
  '哥': '姐弟', '弟': '妹哥姐', '姐': '哥妹妈', '妹': '弟姐', '妈': '姐爸', '爸': '哥妈',
  '菜': '草', '茶': '花', '汤': '肉', '早': '晚', '晚': '早', '年': '春', '冬': '雪',
  '吃': '早晚', '爱': '红', '头': '黑白金黄红发', '发': '头', '脚': '足', '足': '脚', '朋': '友男女老', '友': '朋', '老': '爷奶男女大', '爷': '老', '奶': '老', '师': '友子',
  '做': '开买吃', '买': '卖', '美': '英中', '英': '语中华美', '腿': '脚', '本': '书', '书': '本',
  '脑': '视影', '视': '脑影', '亮': '光明', '写': '字', '字': '写', '黄': '金', '金': '黄', '店': '城'
};

// 字库扩到 500 字后补充的避让。和上面的表合并：同一个字的避让字取并集。
(function (extra) {
  Object.keys(extra).forEach(k => {
    window.HANZI_AVOID[k] = [...new Set((window.HANZI_AVOID[k] || '') + extra[k])].join('');
  });
})({
  '冷': '冬雪', '热': '夏火', '找': '看见', '阳': '日天', '日': '阳', '树': '木',
  '木': '树', '地': '星月', '杯': '茶喝', '喝': '杯', '茶': '杯', '巾': '裙',
  '线': '衣', '辣': '甜花', '盒': '饭菜', '饭': '盒', '院': '生药', '馆': '院行书',
  '行': '馆', '书': '馆', '银': '金', '金': '银', '骑': '马小白', '马': '骑',
  '机': '话脑', '话': '机', '楼': '城', '城': '楼', '甜': '糖', '糖': '甜',
  '月': '亮', '亮': '月球饼灯', '买': '袋', '袋': '买', '游': '泳', '打': '游针话球伞雷扫字',
  '元': '金国', '斤': '平', '双': '对', '百': '千万', '校': '期', '字': '信错',
  '指': '手', '医': '药'
});

// 全库扫描“看字找图”（选项是图）之后再补的一批避让，同样取并集。
(function (extra) {
  Object.keys(extra).forEach(k => {
    window.HANZI_AVOID[k] = [...new Set((window.HANZI_AVOID[k] || '') + extra[k])].join('');
  });
})({
  '说': '讲话', '话': '说', '喝': '汽', '骑': '赛', '冬': '冷', '夏': '热',
  '足': '球踢', '雨': '伞', '伞': '雨', '电': '灯雷视脑话', '灯': '电', '雷': '电',
  '医': '院', '院': '医', '机': '飞相', '老': '师', '师': '老', '银': '行',
  '行': '银', '球': '气地', '手': '双指', '水': '海', '雪': '冬', '日': '早',
  '心': '爱', '爱': '心', '米': '饭', '饭': '米', '钱': '元', '元': '钱',
  '想': '梦', '梦': '想', '少': '糖', '糖': '少多', '圆': '红黄蓝绿白黑紫土零', '红': '圆',
  '人': '爸妈哥姐弟妹爷奶老工警兵师做子', '本': '馆', '馆': '本', '春': '年', '叶': '秋', '秋': '叶',
  '病': '疼', '疼': '病', '跳': '舞', '舞': '跳', '睡': '床', '床': '睡',
  '包': '袋', '数': '算', '算': '数'
});

window.HANZI_THEMES = [
  {
    id: 'numbers', name: '数字王国', icon: '🔢', color: '#ff8a5c',
    chars: [
      { c: '一', py: 'yī', pic: '1️⃣', words: ['一个', '一起'] },
      { c: '二', py: 'èr', pic: '2️⃣', words: ['二月', '十二'] },
      { c: '三', py: 'sān', pic: '3️⃣', words: ['三个', '三月'] },
      { c: '四', py: 'sì', pic: '4️⃣', words: ['四个', '四季'] },
      { c: '五', py: 'wǔ', pic: '5️⃣', words: ['五个', '五星'] },
      { c: '六', py: 'liù', pic: '6️⃣', words: ['六个', '六月'] },
      { c: '七', py: 'qī', pic: '7️⃣', words: ['七个', '七天'] },
      { c: '八', py: 'bā', pic: '8️⃣', words: ['八个', '八月'] },
      { c: '九', py: 'jiǔ', pic: '9️⃣', words: ['九个', '九月'] },
      { c: '十', py: 'shí', pic: '🔟', words: ['十个', '十月'] }
    ]
  },
  {
    id: 'earth', name: '山川大地', icon: '⛰️', color: '#5cb85c',
    chars: [
      { c: '日', py: 'rì', pic: '☀️', words: ['日出', '生日'] },
      { c: '月', py: 'yuè', pic: '🌙', words: ['月亮', '月光'] },
      { c: '山', py: 'shān', pic: '⛰️', words: ['大山', '山上'] },
      { c: '水', py: 'shuǐ', pic: '💧', words: ['喝水', '水果'] },
      { c: '火', py: 'huǒ', pic: '🔥', words: ['大火', '火车'] },
      { c: '土', py: 'tǔ', pic: '🟤', words: ['泥土', '土地'] },
      { c: '石', py: 'shí', pic: '🪨', words: ['石头', '石子'] },
      { c: '田', py: 'tián', pic: '🌾', words: ['田地', '水田'] }
    ]
  },
  {
    id: 'nature', name: '天气花草', icon: '🌈', color: '#4aa8e8',
    chars: [
      { c: '天', py: 'tiān', pic: '🌤️', words: ['天空', '今天'] },
      { c: '云', py: 'yún', pic: '☁️', words: ['白云', '云朵'] },
      { c: '雨', py: 'yǔ', pic: '🌧️', words: ['下雨', '雨伞'], write: true },
      { c: '风', py: 'fēng', pic: '🌬️', words: ['大风', '风车'] },
      { c: '木', py: 'mù', pic: '🌳', words: ['木头', '树木'] },
      { c: '花', py: 'huā', pic: '🌸', words: ['花朵', '红花'] },
      { c: '草', py: 'cǎo', pic: '🌿', words: ['小草', '草地'] },
      { c: '果', py: 'guǒ', pic: '🍎', words: ['水果', '果子'], write: true }
    ]
  },
  {
    id: 'body', name: '我的身体', icon: '🧒', color: '#f06292',
    chars: [
      { c: '人', py: 'rén', pic: '🧑', words: ['大人', '人们'] },
      { c: '口', py: 'kǒu', pic: '👄', words: ['口水', '门口'] },
      { c: '手', py: 'shǒu', pic: '✋', words: ['小手', '手指'] },
      { c: '耳', py: 'ěr', pic: '👂', words: ['耳朵', '木耳'] },
      { c: '目', py: 'mù', pic: '👁️', words: ['目光', '耳目'] },
      { c: '足', py: 'zú', pic: '🦶', words: ['足球', '足迹'] },
      { c: '心', py: 'xīn', pic: '❤️', words: ['开心', '小心'] },
      { c: '头', py: 'tóu', pic: '🙆', words: ['头发', '点头'] }
    ]
  },
  {
    id: 'animals', name: '动物朋友', icon: '🐼', color: '#b07cd8',
    chars: [
      { c: '马', py: 'mǎ', pic: '🐴', words: ['小马', '木马'] },
      { c: '牛', py: 'niú', pic: '🐮', words: ['小牛', '牛奶'] },
      { c: '羊', py: 'yáng', pic: '🐑', words: ['小羊', '山羊'] },
      { c: '鸟', py: 'niǎo', pic: '🐦', words: ['小鸟', '鸟儿'] },
      { c: '鱼', py: 'yú', pic: '🐟', words: ['小鱼', '金鱼'], write: true },
      { c: '虫', py: 'chóng', pic: '🐛', words: ['小虫', '虫子'] },
      { c: '龙', py: 'lóng', pic: '🐉', words: ['恐龙', '龙舟'] },
      { c: '虎', py: 'hǔ', pic: '🐯', words: ['老虎', '虎牙'] }
    ]
  },
  {
    id: 'space', name: '大小方位', icon: '🧭', color: '#f0a830',
    chars: [
      { c: '大', py: 'dà', pic: '🐘', words: ['大人', '大小'] },
      { c: '小', py: 'xiǎo', pic: '🐜', words: ['小虫', '大小'] },
      { c: '上', py: 'shàng', pic: '⬆️', words: ['上面', '上山'] },
      { c: '下', py: 'xià', pic: '⬇️', words: ['下面', '下雨'] },
      { c: '左', py: 'zuǒ', pic: '⬅️', words: ['左手', '左边'] },
      { c: '右', py: 'yòu', pic: '➡️', words: ['右手', '右边'] },
      { c: '多', py: 'duō', pic: '🍬🍬🍬🍬', words: ['很多', '多少'] },
      { c: '少', py: 'shǎo', pic: '🍬', words: ['很少', '多少'] }
    ]
  },
  {
    id: 'life', name: '生活小屋', icon: '🏠', color: '#26b5a5',
    chars: [
      { c: '门', py: 'mén', pic: '🚪', words: ['大门', '开门'] },
      { c: '车', py: 'chē', pic: '🚗', words: ['汽车', '火车'] },
      { c: '刀', py: 'dāo', pic: '🔪', words: ['小刀', '刀子'] },
      { c: '衣', py: 'yī', pic: '👕', words: ['衣服', '上衣'] },
      { c: '书', py: 'shū', pic: '📖', words: ['看书', '书包'] },
      { c: '米', py: 'mǐ', pic: '🍚', words: ['大米', '米饭'] },
      { c: '瓜', py: 'guā', pic: '🍉', words: ['西瓜', '瓜子'] },
      { c: '家', py: 'jiā', pic: '🏠', words: ['回家', '大家'] }
    ]
  },

  // ===== 第二世界 =====
  {
    // 最常用的“小帮手字”：没法配图，靠听音、听词和句子来学（程序按配图数量自动决定出不出看图类的题）
    id: 'helpers', name: '小帮手字', icon: '🧩', color: '#5b8def',
    chars: [
      { c: '我', py: 'wǒ', words: ['我们', '我的'] },
      { c: '你', py: 'nǐ', words: ['你们', '你好'] },
      { c: '他', py: 'tā', words: ['他们', '他的'] },
      { c: '的', py: 'de', words: ['我的', '好的'], say: '的。我的，你的，他的。', write: true },
      { c: '是', py: 'shì', words: ['不是', '是的'], say: '是。是不是的是。', write: true },
      { c: '不', py: 'bù', words: ['不要', '不是'] },
      { c: '有', py: 'yǒu', words: ['没有', '有人'] },
      { c: '在', py: 'zài', words: ['现在', '在家'] },
      { c: '好', py: 'hǎo', words: ['你好', '好的'] },
      { c: '来', py: 'lái', words: ['回来', '过来'] },
      { c: '去', py: 'qù', words: ['出去', '回去'] },
      { c: '了', py: 'le', words: ['好了', '来了'], say: '了。好了，来了。' }
    ]
  },
  {
    id: 'family', name: '亲爱的家人', icon: '👨‍👩‍👧', color: '#ef6c57',
    chars: [
      { c: '爸', py: 'bà', pic: '👨', words: ['爸爸', '爸妈'] },
      { c: '妈', py: 'mā', pic: '👩', words: ['妈妈', '爸妈'] },
      { c: '哥', py: 'gē', pic: '👦', words: ['哥哥', '大哥'] },
      { c: '姐', py: 'jiě', pic: '👧', words: ['姐姐', '大姐'] },
      { c: '弟', py: 'dì', pic: '🧒', words: ['弟弟', '小弟'] },
      { c: '妹', py: 'mèi', pic: '👶', words: ['妹妹', '小妹'] },
      { c: '爷', py: 'yé', pic: '👴', words: ['爷爷', '大爷'] },
      { c: '奶', py: 'nǎi', pic: '👵', words: ['奶奶', '牛奶'], blank: '奶奶' } // 图是奶奶，填空不能用“牛奶”
    ]
  },
  {
    id: 'colors', name: '彩色世界', icon: '🎨', color: '#8e6bd6',
    chars: [
      { c: '红', py: 'hóng', pic: '🔴', words: ['红色', '红花'] },
      { c: '黄', py: 'huáng', pic: '🟡', words: ['黄色', '黄瓜'] },
      { c: '蓝', py: 'lán', pic: '🔵', words: ['蓝色', '蓝天'] },
      { c: '绿', py: 'lǜ', pic: '🟢', words: ['绿色', '绿叶'] },
      { c: '白', py: 'bái', pic: '⚪', words: ['白色', '白云'] },
      { c: '黑', py: 'hēi', pic: '⚫', words: ['黑色', '黑夜'] },
      { c: '紫', py: 'zǐ', pic: '🟣', words: ['紫色', '紫菜'] },
      { c: '金', py: 'jīn', pic: '🥇', words: ['金牌', '金色'] }
    ]
  },
  {
    id: 'actions', name: '动一动', icon: '🏃', color: '#2e9bd6',
    chars: [
      { c: '走', py: 'zǒu', pic: '🚶', words: ['走路', '行走'] },
      { c: '跑', py: 'pǎo', pic: '🏃', words: ['跑步', '赛跑'] },
      { c: '跳', py: 'tiào', pic: '🦘', words: ['跳高', '跳舞'] },
      { c: '看', py: 'kàn', pic: '👀', words: ['看见', '看书'] },
      { c: '听', py: 'tīng', pic: '🎧', words: ['听歌', '好听'] },
      { c: '说', py: 'shuō', pic: '🗣️', words: ['说话', '听说'] },
      { c: '吃', py: 'chī', pic: '🍽️', words: ['吃饭', '好吃'] },
      { c: '喝', py: 'hē', pic: '🥤', words: ['喝水', '喝茶'] }
    ]
  },
  {
    id: 'seasons', name: '四季时光', icon: '🍂', color: '#e0902b',
    chars: [
      { c: '春', py: 'chūn', pic: '🌱', words: ['春天', '春风'] },
      { c: '夏', py: 'xià', pic: '🏖️', words: ['夏天', '夏日'] },
      { c: '秋', py: 'qiū', pic: '🍂', words: ['秋天', '秋风'] },
      { c: '冬', py: 'dōng', pic: '⛄', words: ['冬天', '冬瓜'] },
      { c: '早', py: 'zǎo', pic: '🌅', words: ['早上', '早饭'] },
      { c: '晚', py: 'wǎn', pic: '🌃', words: ['晚上', '晚饭'] },
      { c: '年', py: 'nián', pic: '🧧', words: ['新年', '过年'] },
      { c: '星', py: 'xīng', pic: '⭐', words: ['星星', '明星'] }
    ]
  },
  {
    id: 'food', name: '美食小馆', icon: '🍜', color: '#d9534f',
    chars: [
      { c: '饭', py: 'fàn', pic: '🍛', words: ['米饭', '吃饭'] },
      { c: '面', py: 'miàn', pic: '🍜', words: ['面条', '面包'] },
      { c: '菜', py: 'cài', pic: '🥬', words: ['青菜', '白菜'] },
      { c: '肉', py: 'ròu', pic: '🥩', words: ['牛肉', '羊肉'] },
      { c: '蛋', py: 'dàn', pic: '🥚', words: ['鸡蛋', '蛋糕'] },
      { c: '茶', py: 'chá', pic: '🍵', words: ['红茶', '喝茶'] },
      { c: '糖', py: 'táng', pic: '🍭', words: ['糖果', '白糖'] },
      { c: '汤', py: 'tāng', pic: '🍲', words: ['鱼汤', '喝汤'] }
    ]
  },
  {
    id: 'school', name: '快乐学堂', icon: '🎒', color: '#3aa76d',
    chars: [
      { c: '笔', py: 'bǐ', pic: '✏️', words: ['铅笔', '毛笔'] },
      { c: '纸', py: 'zhǐ', pic: '📄', words: ['白纸', '报纸'] },
      { c: '画', py: 'huà', pic: '🎨', words: ['画画', '图画'] },
      { c: '歌', py: 'gē', pic: '🎤', words: ['唱歌', '儿歌'] },
      { c: '球', py: 'qiú', pic: '⚽', words: ['足球', '皮球'] },
      { c: '包', py: 'bāo', pic: '🎒', words: ['书包', '面包'] },
      { c: '学', py: 'xué', pic: '🎓', words: ['学习', '上学'], write: true },
      { c: '字', py: 'zì', pic: '✍️', words: ['写字', '汉字'] }
    ]
  },

  // ===== 第三世界 =====
  {
    id: 'animals2', name: '动物乐园', icon: '🐵', color: '#a9744f',
    chars: [
      { c: '猫', py: 'māo', pic: '🐱', words: ['小猫', '花猫'] },
      { c: '狗', py: 'gǒu', pic: '🐶', words: ['小狗', '黄狗'] },
      { c: '鸡', py: 'jī', pic: '🐔', words: ['公鸡', '小鸡'] },
      { c: '鸭', py: 'yā', pic: '🦆', words: ['鸭子', '小鸭'] },
      { c: '兔', py: 'tù', pic: '🐰', words: ['兔子', '白兔'] },
      { c: '猴', py: 'hóu', pic: '🐵', words: ['猴子', '小猴'] },
      { c: '熊', py: 'xióng', pic: '🐻', words: ['小熊', '熊猫'] },
      { c: '蛇', py: 'shé', pic: '🐍', words: ['小蛇', '毒蛇'] }
    ]
  },
  {
    id: 'travel', name: '出门旅行', icon: '🚢', color: '#3f88c5',
    chars: [
      { c: '船', py: 'chuán', pic: '🚢', words: ['轮船', '小船'] },
      { c: '飞', py: 'fēi', pic: '✈️', words: ['飞机', '飞鸟'] },
      { c: '路', py: 'lù', pic: '🛣️', words: ['马路', '走路'] },
      { c: '桥', py: 'qiáo', pic: '🌉', words: ['大桥', '小桥'] },
      { c: '城', py: 'chéng', pic: '🏙️', words: ['城市', '长城'] },
      { c: '店', py: 'diàn', pic: '🏪', words: ['商店', '书店'] },
      { c: '园', py: 'yuán', pic: '🎡', words: ['公园', '花园'] },
      { c: '海', py: 'hǎi', pic: '🌊', words: ['大海', '海水'] }
    ]
  },
  {
    id: 'feelings', name: '心情日记', icon: '😄', color: '#e86a92',
    chars: [
      { c: '笑', py: 'xiào', pic: '😄', words: ['微笑', '笑话'] },
      { c: '哭', py: 'kū', pic: '😭', words: ['大哭', '哭声'] },
      { c: '爱', py: 'ài', pic: '💕', words: ['爱心', '可爱'] },
      { c: '怕', py: 'pà', pic: '😨', words: ['害怕', '可怕'] },
      { c: '想', py: 'xiǎng', pic: '🤔', words: ['想法', '想念'] },
      { c: '睡', py: 'shuì', pic: '😴', words: ['睡觉', '午睡'] },
      { c: '病', py: 'bìng', pic: '🤒', words: ['生病', '看病'] },
      { c: '梦', py: 'mèng', pic: '💭', words: ['做梦', '梦想'] }
    ]
  },
  {
    id: 'weather2', name: '奇妙自然', icon: '❄️', color: '#4bb3c4',
    chars: [
      { c: '雪', py: 'xuě', pic: '❄️', words: ['下雪', '雪花'] },
      { c: '电', py: 'diàn', pic: '⚡', words: ['电灯', '闪电'] },
      { c: '雷', py: 'léi', pic: '🌩️', words: ['打雷', '雷声'] },
      { c: '虹', py: 'hóng', pic: '🌈', words: ['彩虹', '虹桥'] },
      { c: '冰', py: 'bīng', pic: '🧊', words: ['冰块', '冰山'] },
      { c: '沙', py: 'shā', pic: '🏜️', words: ['沙子', '沙漠'] },
      { c: '岛', py: 'dǎo', pic: '🏝️', words: ['小岛', '海岛'] },
      { c: '叶', py: 'yè', pic: '🍃', words: ['树叶', '叶子'] }
    ]
  },
  {
    id: 'things', name: '家里的东西', icon: '💡', color: '#7a8b3c',
    chars: [
      { c: '灯', py: 'dēng', pic: '💡', words: ['电灯', '台灯'] },
      { c: '钟', py: 'zhōng', pic: '🕰️', words: ['闹钟', '钟表'] },
      { c: '床', py: 'chuáng', pic: '🛏️', words: ['大床', '起床'] },
      { c: '伞', py: 'sǎn', pic: '☂️', words: ['雨伞', '打伞'] },
      { c: '锁', py: 'suǒ', pic: '🔒', words: ['门锁', '开锁'] },
      { c: '碗', py: 'wǎn', pic: '🥣', words: ['饭碗', '大碗'] },
      { c: '鞋', py: 'xié', pic: '👟', words: ['鞋子', '皮鞋'] },
      { c: '帽', py: 'mào', pic: '🧢', words: ['帽子', '草帽'] }
    ]
  },

  // ===== 交流岛：说话天天用的高频字（多数配不了图，靠听音、听词和句子来学） =====
  {
    id: 'helpers2', name: '小帮手字二', icon: '🧲', color: '#5b8def',
    chars: [
      { c: '这', py: 'zhè', words: ['这个', '这里'] },
      { c: '那', py: 'nà', words: ['那个', '那里'] },
      { c: '个', py: 'gè', words: ['一个', '几个'] },
      { c: '们', py: 'men', words: ['我们', '他们'] },
      { c: '和', py: 'hé', words: ['和好', '和平'], say: '和。我和你的和。' },
      { c: '也', py: 'yě', words: ['也是', '也许'] },
      { c: '都', py: 'dōu', words: ['都是', '全都'] },
      { c: '很', py: 'hěn', words: ['很多', '很好'] }
    ]
  },
  {
    id: 'can', name: '能干的字', icon: '💪', color: '#e07b39',
    chars: [
      { c: '要', py: 'yào', words: ['想要', '不要'] },
      { c: '会', py: 'huì', words: ['学会', '不会'] },
      { c: '能', py: 'néng', words: ['能干', '不能'] },
      { c: '可', py: 'kě', words: ['可以', '可爱'] },
      { c: '以', py: 'yǐ', words: ['可以', '以后'] },
      { c: '就', py: 'jiù', words: ['就是', '就要'] },
      { c: '还', py: 'hái', words: ['还有', '还是'] },
      { c: '没', py: 'méi', words: ['没有', '没事'] }
    ]
  },
  {
    id: 'ask', name: '问一问', icon: '❓', color: '#8e6bd6',
    chars: [
      { c: '什', py: 'shén', words: ['什么', '为什么'] },
      { c: '么', py: 'me', words: ['什么', '怎么'] },
      { c: '谁', py: 'shéi', words: ['是谁', '谁的'], say: '谁。你是谁的谁。' },
      { c: '哪', py: 'nǎ', words: ['哪里', '哪个'], say: '哪。你要去哪里的哪。' },
      { c: '几', py: 'jǐ', words: ['几个', '几岁'] },
      { c: '怎', py: 'zěn', words: ['怎么', '怎样'] },
      { c: '吗', py: 'ma', words: ['好吗', '是吗'] },
      { c: '呢', py: 'ne', words: ['你呢', '我呢'], say: '呢。你呢，他呢。' }
    ]
  },
  {
    id: 'polite', name: '有礼貌', icon: '🙏', color: '#3aa76d',
    chars: [
      { c: '请', py: 'qǐng', words: ['请问', '请坐'] },
      { c: '谢', py: 'xiè', words: ['谢谢', '感谢'] },
      { c: '对', py: 'duì', words: ['对不起', '不对'] },
      { c: '起', py: 'qǐ', words: ['起床', '一起'] },
      { c: '再', py: 'zài', words: ['再见', '再来'] },
      { c: '见', py: 'jiàn', words: ['看见', '再见'] },
      { c: '叫', py: 'jiào', words: ['叫做', '大叫'] },
      { c: '名', py: 'míng', words: ['名字', '有名'] }
    ]
  },
  {
    id: 'time2', name: '今天明天', icon: '⏰', color: '#d9534f',
    chars: [
      { c: '今', py: 'jīn', words: ['今天', '今年'] },
      { c: '明', py: 'míng', words: ['明天', '明白'] },
      { c: '昨', py: 'zuó', words: ['昨天', '昨晚'] },
      { c: '时', py: 'shí', words: ['时间', '小时'] },
      { c: '候', py: 'hòu', words: ['时候', '等候'] },
      { c: '点', py: 'diǎn', words: ['几点', '一点'] },
      { c: '分', py: 'fēn', words: ['分钟', '分开'] },
      { c: '半', py: 'bàn', words: ['一半', '半天'] }
    ]
  },
  {
    id: 'where', name: '里里外外', icon: '📍', color: '#2e9bd6',
    chars: [
      { c: '前', py: 'qián', words: ['前面', '以前'] },
      { c: '后', py: 'hòu', words: ['后面', '以后'] },
      { c: '里', py: 'lǐ', words: ['里面', '家里'] },
      { c: '外', py: 'wài', words: ['外面', '外婆'] },
      { c: '中', py: 'zhōng', words: ['中文', '中间'] },
      { c: '出', py: 'chū', words: ['出去', '出门'] },
      { c: '进', py: 'jìn', words: ['进来', '进去'] },
      { c: '回', py: 'huí', words: ['回家', '回来'] }
    ]
  },

  // ===== 生活岛：在美国的华人家庭生活里用得上的字 =====
  {
    id: 'people', name: '身边的人', icon: '🧑‍🤝‍🧑', color: '#ef6c57',
    chars: [
      { c: '男', py: 'nán', words: ['男孩', '男生'] },
      { c: '女', py: 'nǚ', words: ['女孩', '女生'] },
      { c: '子', py: 'zǐ', pic: '🤴', words: ['王子', '孩子'] },
      { c: '儿', py: 'ér', words: ['儿子', '儿歌'] },
      { c: '朋', py: 'péng', words: ['朋友', '小朋友'] },
      { c: '友', py: 'yǒu', pic: '🤝', words: ['朋友', '友好'] },
      { c: '老', py: 'lǎo', pic: '🧓', words: ['老人', '老师'] },
      { c: '师', py: 'shī', pic: '👩‍🏫', words: ['老师', '厨师'] }
    ]
  },
  {
    id: 'school2', name: '上学去', icon: '🏫', color: '#3f88c5',
    chars: [
      { c: '校', py: 'xiào', pic: '🏫', words: ['学校', '校车'] },
      { c: '班', py: 'bān', words: ['班级', '上班'] },
      { c: '同', py: 'tóng', words: ['同学', '不同'] },
      { c: '课', py: 'kè', words: ['上课', '下课'] },
      { c: '本', py: 'běn', pic: '📓', words: ['本子', '书本'] },
      { c: '读', py: 'dú', words: ['读书', '朗读'] },
      { c: '写', py: 'xiě', pic: '📝', words: ['写字', '听写'] },
      { c: '问', py: 'wèn', pic: '❓', words: ['问题', '请问'] }
    ]
  },
  {
    id: 'doing', name: '做事情', icon: '🛠️', color: '#7a8b3c',
    chars: [
      { c: '开', py: 'kāi', words: ['开门', '开心'] },
      { c: '关', py: 'guān', words: ['关门', '关心'] },
      { c: '给', py: 'gěi', words: ['送给', '交给'] },
      { c: '做', py: 'zuò', pic: '👩‍🍳', words: ['做饭', '做梦'] },
      { c: '用', py: 'yòng', words: ['用力', '不用'] },
      { c: '买', py: 'mǎi', pic: '🛒', words: ['买东西', '买菜'] },
      { c: '卖', py: 'mài', words: ['卖东西', '卖菜'] },
      { c: '钱', py: 'qián', pic: '💰', words: ['零钱', '钱包'] }
    ]
  },
  {
    id: 'country', name: '中国和美国', icon: '🌏', color: '#26b5a5',
    chars: [
      { c: '国', py: 'guó', words: ['中国', '美国'] },
      { c: '美', py: 'měi', pic: '🗽', words: ['美国', '美丽'] },
      { c: '英', py: 'yīng', pic: '🔤', words: ['英文', '英语'] },
      { c: '文', py: 'wén', words: ['中文', '英文'] },
      { c: '语', py: 'yǔ', words: ['英语', '汉语'] },
      { c: '话', py: 'huà', pic: '📞', words: ['电话', '说话'] },
      { c: '华', py: 'huá', words: ['华人', '中华'] },
      { c: '州', py: 'zhōu', words: ['加州', '广州'] }
    ]
  },
  {
    id: 'face', name: '我的脸和脚', icon: '😀', color: '#e86a92',
    chars: [
      { c: '眼', py: 'yǎn', words: ['眼睛', '眼镜'] },
      { c: '鼻', py: 'bí', pic: '👃', words: ['鼻子', '鼻涕'] },
      { c: '嘴', py: 'zuǐ', words: ['嘴巴', '张嘴'] },
      { c: '牙', py: 'yá', pic: '🦷', words: ['牙齿', '刷牙'] },
      { c: '脸', py: 'liǎn', words: ['洗脸', '笑脸'] },
      { c: '腿', py: 'tuǐ', pic: '🦵', words: ['大腿', '鸡腿'] },
      { c: '脚', py: 'jiǎo', pic: '👣', words: ['脚印', '脚丫'] },
      { c: '发', py: 'fà', pic: '💇', words: ['头发', '理发'] }
    ]
  },
  {
    id: 'feast', name: '过节啦', icon: '🏮', color: '#d94f3d',
    chars: [
      { c: '节', py: 'jié', words: ['节日', '过节'] },
      { c: '福', py: 'fú', words: ['幸福', '福气'] },
      { c: '礼', py: 'lǐ', pic: '🎁', words: ['礼物', '礼貌'] },
      { c: '饺', py: 'jiǎo', pic: '🥟', words: ['饺子', '水饺'] },
      { c: '饼', py: 'bǐng', pic: '🍪', words: ['饼干', '月饼'] },
      { c: '筷', py: 'kuài', pic: '🥢', words: ['筷子', '碗筷'] },
      { c: '圆', py: 'yuán', pic: '⭕', words: ['圆形', '团圆'] },
      { c: '乐', py: 'lè', words: ['快乐', '欢乐'] }
    ]
  },

  // ===== 表达岛：把话说完整要用的字（因为、所以、最、太、知道、喜欢……） =====
  {
    id: 'helpers3', name: '小帮手字三', icon: '🔗', color: '#5b8def',
    chars: [
      { c: '她', py: 'tā', words: ['她们', '她的'], say: '她。女字旁的她，女孩子的她。' },
      { c: '它', py: 'tā', words: ['它们', '它的'], say: '它。小动物的它，宝盖头的它。' },
      { c: '自', py: 'zì', words: ['自己', '自行车'] },
      { c: '己', py: 'jǐ', words: ['自己', '我自己'] },
      { c: '把', py: 'bǎ', words: ['把手', '一把'] },
      { c: '被', py: 'bèi', words: ['被子', '棉被'] },
      { c: '让', py: 'ràng', words: ['让开', '让一让'] },
      { c: '从', py: 'cóng', words: ['从前', '从小'] }
    ]
  },
  {
    id: 'link', name: '连起来说', icon: '➰', color: '#e07b39',
    chars: [
      { c: '因', py: 'yīn', words: ['因为', '原因'] },
      { c: '为', py: 'wèi', words: ['为什么', '因为'] },
      { c: '所', py: 'suǒ', words: ['所以', '厕所'] },
      { c: '但', py: 'dàn', words: ['但是', '不但'] },
      { c: '如', py: 'rú', words: ['如果', '比如'] },
      { c: '才', py: 'cái', words: ['刚才', '天才'] },
      { c: '又', py: 'yòu', words: ['又来', '又是'], say: '又。又大又圆的又。' },
      { c: '更', py: 'gèng', words: ['更好', '更多'] }
    ]
  },
  {
    id: 'degree', name: '有多少', icon: '📏', color: '#8e6bd6',
    chars: [
      { c: '最', py: 'zuì', words: ['最好', '最后'] },
      { c: '太', py: 'tài', words: ['太阳', '太好了'] },
      { c: '真', py: 'zhēn', words: ['真的', '认真'], say: '真，认真的真。' },
      { c: '非', py: 'fēi', words: ['非常', '非洲'] },
      { c: '常', py: 'cháng', words: ['经常', '常常'] },
      { c: '些', py: 'xiē', words: ['一些', '这些'] },
      { c: '每', py: 'měi', words: ['每天', '每个'] },
      { c: '特', py: 'tè', words: ['特别', '特点'] }
    ]
  },
  {
    id: 'verb1', name: '心里的话', icon: '💭', color: '#3aa76d',
    chars: [
      { c: '知', py: 'zhī', words: ['知道', '知识'] },
      { c: '道', py: 'dào', words: ['道路', '知道'] },
      { c: '喜', py: 'xǐ', words: ['喜欢', '恭喜'] },
      { c: '欢', py: 'huān', words: ['欢迎', '喜欢'] },
      { c: '觉', py: 'jué', words: ['觉得', '感觉'] },
      { c: '得', py: 'de', words: ['记得', '觉得'], say: '得。跑得快的得。' },
      { c: '告', py: 'gào', words: ['告诉', '广告'] },
      { c: '诉', py: 'sù', words: ['告诉', '诉说'] }
    ]
  },
  {
    id: 'verb2', name: '动动手', icon: '🤲', color: '#d9534f',
    chars: [
      { c: '拿', py: 'ná', words: ['拿走', '拿来'] },
      { c: '放', py: 'fàng', words: ['放学', '放下'] },
      { c: '找', py: 'zhǎo', pic: '🔍', words: ['找到', '找一找'] },
      { c: '帮', py: 'bāng', words: ['帮助', '帮忙'] },
      { c: '接', py: 'jiē', words: ['接球', '接着'] },
      { c: '送', py: 'sòng', words: ['送给', '接送'] },
      { c: '带', py: 'dài', words: ['带来', '鞋带'] },
      { c: '换', py: 'huàn', words: ['交换', '换衣服'] }
    ]
  },
  {
    id: 'state', name: '比一比', icon: '⚖️', color: '#2e9bd6',
    chars: [
      { c: '高', py: 'gāo', words: ['高兴', '长高'] },
      { c: '低', py: 'dī', words: ['低头', '高低'] },
      { c: '长', py: 'cháng', words: ['长短', '很长'] },
      { c: '短', py: 'duǎn', words: ['短裤', '长短'] },
      { c: '快', py: 'kuài', words: ['快乐', '很快'] },
      { c: '慢', py: 'màn', pic: '🐢', words: ['很慢', '慢慢'] },
      { c: '新', py: 'xīn', words: ['新年', '新衣服'] },
      { c: '旧', py: 'jiù', words: ['旧书', '旧衣服'] }
    ]
  },
  {
    id: 'feel2', name: '身体的感觉', icon: '🌡️', color: '#ef6c57',
    chars: [
      { c: '冷', py: 'lěng', pic: '🥶', words: ['冷天', '好冷'] },
      { c: '热', py: 'rè', pic: '🥵', words: ['热天', '热水'] },
      { c: '饿', py: 'è', words: ['肚子饿', '饿了'] },
      { c: '渴', py: 'kě', words: ['口渴', '渴了'] },
      { c: '累', py: 'lèi', words: ['很累', '累了'] },
      { c: '忙', py: 'máng', words: ['帮忙', '很忙'] },
      { c: '疼', py: 'téng', pic: '🤕', words: ['头疼', '肚子疼'] },
      { c: '困', py: 'kùn', words: ['很困', '困了'] }
    ]
  },

  // ===== 家园岛：家里、厨房、街上、天气，身边看得见的东西 =====
  {
    id: 'house', name: '我的家里', icon: '🏡', color: '#3f88c5',
    chars: [
      { c: '房', py: 'fáng', words: ['房子', '厨房'] },
      { c: '间', py: 'jiān', words: ['房间', '时间'] },
      { c: '屋', py: 'wū', words: ['屋子', '屋顶'] },
      { c: '楼', py: 'lóu', pic: '🏢', words: ['大楼', '楼上'] },
      { c: '桌', py: 'zhuō', words: ['桌子', '书桌'] },
      { c: '椅', py: 'yǐ', pic: '🪑', words: ['椅子', '桌椅'] },
      { c: '窗', py: 'chuāng', words: ['窗户', '窗外'] },
      { c: '墙', py: 'qiáng', words: ['墙上', '围墙'] }
    ]
  },
  {
    id: 'daily', name: '每天要做的事', icon: '🧼', color: '#7a8b3c',
    chars: [
      { c: '洗', py: 'xǐ', words: ['洗手', '洗脸'] },
      { c: '刷', py: 'shuā', words: ['刷牙', '牙刷'] },
      { c: '穿', py: 'chuān', words: ['穿衣服', '穿鞋'] },
      { c: '脱', py: 'tuō', words: ['脱鞋', '脱衣服'] },
      { c: '醒', py: 'xǐng', words: ['睡醒', '醒来'] },
      { c: '扫', py: 'sǎo', pic: '🧹', words: ['打扫', '扫地'] },
      { c: '擦', py: 'cā', words: ['擦桌子', '擦手'] },
      { c: '澡', py: 'zǎo', pic: '🛁', words: ['洗澡', '泡澡'] }
    ]
  },
  {
    id: 'clothes', name: '穿什么', icon: '👗', color: '#26b5a5',
    chars: [
      { c: '裤', py: 'kù', pic: '👖', words: ['裤子', '短裤'] },
      { c: '裙', py: 'qún', pic: '👗', words: ['裙子', '长裙'] },
      { c: '袜', py: 'wà', pic: '🧦', words: ['袜子', '长袜'] },
      { c: '袋', py: 'dài', pic: '🛍️', words: ['袋子', '口袋'] },
      { c: '毛', py: 'máo', words: ['毛衣', '羊毛'] },
      { c: '巾', py: 'jīn', pic: '🧣', words: ['围巾', '毛巾'] },
      { c: '布', py: 'bù', words: ['布娃娃', '桌布'] },
      { c: '线', py: 'xiàn', pic: '🧶', words: ['毛线', '直线'] }
    ]
  },
  {
    id: 'taste', name: '什么味道', icon: '👅', color: '#e86a92',
    chars: [
      { c: '酸', py: 'suān', words: ['酸奶', '很酸'] },
      { c: '甜', py: 'tián', pic: '🍰', words: ['甜点', '甜甜圈'] },
      { c: '苦', py: 'kǔ', words: ['苦瓜', '很苦'] },
      { c: '辣', py: 'là', pic: '🌶️', words: ['辣椒', '很辣'] },
      { c: '咸', py: 'xián', words: ['咸菜', '很咸'] },
      { c: '香', py: 'xiāng', words: ['香蕉', '香味'] },
      { c: '盐', py: 'yán', pic: '🧂', words: ['食盐', '盐水'] },
      { c: '油', py: 'yóu', pic: '⛽', words: ['加油', '酱油'] }
    ]
  },
  {
    id: 'kitchen', name: '厨房里', icon: '🍳', color: '#d94f3d',
    chars: [
      { c: '锅', py: 'guō', pic: '🍳', words: ['平底锅', '火锅'] },
      { c: '勺', py: 'sháo', pic: '🥄', words: ['勺子', '汤勺'] },
      { c: '盘', py: 'pán', words: ['盘子', '果盘'] },
      { c: '杯', py: 'bēi', pic: '☕', words: ['杯子', '水杯'] },
      { c: '瓶', py: 'píng', pic: '🍼', words: ['奶瓶', '瓶子'] },
      { c: '叉', py: 'chā', words: ['叉子', '刀叉'] },
      { c: '壶', py: 'hú', words: ['水壶', '茶壶'] },
      { c: '盒', py: 'hé', pic: '🍱', words: ['饭盒', '盒子'] }
    ]
  },
  {
    id: 'nature3', name: '山林江河', icon: '🌲', color: '#a9744f',
    chars: [
      { c: '树', py: 'shù', pic: '🌲', words: ['大树', '树叶'] },
      { c: '林', py: 'lín', words: ['树林', '森林'] },
      { c: '森', py: 'sēn', words: ['森林', '大森林'] },
      { c: '河', py: 'hé', words: ['小河', '河水'] },
      { c: '江', py: 'jiāng', words: ['长江', '江边'] },
      { c: '湖', py: 'hú', words: ['湖边', '湖水'] },
      { c: '地', py: 'dì', pic: '🌍', words: ['地球', '地上'] },
      { c: '光', py: 'guāng', words: ['阳光', '灯光'] }
    ]
  },
  {
    id: 'sky', name: '抬头看天', icon: '🌞', color: '#4bb3c4',
    chars: [
      { c: '晒', py: 'shài', words: ['晒太阳', '晒衣服'] },
      { c: '阳', py: 'yáng', pic: '🌞', words: ['太阳', '阳光'] },
      { c: '空', py: 'kōng', words: ['天空', '空气'] },
      { c: '气', py: 'qì', pic: '🎈', words: ['气球', '天气'] },
      { c: '亮', py: 'liàng', pic: '🌕', words: ['月亮', '天亮'] },
      { c: '晴', py: 'qíng', words: ['晴天', '天晴'] },
      { c: '阴', py: 'yīn', words: ['阴天', '阴凉'] },
      { c: '暖', py: 'nuǎn', words: ['暖和', '温暖'] }
    ]
  },
  {
    id: 'town', name: '小镇上', icon: '🏘️', color: '#b07cd8',
    chars: [
      { c: '市', py: 'shì', words: ['超市', '城市'] },
      { c: '场', py: 'chǎng', words: ['市场', '操场'] },
      { c: '街', py: 'jiē', words: ['街上', '逛街'] },
      { c: '馆', py: 'guǎn', pic: '📚', words: ['图书馆', '博物馆'] },
      { c: '院', py: 'yuàn', pic: '🏥', words: ['医院', '院子'] },
      { c: '银', py: 'yín', pic: '🥈', words: ['银牌', '银色'] },
      { c: '行', py: 'háng', pic: '🏦', words: ['银行', '一行字'] },
      { c: '区', py: 'qū', words: ['社区', '小区'] }
    ]
  },
  {
    id: 'transport', name: '出门坐车', icon: '🚌', color: '#f0a830',
    chars: [
      { c: '汽', py: 'qì', words: ['汽车', '汽水'] },
      { c: '机', py: 'jī', pic: '📱', words: ['手机', '飞机'] },
      { c: '票', py: 'piào', pic: '🎫', words: ['门票', '车票'] },
      { c: '骑', py: 'qí', pic: '🏇', words: ['骑马', '骑车'] },
      { c: '停', py: 'tíng', pic: '🛑', words: ['停车', '停下'] },
      { c: '坐', py: 'zuò', words: ['坐下', '坐车'] },
      { c: '站', py: 'zhàn', pic: '🚉', words: ['车站', '站好'] },
      { c: '轮', py: 'lún', words: ['轮子', '车轮'] }
    ]
  },

  // ===== 知识岛：数字、学习、才艺、运动、身体和看医生 =====
  {
    id: 'number2', name: '大数字', icon: '🧮', color: '#5b8def',
    chars: [
      { c: '百', py: 'bǎi', pic: '💯', words: ['一百', '百分'] },
      { c: '千', py: 'qiān', words: ['一千', '千万'] },
      { c: '万', py: 'wàn', words: ['一万', '万一'] },
      { c: '零', py: 'líng', pic: '0️⃣', words: ['零分', '零食'] },
      { c: '第', py: 'dì', words: ['第一', '第二'] },
      { c: '次', py: 'cì', words: ['一次', '下次'] },
      { c: '双', py: 'shuāng', pic: '🙌', words: ['双手', '一双'] },
      { c: '只', py: 'zhī', words: ['一只', '两只'], say: '只。一只猫，一只狗。' }
    ]
  },
  {
    id: 'measure', name: '量一量', icon: '📐', color: '#e07b39',
    chars: [
      { c: '元', py: 'yuán', pic: '💵', words: ['美元', '元旦'] },
      { c: '块', py: 'kuài', words: ['一块', '方块'] },
      { c: '岁', py: 'suì', words: ['几岁', '岁数'] },
      { c: '号', py: 'hào', words: ['几号', '号码'] },
      { c: '周', py: 'zhōu', words: ['周末', '一周'] },
      { c: '期', py: 'qī', pic: '📅', words: ['星期', '日期'] },
      { c: '斤', py: 'jīn', pic: '⚖️', words: ['公斤', '一斤'] },
      { c: '层', py: 'céng', words: ['三层', '楼层'] }
    ]
  },
  {
    id: 'math', name: '算一算', icon: '➕', color: '#8e6bd6',
    chars: [
      { c: '数', py: 'shù', pic: '🔢', words: ['数字', '数学'] },
      { c: '加', py: 'jiā', pic: '➕', words: ['加法', '加油'] },
      { c: '减', py: 'jiǎn', pic: '➖', words: ['减法', '减少'] },
      { c: '算', py: 'suàn', pic: '🧮', words: ['算术', '口算'] },
      { c: '题', py: 'tí', words: ['题目', '问题'] },
      { c: '答', py: 'dá', words: ['回答', '答案'] },
      { c: '错', py: 'cuò', pic: '❌', words: ['写错', '不错'] },
      { c: '合', py: 'hé', words: ['合作', '合适'] }
    ]
  },
  {
    id: 'study', name: '学本领', icon: '📝', color: '#3aa76d',
    chars: [
      { c: '记', py: 'jì', words: ['记得', '日记'] },
      { c: '忘', py: 'wàng', words: ['忘记', '忘了'] },
      { c: '懂', py: 'dǒng', words: ['听懂', '懂事'] },
      { c: '教', py: 'jiāo', words: ['教书', '教我'] },
      { c: '练', py: 'liàn', words: ['练习', '练字'] },
      { c: '习', py: 'xí', words: ['学习', '习惯'] },
      { c: '考', py: 'kǎo', words: ['考试', '考卷'] },
      { c: '试', py: 'shì', words: ['试一试', '考试'] }
    ]
  },
  {
    id: 'art', name: '才艺表演', icon: '🎭', color: '#d9534f',
    chars: [
      { c: '唱', py: 'chàng', words: ['唱歌', '合唱'] },
      { c: '舞', py: 'wǔ', pic: '💃', words: ['跳舞', '舞台'] },
      { c: '琴', py: 'qín', pic: '🎹', words: ['钢琴', '弹琴'] },
      { c: '棋', py: 'qí', pic: '♟️', words: ['下棋', '象棋'] },
      { c: '诗', py: 'shī', words: ['古诗', '诗人'] },
      { c: '讲', py: 'jiǎng', words: ['讲话', '讲课'] },
      { c: '故', py: 'gù', words: ['故事', '故意'] },
      { c: '事', py: 'shì', words: ['事情', '故事'] }
    ]
  },
  {
    id: 'sport', name: '动起来', icon: '🏅', color: '#2e9bd6',
    chars: [
      { c: '运', py: 'yùn', words: ['运动', '运气'] },
      { c: '动', py: 'dòng', words: ['动物', '运动'] },
      { c: '游', py: 'yóu', pic: '🎮', words: ['游戏', '游泳'] },
      { c: '泳', py: 'yǒng', pic: '🏊', words: ['游泳', '泳衣'] },
      { c: '踢', py: 'tī', words: ['踢球', '踢足球'] },
      { c: '打', py: 'dǎ', pic: '🥁', words: ['打鼓', '打球'] },
      { c: '赛', py: 'sài', pic: '🏁', words: ['比赛', '赛跑'] },
      { c: '赢', py: 'yíng', words: ['赢了', '输赢'], say: '赢，输赢的赢。' }
    ]
  },
  {
    id: 'body3', name: '我的身体', icon: '🧍', color: '#ef6c57',
    chars: [
      { c: '身', py: 'shēn', words: ['身体', '身高'] },
      { c: '体', py: 'tǐ', words: ['体育', '身体'] },
      { c: '肚', py: 'dù', words: ['肚子', '肚皮'] },
      { c: '背', py: 'bèi', words: ['后背', '背后'] },
      { c: '肩', py: 'jiān', words: ['肩膀', '肩上'] },
      { c: '指', py: 'zhǐ', pic: '👆', words: ['手指', '指甲'] },
      { c: '皮', py: 'pí', words: ['皮肤', '果皮'] },
      { c: '血', py: 'xuè', words: ['血管', '流血'] }
    ]
  },
  {
    id: 'health', name: '看医生', icon: '🩺', color: '#3f88c5',
    chars: [
      { c: '医', py: 'yī', pic: '🩺', words: ['医生', '医院'] },
      { c: '生', py: 'shēng', words: ['学生', '医生'] },
      { c: '药', py: 'yào', pic: '💊', words: ['吃药', '药水'] },
      { c: '针', py: 'zhēn', pic: '💉', words: ['打针', '针线'] },
      { c: '护', py: 'hù', words: ['护士', '保护'] },
      { c: '康', py: 'kāng', words: ['健康', '康复'] },
      { c: '健', py: 'jiàn', words: ['健康', '健身'] },
      { c: '壮', py: 'zhuàng', pic: '💪', words: ['强壮', '健壮'] }
    ]
  },

  // ===== 世界岛：职业、方向、地方、电话网络、更多动物和吉祥话 =====
  {
    id: 'work', name: '长大做什么', icon: '👷', color: '#7a8b3c',
    chars: [
      { c: '工', py: 'gōng', pic: '👷', words: ['工人', '工作'] },
      { c: '作', py: 'zuò', words: ['工作', '作业'] },
      { c: '农', py: 'nóng', pic: '🚜', words: ['农场', '农民'] },
      { c: '民', py: 'mín', words: ['农民', '人民'] },
      { c: '警', py: 'jǐng', pic: '👮', words: ['警察', '警车'] },
      { c: '兵', py: 'bīng', pic: '💂', words: ['士兵', '当兵'] },
      { c: '员', py: 'yuán', words: ['店员', '队员'] },
      { c: '厨', py: 'chú', words: ['厨房', '厨师'] }
    ]
  },
  {
    id: 'world', name: '东南西北', icon: '🧭', color: '#26b5a5',
    chars: [
      { c: '世', py: 'shì', words: ['世界', '世上'] },
      { c: '界', py: 'jiè', words: ['世界', '边界'] },
      { c: '东', py: 'dōng', words: ['东边', '东西'] },
      { c: '西', py: 'xī', words: ['西边', '西瓜'] },
      { c: '南', py: 'nán', words: ['南方', '南瓜'] },
      { c: '北', py: 'běi', words: ['北京', '北边'] },
      { c: '方', py: 'fāng', words: ['地方', '方向'] },
      { c: '向', py: 'xiàng', words: ['方向', '向前'] }
    ]
  },
  {
    id: 'place2', name: '这些地方', icon: '🗺️', color: '#e86a92',
    chars: [
      { c: '京', py: 'jīng', words: ['北京', '南京'] },
      { c: '省', py: 'shěng', words: ['省份', '广东省'] },
      { c: '村', py: 'cūn', words: ['村子', '农村'] },
      { c: '镇', py: 'zhèn', words: ['小镇', '镇上'] },
      { c: '洲', py: 'zhōu', words: ['美洲', '亚洲'] },
      { c: '亚', py: 'yà', words: ['亚洲', '亚军'] },
      { c: '欧', py: 'ōu', words: ['欧洲', '欧元'] },
      { c: '湾', py: 'wān', words: ['台湾', '海湾'] }
    ]
  },
  {
    id: 'comm', name: '打电话上网', icon: '📱', color: '#d94f3d',
    chars: [
      { c: '信', py: 'xìn', pic: '✉️', words: ['写信', '相信'] },
      { c: '网', py: 'wǎng', words: ['上网', '网球'] },
      { c: '脑', py: 'nǎo', pic: '💻', words: ['电脑', '脑袋'] },
      { c: '视', py: 'shì', pic: '📺', words: ['电视', '视频'] },
      { c: '影', py: 'yǐng', words: ['电影', '影子'] },
      { c: '照', py: 'zhào', words: ['拍照', '照片'] },
      { c: '片', py: 'piàn', words: ['照片', '卡片'] },
      { c: '相', py: 'xiàng', pic: '📷', words: ['相机', '照相'] }
    ]
  },
  {
    id: 'animals3', name: '更多动物', icon: '🦁', color: '#a9744f',
    chars: [
      { c: '象', py: 'xiàng', words: ['大象', '象棋'] },
      { c: '狮', py: 'shī', pic: '🦁', words: ['狮子', '舞狮'] },
      { c: '鹿', py: 'lù', pic: '🦌', words: ['小鹿', '梅花鹿'], say: '鹿，梅花鹿的鹿。' },
      { c: '豹', py: 'bào', pic: '🐆', words: ['豹子', '猎豹'] },
      { c: '鹰', py: 'yīng', pic: '🦅', words: ['老鹰', '猫头鹰'] },
      { c: '鹅', py: 'é', pic: '🦢', words: ['天鹅', '企鹅'] },
      { c: '蜂', py: 'fēng', pic: '🐝', words: ['蜜蜂', '蜂蜜'] },
      { c: '蝶', py: 'dié', pic: '🦋', words: ['蝴蝶', '蝴蝶结'] }
    ]
  },
  {
    id: 'time3', name: '远近先后', icon: '⏳', color: '#4bb3c4',
    chars: [
      { c: '远', py: 'yuǎn', words: ['很远', '永远'] },
      { c: '近', py: 'jìn', words: ['附近', '很近'] },
      { c: '先', py: 'xiān', words: ['先生', '首先'] },
      { c: '久', py: 'jiǔ', words: ['好久', '很久'] },
      { c: '已', py: 'yǐ', words: ['已经', '早已'] },
      { c: '经', py: 'jīng', words: ['经常', '已经'] },
      { c: '正', py: 'zhèng', words: ['正在', '正好'] },
      { c: '刚', py: 'gāng', words: ['刚才', '刚刚'] }
    ]
  },
  {
    id: 'wish', name: '吉祥话', icon: '🧧', color: '#b07cd8',
    chars: [
      { c: '祝', py: 'zhù', words: ['祝福', '祝贺'] },
      { c: '平', py: 'píng', words: ['平安', '公平'] },
      { c: '安', py: 'ān', words: ['安全', '平安'] },
      { c: '吉', py: 'jí', words: ['吉利', '吉祥'] },
      { c: '祥', py: 'xiáng', words: ['吉祥', '吉祥物'] },
      { c: '财', py: 'cái', words: ['发财', '财神'] }
    ]
  }
];

// 世界（难度阶梯）：通过上一个世界里足够多的守关挑战，才能解锁下一个。
// need = 解锁下一个世界需要在本世界拿到的奖杯数。
window.HANZI_WORLDS = [
  { name: '启蒙岛', icon: '🌱', desc: '最简单的象形字和独体字', need: 5,
    themes: ['numbers', 'earth', 'nature', 'body', 'animals', 'space', 'life'] },
  { name: '成长岛', icon: '🌿', desc: '家人、颜色、动作，还有句子里天天用的小帮手字', need: 5,
    themes: ['helpers', 'family', 'colors', 'actions', 'seasons', 'food', 'school'] },
  { name: '交流岛', icon: '💬', desc: '说话天天用的字：这、那、什么、谢谢、今天、里外', need: 4,
    themes: ['helpers2', 'can', 'ask', 'polite', 'time2', 'where'] },
  { name: '生活岛', icon: '🏙️', desc: '生活里用得上的字：朋友、老师、中文、英文、买东西、过节', need: 4,
    themes: ['people', 'school2', 'doing', 'country', 'face', 'feast'] },
  { name: '表达岛', icon: '🗣️', desc: '把话说完整：因为、所以、最、太、知道、喜欢、高低快慢', need: 5,
    themes: ['helpers3', 'link', 'degree', 'verb1', 'verb2', 'state', 'feel2'] },
  { name: '家园岛', icon: '🏡', desc: '身边看得见的东西：家里、厨房、衣服、味道、天气、街上', need: 6,
    themes: ['house', 'daily', 'clothes', 'taste', 'kitchen', 'nature3', 'sky', 'town', 'transport'] },
  { name: '知识岛', icon: '🎓', desc: '数字、学习、才艺、运动、身体和看医生', need: 6,
    themes: ['number2', 'measure', 'math', 'study', 'art', 'sport', 'body3', 'health'] },
  { name: '世界岛', icon: '🌍', desc: '职业、东南西北、远近先后、各个地方、电话网络、更多动物和吉祥话', need: 5,
    themes: ['work', 'world', 'place2', 'comm', 'animals3', 'time3', 'wish'] },
  { name: '探险岛', icon: '🌳', desc: '笔画更多、更有挑战的字', need: 0,
    themes: ['animals2', 'travel', 'feelings', 'weather2', 'things'] }
];
window.HANZI_WORLDS.forEach((w, i) => w.themes.forEach(id => {
  const t = window.HANZI_THEMES.find(x => x.id === id);
  if (t) t.world = i;
}));
