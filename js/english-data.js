// 英语园的内容：字母、看图认词、常见词、读句子。
// 选词的原则：
//   · 图要一眼看得出是什么，同一组里不能有“也说得通”的图（比如 bear 和 panda、bird 和 duck、cloud 和下雨的云不放在一组）
//   · 不用单念有歧义的词（read、live、wind、close、a……），合成语音会读错或读成另一个意思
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
  // E 用 ear 不用 egg：egg 开头是 “eh”，听起来像字母 A 的名字。ear 开头就念 “E”，但它又像 year（Y），学过拼读的孩子还会把开头的音当成短 i（I）；看到耳朵想到 hear（H）
  FIRST_AVOID: { C: 'KQS', K: 'CQ', Q: 'CKP', P: 'Q', G: 'J', J: 'G', S: 'C', E: 'AIYH', A: 'E', I: 'E', Y: 'E', H: 'E' },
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

  // 常见词（sight words）：听词找字。每组里没有同音词（to/two、for/four、here/hear……），自测会检查
  sight: [
    { id: 'sight1', name: '常见词 1', words: ['I', 'see', 'the', 'is', 'it', 'in', 'and', 'can'] },
    { id: 'sight2', name: '常见词 2', words: ['we', 'my', 'you', 'he', 'she', 'like', 'to', 'go'] },
    { id: 'sight3', name: '常见词 3', words: ['up', 'down', 'big', 'little', 'play', 'jump', 'come', 'look'] },
    { id: 'sight4', name: '常见词 4', words: ['this', 'that', 'here', 'there', 'what', 'where', 'with', 'have'] },
    { id: 'sight5', name: '常见词 5', words: ['are', 'was', 'said', 'they', 'want', 'went', 'good', 'not'] }
  ],
  HOMOPHONES: [['to', 'two', 'too'], ['for', 'four'], ['here', 'hear'], ['there', 'their'], ['see', 'sea'], ['no', 'know'],
    ['I', 'eye'], ['be', 'bee'], ['by', 'buy'], ['one', 'won'], ['right', 'write'], ['ate', 'eight'], ['our', 'hour'], ['new', 'knew']],

  // 读句子：a 是对的图，o 是另外三幅。big: / small: 开头表示把图画大 / 画小；一幅里可以有几个图（两只青蛙）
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
    ] }
  ]
};
