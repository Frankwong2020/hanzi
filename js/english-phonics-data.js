// 英语园的拼读内容：按美国小学学读书的顺序（Common Core “Reading: Foundational Skills”，K 到二年级）。
//   K 年级：押韵、开头和结尾的音、短元音的三字母词（cat、bed、pig、dog、sun）
//   一年级：字母组合（sh ch th wh、bl cr st……）、结尾不出声的 e（cap → cape）、元音组合（ee ai oa、ar or er）
//   二年级：更多元音组合（oo ou oi aw）、复数、合成词、缩写
// 不录单个音素（合成语音念不好），全部用整词来练。
// 选词的原则和 english-data.js 一样：一题不能有两个说得通的答案。所以这里有好几张“不能同题”的表，自测逐张检查。
// 改了这里的词，要重新运行 `python tools/make-audio.py`（新词要有录音）。
window.PARK_PHON = {
  // 一个词一张图（字母和主题词里已经有的不用再写）。一张图只配一个词。c: 色块，n: 数字
  pics: {
    bat: '🦇', rat: '🐀', van: '🚐', man: '👨', map: '🗺️', cap: '🧢', ant: '🐜', can: '🥫', pen: '🖊️', web: '🕸️', hen: '🐔', pin: '📌',
    fox: '🦊', lock: '🔒', duck: '🦆', drum: '🥁', nut: '🌰', cup: '🥤', bug: '🐛', shell: '🐚', bee: '🐝', sheep: '🐑', snail: '🐌',
    skate: '⛸️', goat: '🐐', rose: '🌹', bone: '🦴', pear: '🍐', mouse: '🐭', ring: '💍', pie: '🥧', tie: '👔', kite: '🪁', light: '💡',
    dice: '🎲', horn: '📯', ship: '🚢', shark: '🦈', chick: '🐥', cherries: '🍒', chocolate: '🍫', thirteen: 'n:13', thirty: 'n:30',
    thumb: '👍', white: 'c:#ffffff', brush: '🖌️', trash: '🗑️', peach: '🍑', beach: '🏖️', sandwich: '🥪', watch: '⌚', cloud: '☁️',
    clown: '🤡', flag: '🚩', globe: '🌍', plant: '🌱', sled: '🛷', brown: 'c:#795548', bridge: '🌉', broom: '🧹',
    crab: '🦀', crown: '👑', dragon: '🐉', fries: '🍟', gray: 'c:#9e9e9e', pretzel: '🥨', present: '🎁', triangle: '🔺',
    skateboard: '🛹', smile: '😄', snowman: '⛄', spider: '🕷️', stop: '🛑', swan: '🦢', game: '🎮', wave: '🌊', vase: '🏺', plate: '🍽️',
    fire: '🔥', bride: '👰', knife: '🔪', hole: '🕳️', note: '📝', leaf: '🍁', tea: '🍵', meat: '🍖', brain: '🧠',
    chain: '⛓️', paint: '🎨', birthday: '🎂', soap: '🧼', road: '🛣️', bowl: '🥣', guitar: '🎸', scarf: '🧣', yarn: '🧶', storm: '⛈️',
    popcorn: '🍿', forty: 'n:40', shorts: '🩳', girl: '👧', turtle: '🐢', burger: '🍔', hammer: '🔨', church: '⛪', boot: '👢',
    balloon: '🎈', kangaroo: '🦘', noodles: '🍜', school: '🏫', football: '🏈', owl: '🦉', mountain: '⛰️', fountain: '⛲', shower: '🚿',
    boy: '👦', cowboy: '🤠', toilet: '🚽', point: '👉', oyster: '🦪', dinosaur: '🦕', paw: '🐾', yawn: '🥱', woman: '👩', child: '🧒',
    deer: '🦌', cupcake: '🧁', butterfly: '🦋', sunflower: '🌻', ladybug: '🐞', watermelon: '🍉', pineapple: '🍍', basketball: '🏀',
    baseball: '⚾', sunglasses: '🕶️', mailbox: '📫', notebook: '📓', bathtub: '🛁', keyboard: '⌨️', eggplant: '🍆', newspaper: '📰',
    handbag: '👜', peanut: '🥜', pancakes: '🥞'
  },
  // 同一行里的词不出现在同一道“找图”“找词”题里：图上可能叫成同一个词（帽子和鸭舌帽、虫子和蚂蚁……），
  // 或者念出来很像（ship / sheep、thirteen / thirty、crown / clown）
  clash: ['hat cap', 'bug ant bee ladybug spider butterfly', 'bus van truck', 'fish swim', 'fish shark whale', 'cup milk', 'cup can',
    'clock watch', 'duck chick hen bird owl swan', 'plant flower tree leaf rose sunflower', 'bread pretzel sandwich burger',
    'skate skateboard', 'skate boot shoe', 'snow snowman', 'corn popcorn', 'boy cowboy man child', 'girl woman child bride queen',
    'man run', 'dog fox', 'rat mouse', 'cake birthday cupcake pie plate', 'paint crayon brush pen pencil',
    'note notebook book newspaper', 'hand point thumb clap', 'tie shirt', 'ship boat', 'cloud rain storm snow',
    'bowl rice noodles spoon', 'guitar violin', 'shorts pants', 'house church school',
    'ball football basketball baseball', 'shower bathtub', 'yawn sleep', 'nut peanut', 'goat sheep', 'web spider', 'plate knife spoon',
    'thirteen thirty', 'peach beach', 'ship sheep', 'clock lock', 'crown clown', 'tree three', 'train chain', 'rain rainbow', 'coat goat',
    'mouth mouse', 'foot football'],

  // ---------- K 年级：字母的音 ----------
  // 押韵：第一项是元音的类别，后面每一串是一家押韵的词。干扰项只从别的类别里挑
  rhymes: [
    ['a', 'cat hat bat rat', 'van man can', 'map cap'],
    ['o', 'dog frog', 'fox box socks', 'clock lock'],
    ['e', 'bed red bread', 'pen ten hen', 'bell shell'],
    ['u', 'sun run one', 'duck truck'],
    ['ar', 'star car'],
    ['ee', 'bee tree key three', 'sheep sleep'],
    ['ay', 'cake snake', 'train rain plane', 'whale snail', 'eight skate'],
    ['oh', 'boat coat goat', 'nose rose', 'bone phone'],
    ['oo', 'moon spoon', 'shoe two blue'],
    ['air', 'bear chair pear'],
    ['ow', 'mouse house'],
    ['i', 'ring sing'],
    ['eye', 'eye pie tie cry', 'kite light', 'rice dice'],
    ['or', 'corn horn', 'door four']
  ],
  // 同一串里的几类听起来近（都带卷舌音；短的 a 和 e、e 和 i、o 和 u），互相不当干扰项：pen 和 van 不算押韵，可是太像
  rhymeNear: ['ar air or', 'a e', 'e i', 'o u'],
  // 开头的音一样：只用“一个辅音 + 元音”开头的词（tr、dr、sh、ch 这些留到一年级）。k 这一组是 c 和 k 两种写法
  starts: {
    b: 'ball bed bus bat bell bird book boat bear banana bee bike box bug',
    k: 'cat cow car cake corn cookie candy carrot coat cap can cup key kite',
    d: 'dog door duck dice dance',
    f: 'fish fox foot four five',
    g: 'goat girl game',
    h: 'hat horse house hand hen horn',
    l: 'lion lock light leaf ladybug',
    m: 'moon monkey milk mouse mouth map man',
    n: 'nose nine nut noodles notebook',
    p: 'pig pizza pencil pen pants pie pear pin peach',
    r: 'rabbit rain rice rocket rose ring rat run ruler road',
    s: 'sun socks six seven sing soap sandwich',
    t: 'tiger ten two tie tooth turtle toilet tea',
    v: 'van violin vase',
    w: 'web walk watch wave watermelon',
    y: 'yo-yo yellow yarn yawn'
  },
  // 开头的音听起来像的两组，不互相当干扰项
  startAlike: ['bp', 'dt', 'gk', 'fv', 'sz', 'mn', 'vw', 'bv', 'wr', 'lr'],
  // 最后一个字母：只用结尾的字母和音对得上的词（不要 cake、nose 这种结尾 e 不出声的）
  lasts: {
    T: 'cat hat bat rat foot boat coat goat nut ant carrot rabbit rocket',
    G: 'dog pig frog bug egg',
    N: 'sun van man pen ten hen moon spoon rain train corn horn lion seven can pin run',
    D: 'bed red bird hand bread road',
    P: 'map cap cup sheep sleep soap',
    M: 'drum broom',
    L: 'bell ball snail pencil bowl',
    K: 'milk book duck clock lock truck shark',
    R: 'star car bear chair pear door four tiger flower',
    X: 'fox box six',
    S: 'bus octopus socks grapes pants',
    B: 'web crab',
    F: 'leaf scarf'
  },
  // 结尾的音分不清的字母不同时当选项（t/d、g/k、p/b、m/n、f/v；x 的结尾就是 s 的音；c、q 也发 k）。两边对称
  LAST_AVOID: { T: 'D', D: 'T', G: 'KCQ', K: 'GCQX', C: 'GKQSX', Q: 'GKC', P: 'B', B: 'P', S: 'XZCF', X: 'SZKC', Z: 'SX', N: 'M', M: 'N',
    F: 'VS', V: 'F' },

  // ---------- K 年级：短元音的三字母词 ----------
  cvc: {
    a: 'bag bat cab can cap cat dad fan gas ham hat jam lap mad man map mat nap pad pan pat rag ram ran rat sad sat tag tap van wag yam',
    e: 'bed beg bet den fed get hen jet leg let men met net peg pen pet red set ten vet web wet yes yet',
    i: 'big bin bit dig dip fig fin fit hid him hip hit kid kit lid lip lit mix pig pin pit rib rim rip sip sit six tin tip wig win zip did fix bib',
    o: 'box cob cop cot dog dot fog fox got hop hot job jog log lot mom mop nod not pod pop pot rod rot top hog',
    u: 'bud bug bun bus but cub cup cut dug fun gum hug hum hut jug mud mug nut pup rub rug run sub sun tub tug'
  },
  // 有图的短元音词（“读词找图”用）。不在上面三字母词表里的（ant、egg、milk……）只当“读词找图”的词
  cvcPics: {
    a: 'cat hat bat rat van man map cap can ant',
    e: 'bed pen ten web hen egg bell',
    i: 'pig six pin milk fish swim',
    o: 'dog fox box lock frog socks clock',
    u: 'sun bus run nut cup bug duck drum'
  },
  // 听起来像的元音、辅音（同一串里的互相像）：只差这一个音的两个词不放在同一道“听词找字”里；拼写时多给的字母也避开
  vowelAlike: ['ae', 'ei', 'ou'],
  consAlike: ['bpv', 'dt', 'gkcq', 'mn', 'fv', 'fs', 'szc', 'vw', 'gj', 'xk', 'xs', 'xc', 'xz'],
  // “看图找词”：这些词可以用来说很多东西（红的、大的、宠物……），不当干扰项
  loose: 'red big hot wet sad mad fun pet',
  // “看图找词”：图上是左边的词，右边这些词说它也说得通（男人 / 爸爸、床 / 小床、跑 / 慢跑……），不当它的干扰项
  picNot: { man: 'dad men pop', bed: 'cot nap', run: 'ran jog', cup: 'mug pop sip', hat: 'top', cap: 'top', can: 'tin', van: 'cab',
    bus: 'cab', dog: 'pup', pig: 'hog', web: 'net' },

  // ---------- 一、二年级：按拼写规律分的词 ----------
  // groups：按开头（at: start）或结尾（at: end）的两个字母分组，出“缺了哪两个字母”的题；alike：听起来像的两种开头不同题
  // teams：这一关练的元音组合，出“缺了哪两个字母”的题
  // sayOnly：颜色词。色块和别的图放在一起时，“绿色”也可以说是那只青蛙，所以它们只出“缺了哪两个字母”，不出找图、找词
  // noPic：这一关的词画不出来（u_e：tune、rule、cute、huge），不出看图的题，改成听词找字、短长对子（cub cube）和听写
  sets: [
    { id: 'di-start', isl: 'digraph', name: 'sh ch th wh 开头', icon: '🚢', at: 'start',
      groups: { sh: 'ship shoe sheep shell shirt shark', ch: 'chair cheese chick cherries chocolate', th: 'three thirteen thirty thumb', wh: 'whale white' },
      sayOnly: 'white' },
    { id: 'di-end', isl: 'digraph', name: 'sh ch th ck ng 结尾', icon: '🐟', at: 'end',
      groups: { sh: 'fish brush trash', ch: 'peach beach sandwich watch', th: 'tooth mouth', ck: 'duck clock lock truck chick backpack', ng: 'ring sing' } },
    { id: 'bl-l', isl: 'digraph', name: 'bl cl fl gl pl sl', icon: '☁️', at: 'start',
      groups: { bl: 'blue black', cl: 'clock cloud clap clown', fl: 'flower flag', gl: 'gloves globe', pl: 'plane plant plate', sl: 'sleep sled' },
      alike: ['bl pl', 'cl gl', 'fl sl'], sayOnly: 'blue black' },
    { id: 'bl-r', isl: 'digraph', name: 'br cr dr fr gr pr tr', icon: '🐸', at: 'start',
      groups: { br: 'bread brown bridge broom', cr: 'crab crown crayon cry', dr: 'dress drum dragon', fr: 'frog fries', gr: 'grapes green gray',
        pr: 'pretzel present', tr: 'tree train truck triangle' },
      alike: ['br pr', 'cr gr', 'dr tr'], sayOnly: 'brown green gray' },
    { id: 'bl-s', isl: 'digraph', name: 'sk sm sn sp st sw', icon: '⭐', at: 'start',
      groups: { sk: 'skate skateboard', sm: 'smile', sn: 'snake snow snail snowman', sp: 'spoon spider', st: 'star stop strawberry', sw: 'swim swan' },
      alike: ['sm sn'] },
    { id: 'me-a', isl: 'magic', name: 'a_e：cake', icon: '🍰', words: 'cake snake plane grapes whale skate game wave vase plate' },
    { id: 'me-i', isl: 'magic', name: 'i_e：bike', icon: '🚲', words: 'bike five nine fire smile dice rice kite bride' },
    { id: 'me-o', isl: 'magic', name: 'o_e：nose', icon: '👃', words: 'nose rose phone bone globe hole note' },
    { id: 'me-u', isl: 'magic', name: 'u_e：cube', icon: '🧊', noPic: true, words: 'cube tube cute huge mule tune rule flute rude use' },
    { id: 'vt-ee', isl: 'team', name: 'ee ea：bee、leaf', icon: '🐝', teams: ['ee', 'ea'], words: 'bee tree sheep three cheese sleep leaf peach tea beach meat' },
    { id: 'vt-ai', isl: 'team', name: 'ai ay：rain、crayon', icon: '🌧️', teams: ['ai', 'ay'], words: 'rain train snail brain chain paint rainbow crayon birthday' },
    { id: 'vt-oa', isl: 'team', name: 'oa ow：boat、snow', icon: '⛵', teams: ['oa', 'ow'], words: 'boat goat coat soap road snow bowl' },
    { id: 'vt-ar', isl: 'team', name: 'ar or：car、corn', icon: '🚗', teams: ['ar', 'or'],
      words: 'car star shark guitar scarf yarn corn horse horn storm popcorn forty shorts' },
    { id: 'vt-er', isl: 'team', name: 'er ir ur：tiger、bird', icon: '🐦', teams: ['ir', 'ur', 'er'],
      words: 'bird girl shirt turtle burger tiger flower spider hammer ruler computer church' },
    { id: 'v2-oo', isl: 'team2', name: 'oo：moon、book', icon: '🌙', teams: ['oo'],
      words: 'moon spoon boot balloon broom kangaroo tooth noodles school book foot cookie football' },
    { id: 'v2-ou', isl: 'team2', name: 'ou ow：house、cow', icon: '🏠', teams: ['ou', 'ow'],
      words: 'house mouse cloud mouth cow owl crown clown flower mountain fountain shower' },
    { id: 'v2-oi', isl: 'team2', name: 'oi oy aw au：boy、paw', icon: '🐾', teams: ['oi', 'oy', 'aw', 'au'],
      words: 'boy cowboy toilet point oyster strawberry dinosaur paw yawn' }
  ],
  // “缺了哪两个字母”的干扰项从这里挑；同一行里的两种写法念出来一样或者很像，不同时当选项
  teamPool: ['ee', 'ai', 'oa', 'oo', 'ou', 'ar', 'or', 'oi', 'aw', 'ir'],
  // 词尾不重读的 er、or、ar 念出来一样（tiger、doctor、sugar），所以 er 也不和 or、ar 同题
  teamSame: ['ee ea', 'ai ay', 'oa ow', 'ou ow', 'oo ou', 'oi oy', 'aw au', 'aw or', 'au or', 'aw ar', 'au ar', 'er ir ur', 'er or', 'er ar'],
  // 缺字母的题（缺元音、缺开头结尾的两个字母、缺元音组合）：左边的词不用右边这些当干扰项。填进去会：
  //   · 念出来和原词一样：watch 填 sh（t 加 sh 就是 ch 的音）、dinosaur 填 oa / oo / ou（在 r 前面都念 or，像 soar、door、four）
  //   · 拼出一个图上也说得通的词（tooth 的图配 teeth、foot 的图配 feet、shorts 的图配 shirts）
  //   · 拼出不雅的、骂人的、歧视人的词，或者里面带着这样的词
  // 加了新词要把填错的结果都看一遍；自测里有一张“不许拼出来”的表（BAD_FILL）跟这里对着查
  gapNot: { paw: 'oo ee', white: 'sh', duck: 'ng', lock: 'ch', truck: 'fr', chick: 'ng', watch: 'sh', tooth: 'ee sh',
    forty: 'ar', shorts: 'ir ar', corn: 'oo', popcorn: 'oo', shirt: 'ar', burger: 'oo', bowl: 'aw',
    foot: 'ar ee', football: 'ar ee', spoon: 'or', dinosaur: 'oa oo ou', paint: 'or oo', point: 'or oo', horse: 'ar', house: 'ar', mouse: 'ar', cheese: 'ar',
    fig: 'a', fog: 'a', six: 'e u', fix: 'u', fox: 'u', wag: 'o', wig: 'o', got: 'i', nod: 'a', nap: 'i', sad: 'o', hug: 'a', hog: 'a' },
  // 拼字母的那一排字母块是打乱的，多给的两个字母可能正好凑出不雅的词（cute 多给 n、cube 多给 m）：连着排出下面这些就重新打乱
  tilesNot: 'fuc fuk cunt cum shit tit ass sex dick cock piss fag nig poo pee',
  // 结尾不出声的 e 把前面的元音变长：[短, 长]
  magic: ['cap cape', 'can cane', 'tap tape', 'man mane', 'mad made', 'plan plane', 'kit kite', 'pin pine', 'fin fine', 'rid ride', 'bit bite',
    'dim dime', 'hid hide', 'rip ripe', 'slid slide', 'hop hope', 'not note', 'rod rode', 'cod code', 'cub cube', 'tub tube', 'cut cute', 'hug huge'],

  // ---------- 二年级：词的变化 ----------
  // 复数：[一个, 许多, 错的写法]。s：直接加 s；es：加 es，或者 y 变成 ies
  plurals: {
    s: ['cat cats cates', 'dog dogs doges', 'egg eggs egges', 'book books bookes', 'frog frogs froges', 'pig pigs piges', 'bird birds birdes',
      'duck ducks duckes', 'key keys keies', 'bug bugs buges'],
    es: ['box boxes boxs', 'bus buses buss', 'fox foxes foxs', 'peach peaches peachs', 'dress dresses dresss', 'watch watches watchs',
      'sandwich sandwiches sandwichs', 'brush brushes brushs', 'strawberry strawberries strawberrys', 'candy candies candys',
      'butterfly butterflies butterflys']
  },
  // 不按规矩变的复数：[一个, 许多, 错的写法]；一个和许多写法一样的（sheep、deer）给两个错的写法
  irregular: ['mouse mice mouses', 'foot feet foots', 'tooth teeth tooths', 'man men mans', 'woman women womans', 'child children childs',
    'leaf leaves leafs', 'knife knives knifes', 'sheep sheep sheeps sheepes', 'deer deer deers deeres'],
  // 合成词：[前半, 后半]，合起来的词要有图
  compounds: [
    ['rain bow', 'snow man', 'foot ball', 'cup cake', 'pop corn', 'butter fly', 'sun flower', 'lady bug', 'back pack', 'straw berry',
      'water melon', 'pine apple'],
    ['basket ball', 'base ball', 'sun glasses', 'mail box', 'note book', 'bath tub', 'cow boy', 'key board', 'egg plant', 'news paper',
      'skate board', 'hand bag', 'pea nut', 'pan cakes']
  ],
  // 前半 + 这些后半也是真的词或者常见的说法（snowball、mailman、cupboard……），不当干扰项，免得孩子选了也有道理
  compoundNot: {
    rain: 'fly man', snow: 'ball board pack berry plant flower glasses', foot: 'man board bag boy', cup: 'board cakes', pop: 'fly cake cakes',
    butter: 'ball nut cake cakes corn tub board paper', sun: 'bow cake cakes berry plant', lady: 'boy man cake cakes apple bag', back: 'board bag',
    straw: 'man flower board bag paper box',
    water: 'man bug board bag ball plant flower tub glasses berry boy apple fly pack box cake cakes nut paper',
    pine: 'nut board box berry flower plant', basket: 'flower bag plant', base: 'man board paper bag cake cakes pack',
    mail: 'man bag boy pack tub', note: 'paper board box', bath: 'book bag ball board paper', cow: 'man berry cake cakes corn fly',
    key: 'man box bag pack', egg: 'box flower man cake cakes corn ball pack boy bag', news: 'man boy board box book bag pack',
    skate: 'bag boy', hand: 'ball book board plant bow pack glasses', pea: 'flower plant berry', pan: 'cake'
  },

  // 缩写：[原来的写法, 缩写]
  contractions: [['I am', "I'm"], ['do not', "don't"], ['cannot', "can't"], ['is not', "isn't"], ['are not', "aren't"], ['did not', "didn't"],
    ['does not', "doesn't"], ['was not', "wasn't"], ['will not', "won't"], ['it is', "it's"], ['he is', "he's"], ['she is', "she's"],
    ['that is', "that's"], ['what is', "what's"], ['we are', "we're"], ['you are', "you're"], ['they are', "they're"], ['I will', "I'll"],
    ['I have', "I've"], ['let us', "let's"]],

  /** 这里所有会念出来的词（js/park-say.js 列录音清单时用）。 */
  texts() {
    const out = new Set();
    const add = s => String(s).split(' ').forEach(w => out.add(w));
    this.rhymes.forEach(r => r.slice(1).forEach(add));
    [this.starts, this.lasts, this.cvc, this.cvcPics].forEach(o => Object.values(o).forEach(add));
    this.sets.forEach(s => (s.groups ? Object.values(s.groups).forEach(add) : add(s.words)));
    this.magic.forEach(add);
    Object.values(this.plurals).concat([this.irregular]).forEach(g => g.forEach(s => out.add(s.split(' ')[1])));
    this.compounds.forEach(g => g.forEach(s => out.add(s.replace(' ', ''))));
    this.contractions.forEach(([long, short]) => { out.add(long); out.add(short); });
    return [...out];
  }
};
