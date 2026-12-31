// 英语园的内容：字母、看图认词、常见词、读句子。拼读的内容在 js/english-phonics-data.js；小岛怎么排在 js/english.js。
// 选词的原则：
//   · 图要一眼看得出是什么，同一组里不能有“也说得通”的图（比如 bear 和 panda、bird 和 duck、cloud 和下雨的云不放在一组）
//   · 看图认词的主题词不用单念有歧义的词（read、live、wind、close……），合成语音会读错或读成另一个意思。
//     常见词是照 Dolch 词表收的，表里有的（a、the、read、live）照收；单念读错音的在 tools/make-audio.py 的 SPEAK_AS 里改写法（live 按 liv 合成）
//   · 颜色用色块、数字用数字本身当“图”，不靠各家系统长得不一样的表情符号
// 改了这里的词句之后，要重新运行 `python tools/make-audio.py`。
window.PARK_EN = {
  // [大写字母, 代表词, 图]。X 没有常见的 X 开头的词，用 box（读作 “Box ends with X.”）
  letters: [
    ['A', 'apple', '🍎'], ['B', 'ball', '⚽'], ['C', 'cat', '🐱'], ['D', 'dog', '🐶'], ['E', 'ear', '👂'],
    ['F', 'fish', '🐟'], ['G', 'grapes', '🍇'], ['H', 'hat', '🎩'], ['I', 'ice cream', '🍦'], ['J', 'juice', '🧃'],
    ['K', 'key', '🔑'], ['L', 'lion', '🦁'], ['M', 'moon', '🌙'], ['N', 'nose', '👃'], ['O', 'octopus', '🐙'],
    ['P', 'pig', '🐷'], ['Q', 'queen', '👸'], ['R', 'rabbit', '🐰'], ['S', 'sun', '☀️'], ['T', 'tiger', '🐯'],
    ['U', 'umbrella', '☂️'], ['V', 'violin', '🎻'], ['W', 'whale', '🐳'], ['X', 'box', '📦'], ['Y', 'yo-yo', '🪀'], ['Z', 'zebra', '🦓']
  ],
  // “第一个字母”只听不看：这些字母开头的音分不出来（cat 的 C/K，giraffe 的 G/J，city 的 C/S），不能同时当选项；
  // queen 的图孩子可能叫成 princess（P）；apple 开头的音和短 e 很像（A/E）；
  // E 用 ear 不用 egg：egg 开头是 “eh”，听起来像字母 A 的名字。ear 开头就念 “E”，但它又像 year（Y），学过拼读的孩子还会把开头的音当成短 i（I）；看到耳朵想到 hear（H）；
  // apple、octopus、umbrella 是美国课堂上 A、O、U 的标准例词，可开头都是短元音，和字母的名字不一样，听起来又都像“啊”（学过拼音的孩子会想到 a）：A、O、U 不同题
  FIRST_AVOID: { C: 'KQS', K: 'CQ', Q: 'CKP', P: 'Q', G: 'J', J: 'G', S: 'C', E: 'AIYH', A: 'EOU', I: 'E', Y: 'E', H: 'E', O: 'AU', U: 'AO' },
  // “听名字找字母”：名字听起来像的字母不同时当选项（B、D、P、T…… 都是“某 + ee”；A、J、K；M、N；F、S、X；I、Y；Q、U；G、J）。
  // A、E 也分开：家里实际听的时候把 E 听成过 A
  HEAR_ALIKE: ['BCDEGPTVZ', 'AJK', 'AE', 'MN', 'FSX', 'IY', 'QU', 'GJ'],
  // “大写和小写”：有的字体里大写 I 和小写 l 长得一样
  CASE_AVOID: { I: 'L', L: 'I' },

  // 每组 8 个词（数字 10 个）。图以 c: 开头是色块，n: 开头是数字
  sets: [
    { id: 'animals', name: '小动物', icon: '🐱', words: [['cat', '🐱'], ['dog', '🐶'], ['pig', '🐷'], ['cow', '🐮'], ['horse', '🐴'], ['fish', '🐟'], ['bird', '🐦'], ['frog', '🐸']] },
    { id: 'zoo', name: '动物园', icon: '🦁', words: [['lion', '🦁'], ['tiger', '🐯'], ['bear', '🐻'], ['monkey', '🐵'], ['elephant', '🐘'], ['zebra', '🦓'], ['giraffe', '🦒'], ['snake', '🐍']] },
    { id: 'food', name: '好吃的', icon: '🍎', words: [['apple', '🍎'], ['banana', '🍌'], ['egg', '🥚'], ['milk', '🥛'], ['bread', '🍞'], ['cake', '🍰'], ['pizza', '🍕'], ['rice', '🍚']] },
    { id: 'snack', name: '蔬果和零食', icon: '🍇', words: [['grapes', '🍇'], ['strawberry', '🍓'], ['carrot', '🥕'], ['corn', '🌽'], ['cookie', '🍪'], ['cheese', '🧀'], ['ice cream', '🍦'], ['candy', '🍬']] },
    { id: 'colors', name: '颜色', icon: '🎨', words: [['red', 'c:#e53935'], ['blue', 'c:#1e88e5'], ['green', 'c:#43a047'], ['yellow', 'c:#fdd835'], ['orange', 'c:#fb8c00'], ['purple', 'c:#8e24aa'], ['black', 'c:#212121'], ['pink', 'c:#f8a5c2']] },
    { id: 'body', name: '身体', icon: '👀', words: [['eye', '👁️'], ['ear', '👂'], ['nose', '👃'], ['mouth', '👄'], ['hand', '✋'], ['foot', '🦶'], ['tongue', '👅'], ['tooth', '🦷']] },
    { id: 'home', name: '家里', icon: '🏠', words: [['bed', '🛏️'], ['door', '🚪'], ['key', '🔑'], ['clock', '⏰'], ['phone', '📱'], ['spoon', '🥄'], ['chair', '🪑'], ['house', '🏠']] },
    { id: 'school', name: '上学', icon: '🎒', words: [['book', '📖'], ['pencil', '✏️'], ['backpack', '🎒'], ['bell', '🔔'], ['scissors', '✂️'], ['crayon', '🖍️'], ['ruler', '📏'], ['computer', '💻']] },
    { id: 'sky', name: '天空和花草', icon: '🌤️', words: [['sun', '☀️'], ['moon', '🌙'], ['star', '⭐'], ['rain', '🌧️'], ['snow', '❄️'], ['tree', '🌳'], ['flower', '🌸'], ['rainbow', '🌈']] },
    { id: 'clothes', name: '穿的', icon: '👕', words: [['hat', '🎩'], ['shirt', '👕'], ['pants', '👖'], ['dress', '👗'], ['shoe', '👟'], ['socks', '🧦'], ['coat', '🧥'], ['gloves', '🧤']] },
    { id: 'go', name: '交通工具', icon: '🚗', words: [['car', '🚗'], ['bus', '🚌'], ['truck', '🚚'], ['train', '🚂'], ['plane', '✈️'], ['boat', '⛵'], ['bike', '🚲'], ['rocket', '🚀']] },
    { id: 'do', name: '动一动', icon: '🏃', words: [['run', '🏃'], ['walk', '🚶'], ['swim', '🏊'], ['sleep', '😴'], ['dance', '💃'], ['sing', '🎤'], ['clap', '👏'], ['cry', '😭']] },
    { id: 'num', name: '数字', icon: '🔢', words: [['one', 'n:1'], ['two', 'n:2'], ['three', 'n:3'], ['four', 'n:4'], ['five', 'n:5'], ['six', 'n:6'], ['seven', 'n:7'], ['eight', 'n:8'], ['nine', 'n:9'], ['ten', 'n:10']] }
  ],

  // 常见词（sight words）：听词找字。用的是美国学校通用的 Dolch 词表，按它的分级排：
  //   1–5 组 Pre-primer（40 个）、6–11 组 Primer（52 个）、12–16 组一年级（41 个）、17–21 组二年级（46 个）
  // 分组的时候把同音词（to / two / too、for / four、by / buy、there / their、right / write）和只差一个音、听不清的词
  // （will / well、want / went、them / then）拆到不同的组，自测会检查
  sight: [
    { id: 'sight1', name: '常见词 1', words: ['I', 'see', 'the', 'is', 'it', 'in', 'and', 'can'] },
    { id: 'sight2', name: '常见词 2', words: ['we', 'my', 'you', 'me', 'to', 'go', 'not', 'said'] },
    { id: 'sight3', name: '常见词 3', words: ['up', 'down', 'big', 'little', 'play', 'jump', 'come', 'look'] },
    { id: 'sight4', name: '常见词 4', words: ['here', 'where', 'find', 'help', 'make', 'run', 'away', 'funny'] },
    { id: 'sight5', name: '常见词 5', words: ['one', 'two', 'three', 'red', 'blue', 'yellow', 'for', 'a'] },
    { id: 'sight6', name: '常见词 6', words: ['he', 'she', 'like', 'have', 'this', 'that', 'with', 'they', 'are'] },
    { id: 'sight7', name: '常见词 7', words: ['am', 'at', 'on', 'no', 'yes', 'do', 'did', 'get', 'but'] },
    { id: 'sight8', name: '常见词 8', words: ['was', 'what', 'want', 'who', 'will', 'there', 'good', 'came'] },
    { id: 'sight9', name: '常见词 9', words: ['all', 'be', 'so', 'now', 'new', 'out', 'our', 'into', 'under'] },
    { id: 'sight10', name: '常见词 10', words: ['ate', 'eat', 'well', 'ran', 'ride', 'saw', 'say', 'soon', 'went'] },
    { id: 'sight11', name: '常见词 11', words: ['black', 'brown', 'white', 'four', 'too', 'must', 'please', 'pretty'] },
    { id: 'sight12', name: '常见词 12', words: ['an', 'ask', 'had', 'him', 'her', 'of', 'old', 'let', 'put'] },
    { id: 'sight13', name: '常见词 13', words: ['as', 'his', 'by', 'fly', 'may', 'how', 'just', 'stop'] },
    { id: 'sight14', name: '常见词 14', words: ['has', 'from', 'give', 'live', 'some', 'them', 'take', 'were'] },
    { id: 'sight15', name: '常见词 15', words: ['any', 'every', 'after', 'again', 'over', 'open', 'once', 'round'] },
    { id: 'sight16', name: '常见词 16', words: ['could', 'going', 'know', 'thank', 'think', 'then', 'walk', 'when'] },
    { id: 'sight17', name: '常见词 17', words: ['always', 'around', 'because', 'before', 'been', 'best', 'both', 'buy', 'call', 'cold'] },
    { id: 'sight18', name: '常见词 18', words: ['does', "don't", 'goes', 'gave', 'made', 'found', 'first', 'fast', 'five'] },
    { id: 'sight19', name: '常见词 19', words: ['green', 'its', 'many', 'off', 'or', 'pull', 'read', 'right', 'wish'] },
    { id: 'sight20', name: '常见词 20', words: ['sit', 'sleep', 'tell', 'their', 'these', 'those', 'upon', 'us', 'use'] },
    { id: 'sight21', name: '常见词 21', words: ['very', 'wash', 'which', 'why', 'work', 'would', 'write', 'your', 'sing'] }
  ],
  HOMOPHONES: [['to', 'two', 'too'], ['for', 'four'], ['here', 'hear'], ['there', 'their'], ['see', 'sea'], ['no', 'know'],
    ['I', 'eye'], ['be', 'bee'], ['by', 'buy'], ['one', 'won'], ['right', 'write'], ['ate', 'eight'], ['our', 'hour'], ['new', 'knew'],
    ['red', 'read'], ['would', 'wood'], ['made', 'maid'], ['which', 'witch'], ['its', "it's"]],

  // 读句子（1–3 组是 K 年级，4–5 组一年级）和猜一猜（二年级）：a 是对的图，o 是另外三幅。big: / small: 开头表示把图画大 / 画小；一幅里可以有几个图（两只青蛙）
  sentences: [
    { id: 'read1', name: '读句子 1', items: [
      { t: 'I see a cat.', a: '🐱', o: ['🐶', '🐟', '🐦'] },
      { t: 'I see a red apple.', a: '🍎', o: ['🍏', '🍌', '🍇'] },
      { t: 'I like milk.', a: '🥛', o: ['🍞', '🍕', '🥚'] },
      { t: 'It is a big dog.', a: 'big:🐶', o: ['small:🐶', 'big:🐱', 'small:🐱'] },
      { t: 'It is a little fish.', a: 'small:🐟', o: ['big:🐟', 'small:🐦', 'big:🐸'] },
      { t: 'I see two frogs.', a: '🐸🐸', o: ['🐸', '🐸🐸🐸', '🐷🐷'] },
      { t: 'I see the sun.', a: '☀️', o: ['🌙', '⭐', '🌈'] },
      { t: 'I can see the moon.', a: '🌙', o: ['☀️', '⭐', '🌧️'] }
    ] },
    { id: 'read2', name: '读句子 2', items: [
      { t: 'I can swim.', a: '🏊', o: ['🏃', '😴', '🎤'] },
      { t: 'I can sing.', a: '🎤', o: ['💃', '👏', '🚶'] },
      { t: 'We go on the bus.', a: '🚌', o: ['🚗', '🚲', '✈️'] },
      { t: 'I play with a ball.', a: '⚽', o: ['🎒', '🔔', '📖'] },
      { t: 'Look at the three stars.', a: '⭐⭐⭐', o: ['⭐', '⭐⭐', '🌙🌙🌙'] },
      { t: 'The frog is green.', a: '🐸', o: ['🐷', '🐮', '🐴'] },
      { t: 'The bird is in the tree.', a: '🐦🌳', o: ['🐱🌳', '🐦🏠', '🐶🏠'] },
      { t: 'I see a cat and a dog.', a: '🐱🐶', o: ['🐱🐟', '🐷🐶', '🐱🐱'] }
    ] },
    { id: 'read3', name: '读句子 3', items: [
      { t: 'This is my hat.', a: '🎩', o: ['👕', '👟', '🧦'] },
      { t: 'I want a cookie.', a: '🍪', o: ['🍰', '🍬', '🍦'] },
      { t: 'I went to bed.', a: '🛏️', o: ['🚪', '🪑', '🏠'] },
      { t: 'It is not a car. It is a bus.', a: '🚌', o: ['🚗', '🚚', '🚲'] },
      { t: 'Here are four eggs.', a: '🥚🥚🥚🥚', o: ['🥚🥚', '🥚🥚🥚', '🍎🍎🍎🍎'] },
      { t: 'They like to dance.', a: '💃🕺', o: ['🏊🏊', '🚶🚶', '😢😢'] },
      { t: 'I am not happy. I am sad.', a: '😢', o: ['😄', '😴', '😡'] },
      { t: 'A rocket can go up.', a: '🚀', o: ['🚗', '⛵', '🚲'] }
    ] },
    // 一年级：用上字母组合（sh th sk）、结尾的 e（skate、kite、bone）和元音组合（goat、sheep、peach）
    { id: 'read4', name: '读句子 4', items: [
      { t: 'I like to skate.', a: '⛸️', o: ['🏊', '🚲', '🎤'] },
      { t: 'The goat has a coat.', a: '🐐🧥', o: ['🐐🎩', '🐑🧥', '🐑🎩'] },
      { t: 'I see three bees.', a: '🐝🐝🐝', o: ['🐝', '🐝🐝', '🌳🌳🌳'] },
      { t: 'The snake is in the tree.', a: '🐍🌳', o: ['🐍🏠', '🐦🌳', '🐵🏠'] },
      { t: 'She has a kite.', a: '🪁', o: ['🎈', '🐱', '🚲'] },
      { t: 'Stop. Do not go.', a: '🛑', o: ['🏃', '🚶', '🚗'] },
      { t: 'We ride on a train.', a: '🚂', o: ['🚌', '✈️', '⛵'] },
      { t: 'The sheep went to sleep.', a: '🐑💤', o: ['🐑🎤', '🐷💤', '🐷🎤'] }
    ] },
    { id: 'read5', name: '读句子 5', items: [
      { t: 'The moon is over the house.', a: '🌙🏠', o: ['☀️🏠', '🌙🌳', '⭐🌳'] },
      { t: 'He had a peach and some cheese.', a: '🍑🧀', o: ['🍑🍞', '🍎🧀', '🍐🥛'] },
      { t: 'Put the bone by the dog.', a: '🦴🐶', o: ['🦴🐱', '⚽🐶', '🐟🐱'] },
      { t: 'She has a scarf and a coat.', a: '🧣🧥', o: ['🧣🎩', '🧤🧥', '👟🎩'] },
      { t: 'I think it is a crab.', a: '🦀', o: ['🐟', '🐸', '🐢'] },
      { t: 'Thank you for the pie.', a: '🥧', o: ['🍪', '🍦', '🍬'] },
      { t: 'The boat is out in the rain.', a: '⛵🌧️', o: ['⛵☀️', '🚗🌧️', '🚲☀️'] },
      { t: 'The girl is on her bike.', a: '👧🚲', o: ['👦🚲', '👧🚌', '👦🚌'] }
    ] },
    // 二年级：读两三句话，猜是什么（riddle: true）。每条谜语的线索合起来只对得上一幅图
    { id: 'riddle1', name: '猜一猜 1', riddle: true, items: [
      { t: 'I am yellow. Monkeys like to eat me. What am I?', a: '🍌', o: ['🍎', '🍇', '🥕'] },
      { t: 'I have a long neck. I eat leaves. What am I?', a: '🦒', o: ['🐘', '🦓', '🦁'] },
      { t: 'I have two wheels. You can ride me. What am I?', a: '🚲', o: ['🚗', '🚌', '🐴'] },
      { t: 'I am cold and sweet. You lick me. What am I?', a: '🍦', o: ['🍪', '🍰', '🍕'] },
      { t: 'You see me in the sky at night. I can look like a banana. What am I?', a: '🌙', o: ['☀️', '⭐', '🌈'] },
      { t: 'I have eight legs. I make a web. What am I?', a: '🕷️', o: ['🐙', '🐜', '🦀'] },
      { t: 'I say moo. I give you milk. What am I?', a: '🐮', o: ['🐷', '🐴', '🐑'] },
      { t: 'You open me with a key. You walk in and out. What am I?', a: '🚪', o: ['📦', '📖', '🛏️'] }
    ] },
    { id: 'riddle2', name: '猜一猜 2', riddle: true, items: [
      { t: 'I am green. I can jump. I live by the water. What am I?', a: '🐸', o: ['🐢', '🐍', '🐰'] },
      { t: 'I have hands but no fingers. I tell you the time. What am I?', a: '⏰', o: ['📱', '🔔', '📏'] },
      { t: 'I have many pages. You read me at bedtime. What am I?', a: '📖', o: ['✏️', '🎒', '🛏️'] },
      { t: 'You hold me over your head in the rain. What am I?', a: '☂️', o: ['🎩', '🧥', '👟'] },
      { t: 'I am round. You kick me to play a game. What am I?', a: '⚽', o: ['🏀', '🎈', '🥚'] },
      { t: 'I am very big and gray. I have a long nose. What am I?', a: '🐘', o: ['🐭', '🦒', '🐳'] },
      { t: 'I come out after the rain. I have many colors. What am I?', a: '🌈', o: ['☀️', '❄️', '⭐'] },
      { t: 'I fly up to space. I am very fast. What am I?', a: '🚀', o: ['✈️', '🐦', '🎈'] }
    ] }
  ]
};
